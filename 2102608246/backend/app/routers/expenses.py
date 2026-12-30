"""Expense management endpoints with 5 exact splitting methods & FX snapshots."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional
import calendar

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc
from sqlalchemy.orm import Session, selectinload

from app.core.deps import get_current_user, require_group_membership, require_scope
from app.database import get_db
from app.models.entities import (
    Expense,
    ExpenseAllocation,
    ExpenseParticipant,
    Group,
    GroupMember,
    User,
)
from app.schemas.api import (
    EXPENSE_CATEGORIES,
    ExpenseCreateRequest,
    ExpenseUpdateRequest,
    SplitPreviewRequest,
)
from app.services.activity import log_activity, notify_group_members
from app.services.currency import ExchangeRateUnavailableError, get_pair_rate
from app.services.money import (
    MoneyValidationError,
    convert_minor_units,
    format_money,
    from_minor_units,
    get_currency_info,
    normalize_currency,
    to_minor_units,
)
from app.services.splitting import AllocationInput, SplitValidationError, calculate_split

router = APIRouter(prefix="/api/expenses", tags=["Expenses"])


def _serialize_expense(db: Session, expense: Expense, user_cache: dict[int, User] | None = None, group_cache: dict[int, Group] | None = None) -> dict:
    needed_uids = {expense.paid_by_id, expense.created_by_id}
    needed_uids.update(a.user_id for a in expense.allocations)

    users = user_cache if user_cache is not None else {}
    missing_uids = [uid for uid in needed_uids if uid not in users]
    if missing_uids:
        for u in db.query(User).filter(User.id.in_(missing_uids)).all():
            users[u.id] = u

    groups = group_cache if group_cache is not None else {}
    if expense.group_id not in groups:
        grp = db.query(Group).filter(Group.id == expense.group_id).first()
        if grp:
            groups[grp.id] = grp
    group = groups.get(expense.group_id)

    info = get_currency_info(expense.currency)
    grp_info = get_currency_info(expense.group_currency)

    def _u(uid: int) -> dict:
        u = users.get(uid)
        return {
            "id": uid,
            "full_name": u.full_name if u else f"User {uid}",
            "email": u.email if u else "",
            "is_placeholder": bool(getattr(u, "is_placeholder", False)) if u else False,
            "avatar_url": u.avatar_url if u else None,
        }

    return {
        "id": expense.id,
        "group_id": expense.group_id,
        "group_name": group.name if group else f"Group {expense.group_id}",
        "title": expense.title,
        "description": expense.description,
        "notes": expense.notes,
        "category": expense.category,
        "amount_minor": expense.amount_minor,
        "amount": from_minor_units(expense.amount_minor, expense.currency),
        "currency": info.code,
        "currency_symbol": info.symbol,
        "currency_minor_units": info.minor_units,
        "group_currency": grp_info.code,
        "converted_amount_minor": expense.converted_amount_minor,
        "converted_amount": (
            from_minor_units(expense.converted_amount_minor, grp_info.code)
            if expense.converted_amount_minor is not None
            else None
        ),
        "exchange_rate_used": expense.exchange_rate_used,
        "exchange_rate_source": expense.exchange_rate_source,
        "exchange_rate_fetched_at": expense.exchange_rate_fetched_at,
        "split_method": expense.split_method,
        "paid_by_id": expense.paid_by_id,
        "paid_by": _u(expense.paid_by_id),
        "created_by_id": expense.created_by_id,
        "allocations": [
            {
                "user_id": a.user_id,
                "user": _u(a.user_id),
                "share_minor": a.share_minor,
                "share_amount": from_minor_units(a.share_minor, info.code),
                "input_value": a.input_value,
                "label": a.label,
            }
            for a in sorted(expense.allocations, key=lambda x: x.user_id)
        ],
        "expense_date": expense.expense_date,
        "recurrence_frequency": getattr(expense, "recurrence_frequency", None),
        "next_recurrence_date": getattr(expense, "next_recurrence_date", None),
        "created_at": expense.created_at,
        "updated_at": expense.updated_at,
    }


def _compute_next_recurrence(base_dt: datetime, frequency: Optional[str]) -> Optional[datetime]:
    if not frequency:
        return None
    if base_dt.tzinfo is None:
        base_dt = base_dt.replace(tzinfo=timezone.utc)
    if frequency == "weekly":
        return base_dt + timedelta(days=7)
    if frequency == "monthly":
        year = base_dt.year + (1 if base_dt.month == 12 else 0)
        month = 1 if base_dt.month == 12 else base_dt.month + 1
        max_day = calendar.monthrange(year, month)[1]
        return base_dt.replace(year=year, month=month, day=min(base_dt.day, max_day))
    return None


def _process_due_recurring_for_groups(db: Session, group_ids: list[int]) -> int:
    """Materialize any due recurring expenses for the given groups (zero overhead if none due)."""
    if not group_ids:
        return 0
    now = datetime.now(timezone.utc)
    due_rows = (
        db.query(Expense)
        .options(selectinload(Expense.allocations))
        .filter(
            Expense.group_id.in_(group_ids),
            Expense.recurrence_frequency.isnot(None),
            Expense.next_recurrence_date.isnot(None),
            Expense.next_recurrence_date <= now,
        )
        .all()
    )
    if not due_rows:
        return 0

    created = 0
    for tmpl in due_rows:
        # Cap catch-up to at most 6 occurrences per template per pass for safety
        loops = 0
        next_dt = tmpl.next_recurrence_date
        if next_dt and next_dt.tzinfo is None:
            next_dt = next_dt.replace(tzinfo=timezone.utc)
        while next_dt and next_dt <= now and loops < 6:
            loops += 1
            clone = Expense(
                group_id=tmpl.group_id,
                title=tmpl.title,
                description=tmpl.description,
                notes=(tmpl.notes or f"Auto-created from {tmpl.recurrence_frequency} recurring bill."),
                category=tmpl.category,
                amount_minor=tmpl.amount_minor,
                currency=tmpl.currency,
                currency_minor_units=tmpl.currency_minor_units,
                group_currency=tmpl.group_currency,
                converted_amount_minor=tmpl.converted_amount_minor,
                exchange_rate_used=tmpl.exchange_rate_used,
                exchange_rate_source=tmpl.exchange_rate_source,
                exchange_rate_fetched_at=tmpl.exchange_rate_fetched_at,
                split_method=tmpl.split_method,
                paid_by_id=tmpl.paid_by_id,
                created_by_id=tmpl.created_by_id,
                expense_date=next_dt,
            )
            db.add(clone)
            db.flush()
            for a in tmpl.allocations:
                db.add(ExpenseParticipant(expense_id=clone.id, user_id=a.user_id, included=True))
                db.add(
                    ExpenseAllocation(
                        expense_id=clone.id,
                        user_id=a.user_id,
                        share_minor=a.share_minor,
                        input_value=a.input_value,
                        label=a.label,
                    )
                )
            log_activity(
                db,
                group_id=tmpl.group_id,
                actor_id=tmpl.created_by_id,
                event_type="expense_recurring_created",
                summary=f"Recurring bill '{tmpl.title}' ({format_money(tmpl.amount_minor, tmpl.currency)}) was logged automatically.",
                entity_type="expense",
                entity_id=clone.id,
            )
            next_dt = _compute_next_recurrence(next_dt, tmpl.recurrence_frequency)
            created += 1
        tmpl.next_recurrence_date = next_dt

    if created:
        db.commit()
    return created


def _resolve_fx_snapshot(
    db: Session,
    amount_minor: int,
    currency: str,
    group_currency: str,
    should_convert: bool,
) -> tuple[Optional[int], Optional[str], Optional[str], Optional[datetime], Optional[str]]:
    """Return (converted_minor, rate_str, source, fetched_at, warning)."""
    if currency == group_currency:
        return amount_minor, "1", "identity", datetime.now(timezone.utc), None
    if not should_convert:
        return None, None, None, None, None
    try:
        rate, source, fetched_at = get_pair_rate(db, currency, group_currency)
        converted_minor = convert_minor_units(amount_minor, currency, group_currency, rate)
        return converted_minor, format(rate, "f"), source, fetched_at, None
    except ExchangeRateUnavailableError as exc:
        # Preserve original expense without inventing an exchange rate!
        return (
            None,
            None,
            None,
            None,
            f"Original amount preserved in {currency}. Live conversion to {group_currency} unavailable: {exc}",
        )


@router.post("/preview-split", dependencies=[Depends(require_scope("read"))])
def preview_split(payload: SplitPreviewRequest):
    """Preview exact deterministic allocations before submitting an expense."""
    try:
        currency = normalize_currency(payload.currency)
        amount_minor = to_minor_units(payload.amount, currency, strict_precision=True)
        results = calculate_split(
            total_minor=amount_minor,
            currency=currency,
            method=payload.split_method,
            allocations=[AllocationInput(user_id=a.user_id, value=a.value, label=a.label) for a in payload.allocations],
        )
    except (MoneyValidationError, SplitValidationError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return {
        "currency": currency,
        "amount_minor": amount_minor,
        "amount": from_minor_units(amount_minor, currency),
        "split_method": payload.split_method,
        "allocations": [r.as_dict(currency) for r in results],
        "sum_matches_total": sum(r.share_minor for r in results) == amount_minor,
    }


@router.get("", dependencies=[Depends(require_scope("read"))])
def list_expenses(
    group_id: Optional[int] = Query(default=None),
    category: Optional[str] = Query(default=None),
    currency: Optional[str] = Query(default=None),
    paid_by_id: Optional[int] = Query(default=None),
    participant_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    date_from: Optional[datetime] = Query(default=None),
    date_to: Optional[datetime] = Query(default=None),
    min_amount: Optional[str] = Query(default=None),
    max_amount: Optional[str] = Query(default=None),
    sort_by: str = Query(default="expense_date", pattern="^(expense_date|amount_minor|created_at|title)$"),
    sort_dir: str = Query(default="desc", pattern="^(asc|desc)$"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List expenses across the user's authorized groups with rich filtering and sorting."""
    member_group_ids = [
        row[0] for row in db.query(GroupMember.group_id).filter(GroupMember.user_id == user.id).all()
    ]
    if not member_group_ids:
        return {"expenses": [], "total": 0}

    _process_due_recurring_for_groups(db, member_group_ids)

    query = db.query(Expense).filter(Expense.group_id.in_(member_group_ids))
    if group_id is not None:
        if group_id not in member_group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No access to this group.")
        query = query.filter(Expense.group_id == group_id)
    if category:
        query = query.filter(Expense.category == category)
    if currency:
        query = query.filter(Expense.currency == currency.strip().upper())
    if paid_by_id is not None:
        query = query.filter(Expense.paid_by_id == paid_by_id)
    if participant_id is not None:
        query = query.join(ExpenseParticipant, ExpenseParticipant.expense_id == Expense.id).filter(
            ExpenseParticipant.user_id == participant_id
        )
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            Expense.title.ilike(pattern) | Expense.description.ilike(pattern) | Expense.notes.ilike(pattern)
        )
    if date_from:
        df = date_from.replace(tzinfo=timezone.utc) if date_from.tzinfo is None else date_from
        query = query.filter(Expense.expense_date >= df)
    if date_to:
        dt = date_to.replace(tzinfo=timezone.utc) if date_to.tzinfo is None else date_to
        if dt.hour == 0 and dt.minute == 0 and dt.second == 0 and dt.microsecond == 0:
            dt = dt.replace(hour=23, minute=59, second=59, microsecond=999999)
        query = query.filter(Expense.expense_date <= dt)
    if min_amount is not None:
        try:
            cur = normalize_currency(currency) if currency else user.preferred_currency
            query = query.filter(Expense.amount_minor >= to_minor_units(min_amount, cur, strict_precision=False))
        except MoneyValidationError:
            pass
    if max_amount is not None:
        try:
            cur = normalize_currency(currency) if currency else user.preferred_currency
            query = query.filter(Expense.amount_minor <= to_minor_units(max_amount, cur, strict_precision=False))
        except MoneyValidationError:
            pass

    total = query.count()
    sort_col = getattr(Expense, sort_by)
    order_expr = desc(sort_col) if sort_dir == "desc" else asc(sort_col)
    rows = (
        query.options(selectinload(Expense.allocations))
        .order_by(order_expr, desc(Expense.id))
        .offset(offset)
        .limit(limit)
        .all()
    )

    needed_uids: set[int] = set()
    needed_gids: set[int] = set()
    for e in rows:
        needed_uids.add(e.paid_by_id)
        needed_uids.add(e.created_by_id)
        needed_gids.add(e.group_id)
        for a in e.allocations:
            needed_uids.add(a.user_id)

    user_cache: dict[int, User] = (
        {u.id: u for u in db.query(User).filter(User.id.in_(needed_uids)).all()}
        if needed_uids
        else {}
    )
    group_cache: dict[int, Group] = (
        {g.id: g for g in db.query(Group).filter(Group.id.in_(needed_gids)).all()}
        if needed_gids
        else {}
    )
    return {
        "expenses": [_serialize_expense(db, e, user_cache, group_cache) for e in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.post("", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_scope("write"))])
