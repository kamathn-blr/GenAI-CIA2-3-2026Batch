"""Dashboard summary, analytics, and global search endpoints."""
from __future__ import annotations

from collections import defaultdict
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, selectinload

from app.core.deps import get_current_user, require_scope
from app.database import get_db
from app.models.entities import ActivityLog, Expense, Group, GroupMember, Settlement, User
from app.routers.expenses import _process_due_recurring_for_groups
from app.services.balance_engine import LedgerExpense, LedgerSettlement, compute_currency_balances
from app.services.money import from_minor_units, get_currency_info

router = APIRouter(prefix="/api", tags=["Dashboard & Analytics"])


@router.get("/dashboard/summary", dependencies=[Depends(require_scope("read"))])
def dashboard_summary(
    currency: Optional[str] = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return real database KPIs, charts, and recent activity scoped strictly to the user."""
    groups = (
        db.query(Group)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .filter(GroupMember.user_id == user.id, Group.is_archived.is_(False))
        .all()
    )
    group_ids = [g.id for g in groups]
    group_map = {g.id: g for g in groups}

    if not group_ids:
        pref = user.preferred_currency
        return {
            "active_currency": pref,
            "available_currencies": [pref],
            "active_groups_count": 0,
            "pending_settlements_count": 0,
            "totals_by_currency": {},
            "kpis": {
                "currency": pref,
                "currency_symbol": get_currency_info(pref).symbol,
                "total_group_expenses_minor": 0,
                "total_group_expenses": from_minor_units(0, pref),
                "you_owe_minor": 0,
                "you_owe": from_minor_units(0, pref),
                "others_owe_you_minor": 0,
                "others_owe_you": from_minor_units(0, pref),
                "net_balance_minor": 0,
                "net_balance": from_minor_units(0, pref),
            },
            "monthly_summary": [],
            "spending_by_category": [],
            "group_overview": [],
            "member_spending": [],
            "settlement_trends": [],
            "recent_expenses": [],
            "recent_activity": [],
        }

    _process_due_recurring_for_groups(db, group_ids)

    all_expenses = (
        db.query(Expense)
        .options(selectinload(Expense.allocations))
        .filter(Expense.group_id.in_(group_ids))
        .order_by(Expense.expense_date.desc())
        .all()
    )
    all_settlements = (
        db.query(Settlement)
        .filter(Settlement.group_id.in_(group_ids))
        .order_by(Settlement.created_at.desc())
        .all()
    )
    members_by_group: dict[int, list[int]] = defaultdict(list)
    for g_id, u_id in (
        db.query(GroupMember.group_id, GroupMember.user_id)
        .filter(GroupMember.group_id.in_(group_ids))
        .all()
    ):
        members_by_group[g_id].append(u_id)

    available_currencies = sorted({e.currency for e in all_expenses} | {g.default_currency for g in groups})
    if currency and currency.upper() in available_currencies:
        active_currency = currency.upper()
    elif user.preferred_currency in available_currencies:
        active_currency = user.preferred_currency
    else:
        active_currency = available_currencies[0]

    # Per-currency user totals (never silently mixing currencies!)
    totals_by_cur: dict[str, dict[str, int]] = defaultdict(
        lambda: {"total_expenses": 0, "you_owe": 0, "others_owe_you": 0, "net_balance": 0}
    )

    for g in groups:
        m_ids = members_by_group[g.id]
        g_exps = [e for e in all_expenses if e.group_id == g.id]
        g_stls = [s for s in all_settlements if s.group_id == g.id]
        for e in g_exps:
            totals_by_cur[e.currency]["total_expenses"] += e.amount_minor
        bal_map = compute_currency_balances(
            m_ids,
            [
                LedgerExpense(e.id, e.currency, e.amount_minor, e.paid_by_id, [(a.user_id, a.share_minor) for a in e.allocations])
                for e in g_exps
            ],
            [
                LedgerSettlement(s.id, s.currency, s.from_user_id, s.to_user_id, s.amount_minor, s.status)
                for s in g_stls
            ],
        )
        for cur, member_bals in bal_map.items():
            mine = next((b for b in member_bals if b.user_id == user.id), None)
            if mine:
                totals_by_cur[cur]["net_balance"] += mine.net_balance_minor
                if mine.net_balance_minor > 0:
                    totals_by_cur[cur]["others_owe_you"] += mine.net_balance_minor
                elif mine.net_balance_minor < 0:
                    totals_by_cur[cur]["you_owe"] += -mine.net_balance_minor

    active_totals = totals_by_cur.get(
        active_currency, {"total_expenses": 0, "you_owe": 0, "others_owe_you": 0, "net_balance": 0}
    )
    info = get_currency_info(active_currency)

    # Chart aggregations strictly for active_currency
    monthly_map: dict[str, int] = defaultdict(int)
    category_map: dict[str, int] = defaultdict(int)
    group_spend_map: dict[int, int] = defaultdict(int)
    member_paid_map: dict[int, int] = defaultdict(int)

    for e in all_expenses:
        if e.currency != active_currency:
            continue
        mo = e.expense_date.strftime("%Y-%m")
        monthly_map[mo] += e.amount_minor
        category_map[e.category] += e.amount_minor
        group_spend_map[e.group_id] += e.amount_minor
        member_paid_map[e.paid_by_id] += e.amount_minor

    settlement_monthly: dict[str, dict[str, int]] = defaultdict(lambda: {"completed": 0, "pending": 0})
    for s in all_settlements:
        if s.currency != active_currency:
            continue
        mo = s.created_at.strftime("%Y-%m")
        if s.status in ("completed", "pending"):
            settlement_monthly[mo][s.status] += s.amount_minor

    # Fetch user names for charts and recent list
    user_ids = set(member_paid_map.keys())
    for e in all_expenses[:8]:
        user_ids.add(e.paid_by_id)
    logs = (
        db.query(ActivityLog)
        .filter(ActivityLog.group_id.in_(group_ids))
        .order_by(ActivityLog.created_at.desc())
        .limit(10)
        .all()
    )
    for l in logs:
        if l.actor_id:
            user_ids.add(l.actor_id)
    users_map = {
        u.id: u.full_name for u in db.query(User).filter(User.id.in_(user_ids)).all()
    } if user_ids else {}

    pending_settlements_count = sum(1 for s in all_settlements if s.status == "pending")

    return {
        "active_currency": active_currency,
        "available_currencies": available_currencies,
        "active_groups_count": len(groups),
        "pending_settlements_count": pending_settlements_count,
        "totals_by_currency": {
            cur: {
                "currency": cur,
                "currency_symbol": get_currency_info(cur).symbol,
                "total_group_expenses": from_minor_units(v["total_expenses"], cur),
                "you_owe": from_minor_units(v["you_owe"], cur),
                "others_owe_you": from_minor_units(v["others_owe_you"], cur),
                "net_balance": from_minor_units(v["net_balance"], cur),
                "net_balance_minor": v["net_balance"],
            }
            for cur, v in sorted(totals_by_cur.items())
        },
        "kpis": {
            "currency": active_currency,
            "currency_symbol": info.symbol,
            "total_group_expenses_minor": active_totals["total_expenses"],
            "total_group_expenses": from_minor_units(active_totals["total_expenses"], active_currency),
            "you_owe_minor": active_totals["you_owe"],
            "you_owe": from_minor_units(active_totals["you_owe"], active_currency),
            "others_owe_you_minor": active_totals["others_owe_you"],
            "others_owe_you": from_minor_units(active_totals["others_owe_you"], active_currency),
            "net_balance_minor": active_totals["net_balance"],
            "net_balance": from_minor_units(active_totals["net_balance"], active_currency),
        },
        "monthly_summary": [
            {
                "month": mo,
                "amount_minor": amt,
                "amount": float(from_minor_units(amt, active_currency)),
            }
            for mo, amt in sorted(monthly_map.items())
        ],
        "spending_by_category": [
            {
                "category": cat,
                "amount_minor": amt,
                "amount": float(from_minor_units(amt, active_currency)),
            }
            for cat, amt in sorted(category_map.items(), key=lambda x: x[1], reverse=True)
        ],
        "group_overview": [
            {
                "group_id": gid,
                "group_name": group_map[gid].name if gid in group_map else f"Group {gid}",
                "amount_minor": amt,
                "amount": float(from_minor_units(amt, active_currency)),
            }
            for gid, amt in sorted(group_spend_map.items(), key=lambda x: x[1], reverse=True)
        ],
        "member_spending": [
            {
                "user_id": uid,
                "name": users_map.get(uid, f"User {uid}"),
                "amount_minor": amt,
                "amount": float(from_minor_units(amt, active_currency)),
            }
            for uid, amt in sorted(member_paid_map.items(), key=lambda x: x[1], reverse=True)
        ],
        "settlement_trends": [
            {
                "month": mo,
                "completed": float(from_minor_units(vals["completed"], active_currency)),
                "pending": float(from_minor_units(vals["pending"], active_currency)),
            }
            for mo, vals in sorted(settlement_monthly.items())
        ],
        "recent_expenses": [
            {
                "id": e.id,
                "group_id": e.group_id,
                "group_name": group_map[e.group_id].name if e.group_id in group_map else "",
                "title": e.title,
                "category": e.category,
                "amount_minor": e.amount_minor,
                "amount": from_minor_units(e.amount_minor, e.currency),
                "currency": e.currency,
                "currency_symbol": get_currency_info(e.currency).symbol,
                "paid_by_name": users_map.get(e.paid_by_id, "Member"),
                "split_method": e.split_method,
                "expense_date": e.expense_date,
            }
            for e in all_expenses[:8]
        ],
        "recent_activity": [
            {
                "id": l.id,
                "group_id": l.group_id,
                "group_name": group_map[l.group_id].name if l.group_id in group_map else "",
                "event_type": l.event_type,
                "summary": l.summary,
                "actor_name": users_map.get(l.actor_id, "System") if l.actor_id else "System",
                "created_at": l.created_at,
            }
            for l in logs
        ],
    }


@router.get("/search", dependencies=[Depends(require_scope("read"))])
def global_search(
    q: str = Query(min_length=1, max_length=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Search across the authenticated user's groups and expenses."""
    pattern = f"%{q.strip()}%"
    groups = (
        db.query(Group)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .filter(GroupMember.user_id == user.id)
        .all()
    )
    group_ids = [g.id for g in groups]
    group_map = {g.id: g for g in groups}

    matching_groups = [
        {
            "id": g.id,
            "name": g.name,
            "category": g.category,
            "default_currency": g.default_currency,
        }
        for g in groups
        if q.strip().lower() in g.name.lower() or (g.description and q.strip().lower() in g.description.lower())
    ][:8]

    matching_expenses = []
    if group_ids:
        exps = (
            db.query(Expense)
            .filter(
                Expense.group_id.in_(group_ids),
                Expense.title.ilike(pattern) | Expense.category.ilike(pattern) | Expense.notes.ilike(pattern),
            )
            .order_by(Expense.expense_date.desc())
            .limit(12)
            .all()
        )
        matching_expenses = [
            {
                "id": e.id,
                "group_id": e.group_id,
                "group_name": group_map[e.group_id].name if e.group_id in group_map else "",
                "title": e.title,
                "category": e.category,
                "amount": from_minor_units(e.amount_minor, e.currency),
                "currency": e.currency,
                "currency_symbol": get_currency_info(e.currency).symbol,
                "expense_date": e.expense_date,
            }
            for e in exps
        ]

    return {"query": q.strip(), "groups": matching_groups, "expenses": matching_expenses}