def create_expense(
    payload: ExpenseCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a validated expense with exact allocations and historical FX snapshot."""
    group, _membership = require_group_membership(db, payload.group_id, user.id)

    member_ids = {
        row[0] for row in db.query(GroupMember.user_id).filter(GroupMember.group_id == group.id).all()
    }
    if payload.paid_by_id not in member_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The payer must be a member of the selected group.",
        )

    participant_ids = {a.user_id for a in payload.allocations}
    non_members = participant_ids - member_ids
    if non_members:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="All split participants must be members of the group.",
        )

    category = payload.category if payload.category in EXPENSE_CATEGORIES else "Other"
    try:
        currency = normalize_currency(payload.currency)
        info = get_currency_info(currency)
        amount_minor = to_minor_units(payload.amount, currency, strict_precision=True)
        allocations = calculate_split(
            total_minor=amount_minor,
            currency=currency,
            method=payload.split_method,
            allocations=[AllocationInput(user_id=a.user_id, value=a.value, label=a.label) for a in payload.allocations],
        )
    except (MoneyValidationError, SplitValidationError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    converted_minor, rate_used, rate_source, rate_fetched_at, fx_warning = _resolve_fx_snapshot(
        db, amount_minor, currency, group.default_currency, payload.convert_to_group_currency
    )

    exp_date = payload.expense_date or datetime.now(timezone.utc)
    if exp_date.tzinfo is None:
        exp_date = exp_date.replace(tzinfo=timezone.utc)

    expense = Expense(
        group_id=group.id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        notes=payload.notes.strip() if payload.notes else None,
        category=category,
        amount_minor=amount_minor,
        currency=currency,
        currency_minor_units=info.minor_units,
        group_currency=group.default_currency,
        converted_amount_minor=converted_minor,
        exchange_rate_used=rate_used,
        exchange_rate_source=rate_source,
        exchange_rate_fetched_at=rate_fetched_at,
        split_method=payload.split_method,
        paid_by_id=payload.paid_by_id,
        created_by_id=user.id,
        expense_date=exp_date,
        recurrence_frequency=payload.recurrence_frequency,
        next_recurrence_date=_compute_next_recurrence(exp_date, payload.recurrence_frequency),
    )
    db.add(expense)
    db.flush()

    for res in allocations:
        db.add(ExpenseParticipant(expense_id=expense.id, user_id=res.user_id, included=True))
        db.add(
            ExpenseAllocation(
                expense_id=expense.id,
                user_id=res.user_id,
                share_minor=res.share_minor,
                input_value=res.input_value,
                label=res.label,
            )
        )

    formatted_amt = format_money(amount_minor, currency)
    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="expense_created",
        summary=f"{user.full_name} added '{expense.title}' ({formatted_amt}, {expense.split_method} split).",
        entity_type="expense",
        entity_id=expense.id,
    )
    notify_group_members(
        db,
        group_id=group.id,
        exclude_user_id=user.id,
        notif_type="expense_added",
        title=f"New expense in {group.name}",
        message=f"{user.full_name} added '{expense.title}' for {formatted_amt}.",
        link=f"/groups/{group.id}",
        preference_flag="notify_expenses",
    )

    group.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(expense)

    out = _serialize_expense(db, expense)
    if fx_warning:
        out["warning"] = fx_warning
    return out


@router.get("/{expense_id}", dependencies=[Depends(require_scope("read"))])
def get_expense(
    expense_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetch a single expense detail (group members only)."""
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")
    require_group_membership(db, expense.group_id, user.id)
    return _serialize_expense(db, expense)


@router.put("/{expense_id}", dependencies=[Depends(require_scope("write"))])
def update_expense(
    expense_id: int,
    payload: ExpenseUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update an expense and recalculate allocations deterministically."""
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")
    group, membership = require_group_membership(db, expense.group_id, user.id)

    # Creator, payer, group owner, or admin may edit an expense (matches delete authorization)
    if (
        expense.created_by_id != user.id
        and expense.paid_by_id != user.id
        and membership.role not in ("owner", "admin")
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the expense creator, payer, or a group admin can edit this expense.",
        )

    member_ids = {
        row[0] for row in db.query(GroupMember.user_id).filter(GroupMember.group_id == group.id).all()
    }

    if payload.title is not None:
        expense.title = payload.title.strip()
    if payload.description is not None:
        expense.description = payload.description.strip() or None
    if payload.notes is not None:
        expense.notes = payload.notes.strip() or None
    if payload.category is not None:
        if payload.category not in EXPENSE_CATEGORIES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid expense category.")
        expense.category = payload.category
    if payload.paid_by_id is not None:
        if payload.paid_by_id not in member_ids:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Payer must be a group member.")
        expense.paid_by_id = payload.paid_by_id
    if payload.expense_date is not None:
        dt = payload.expense_date
        expense.expense_date = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt

    new_currency = expense.currency
    if payload.currency is not None:
        try:
            new_currency = normalize_currency(payload.currency)
        except MoneyValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    new_amount_minor = expense.amount_minor
    amount_or_currency_changed = False
    if payload.amount is not None or new_currency != expense.currency:
        amount_or_currency_changed = True
        try:
            raw_amt = payload.amount if payload.amount is not None else from_minor_units(expense.amount_minor, expense.currency)
            new_amount_minor = to_minor_units(raw_amt, new_currency, strict_precision=True)
        except MoneyValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    fx_warning: Optional[str] = None
    if amount_or_currency_changed:
        expense.currency = new_currency
        expense.currency_minor_units = get_currency_info(new_currency).minor_units
        expense.amount_minor = new_amount_minor
        # Only update FX snapshot when the user actually edits the amount or currency
        conv_minor, rate_used, rate_src, rate_ts, fx_warning = _resolve_fx_snapshot(
            db, new_amount_minor, new_currency, expense.group_currency, payload.convert_to_group_currency
        )
        expense.converted_amount_minor = conv_minor
        expense.exchange_rate_used = rate_used
        expense.exchange_rate_source = rate_src
        expense.exchange_rate_fetched_at = rate_ts

    if payload.allocations is not None or payload.split_method is not None or amount_or_currency_changed:
        method = payload.split_method or expense.split_method
        if payload.allocations is not None:
            alloc_inputs = [
                AllocationInput(user_id=a.user_id, value=a.value, label=a.label) for a in payload.allocations
            ]
        elif method != "equal" and method != expense.split_method:
            compatible_pair = {method, expense.split_method} == {"exact", "custom"}
            if not compatible_pair:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Provide explicit allocations when changing split method from '{expense.split_method}' to '{method}'.",
                )
            alloc_inputs = [
                AllocationInput(user_id=a.user_id, value=a.input_value, label=a.label)
                for a in expense.allocations
            ]
        else:
            alloc_inputs = [
                AllocationInput(user_id=a.user_id, value=a.input_value if method != "equal" else None, label=a.label)
                for a in expense.allocations
            ]

        non_members = {a.user_id for a in alloc_inputs} - member_ids
        if non_members:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="All split participants must be members of the group.",
            )

        try:
            new_allocs = calculate_split(new_amount_minor, new_currency, method, alloc_inputs)
        except SplitValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

        expense.split_method = method
        db.query(ExpenseAllocation).filter(ExpenseAllocation.expense_id == expense.id).delete()
        db.query(ExpenseParticipant).filter(ExpenseParticipant.expense_id == expense.id).delete()
        for res in new_allocs:
            db.add(ExpenseParticipant(expense_id=expense.id, user_id=res.user_id, included=True))
            db.add(
                ExpenseAllocation(
                    expense_id=expense.id,
                    user_id=res.user_id,
                    share_minor=res.share_minor,
                    input_value=res.input_value,
                    label=res.label,
                )
            )

    if "recurrence_frequency" in payload.model_fields_set:
        expense.recurrence_frequency = payload.recurrence_frequency
        expense.next_recurrence_date = _compute_next_recurrence(
            expense.expense_date, payload.recurrence_frequency
        )

    formatted_amt = format_money(expense.amount_minor, expense.currency)
    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="expense_updated",
        summary=f"{user.full_name} updated '{expense.title}' ({formatted_amt}).",
        entity_type="expense",
        entity_id=expense.id,
    )
    notify_group_members(
        db,
        group_id=group.id,
        exclude_user_id=user.id,
        notif_type="expense_updated",
        title=f"Expense updated in {group.name}",
        message=f"{user.full_name} updated '{expense.title}' ({formatted_amt}).",
        link=f"/groups/{group.id}",
        preference_flag="notify_expenses",
    )

    group.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(expense)

    out = _serialize_expense(db, expense)
    if fx_warning:
        out["warning"] = fx_warning
    return out


@router.delete("/{expense_id}", dependencies=[Depends(require_scope("write"))])
def delete_expense(
    expense_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete an expense and update balances automatically."""
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")
    group, membership = require_group_membership(db, expense.group_id, user.id)

    # Creator, payer, group owner, or admin may delete an expense
    if (
        expense.created_by_id != user.id
        and expense.paid_by_id != user.id
        and membership.role not in ("owner", "admin")
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the expense creator, payer, or a group admin can delete this expense.",
        )

    title = expense.title
    formatted_amt = format_money(expense.amount_minor, expense.currency)
    db.delete(expense)
    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="expense_deleted",
        summary=f"{user.full_name} deleted expense '{title}' ({formatted_amt}).",
        entity_type="expense",
        entity_id=expense_id,
    )
    group.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": f"Expense '{title}' deleted.", "deleted_expense_id": expense_id}
