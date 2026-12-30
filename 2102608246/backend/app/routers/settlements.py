"""Settlement tracking endpoints (payment recording & lifecycle audit trail).

NOTE: Settlements record payment status and update group balances when marked completed.
No real bank/card transfer is initiated unless a live payment provider is integrated.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_group_membership, require_scope
from app.database import get_db
from app.models.entities import Group, GroupMember, Settlement, SettlementRecord, User
from app.schemas.api import SettlementActionRequest, SettlementCreateRequest
from app.services.activity import log_activity, notify_users
from app.services.money import (
    MoneyValidationError,
    format_money,
    from_minor_units,
    get_currency_info,
    normalize_currency,
    to_minor_units,
)

router = APIRouter(tags=["Settlements"])


def _serialize_settlement(db: Session, stl: Settlement, user_cache: dict[int, User] | None = None, group_cache: dict[int, Group] | None = None) -> dict:
    needed_uids = {stl.from_user_id, stl.to_user_id, stl.created_by_id}
    for rec in stl.records:
        needed_uids.add(rec.actor_id)
    users = user_cache if user_cache is not None else {}
    missing = [uid for uid in needed_uids if uid not in users]
    if missing:
        for u in db.query(User).filter(User.id.in_(missing)).all():
            users[u.id] = u

    groups = group_cache if group_cache is not None else {}
    if stl.group_id not in groups:
        g = db.query(Group).filter(Group.id == stl.group_id).first()
        if g:
            groups[g.id] = g
    grp = groups.get(stl.group_id)

    info = get_currency_info(stl.currency)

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
        "id": stl.id,
        "group_id": stl.group_id,
        "group_name": grp.name if grp else f"Group {stl.group_id}",
        "from_user_id": stl.from_user_id,
        "from_user": _u(stl.from_user_id),
        "to_user_id": stl.to_user_id,
        "to_user": _u(stl.to_user_id),
        "amount_minor": stl.amount_minor,
        "amount": from_minor_units(stl.amount_minor, info.code),
        "currency": info.code,
        "currency_symbol": info.symbol,
        "status": stl.status,
        "payment_method": stl.payment_method,
        "reference_note": stl.reference_note,
        "created_by_id": stl.created_by_id,
        "completed_at": stl.completed_at,
        "cancelled_at": stl.cancelled_at,
        "created_at": stl.created_at,
        "updated_at": stl.updated_at,
        "disclaimer": "SLATE tracks recorded payments and does not execute real bank transfers.",
        "audit_records": [
            {
                "id": r.id,
                "action": r.action,
                "actor": _u(r.actor_id),
                "previous_status": r.previous_status,
                "new_status": r.new_status,
                "note": r.note,
                "created_at": r.created_at,
            }
            for r in sorted(stl.records, key=lambda x: x.created_at)
        ],
    }


@router.get("/api/settlements", dependencies=[Depends(require_scope("read"))])
def list_all_settlements(
    status_filter: Optional[str] = Query(default=None, alias="status", pattern="^(pending|completed|cancelled)$"),
    group_id: Optional[int] = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List settlements across all groups the user belongs to."""
    member_group_ids = [
        row[0] for row in db.query(GroupMember.group_id).filter(GroupMember.user_id == user.id).all()
    ]
    if not member_group_ids:
        return {"settlements": [], "total": 0}

    query = db.query(Settlement).filter(Settlement.group_id.in_(member_group_ids))
    if group_id is not None:
        if group_id not in member_group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No access to this group.")
        query = query.filter(Settlement.group_id == group_id)
    if status_filter:
        query = query.filter(Settlement.status == status_filter)

    rows = query.order_by(Settlement.created_at.desc()).all()
    uc: dict[int, User] = {}
    gc: dict[int, Group] = {}
    return {"settlements": [_serialize_settlement(db, s, uc, gc) for s in rows], "total": len(rows)}


@router.get("/api/groups/{group_id}/settlements", dependencies=[Depends(require_scope("read"))])
def list_group_settlements(
    group_id: int,
    status_filter: Optional[str] = Query(default=None, alias="status", pattern="^(pending|completed|cancelled)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List settlement records for a group."""
    require_group_membership(db, group_id, user.id)
    query = db.query(Settlement).filter(Settlement.group_id == group_id)
    if status_filter:
        query = query.filter(Settlement.status == status_filter)
    rows = query.order_by(Settlement.created_at.desc()).all()
    uc: dict[int, User] = {}
    gc: dict[int, Group] = {}
    return {"settlements": [_serialize_settlement(db, s, uc, gc) for s in rows], "total": len(rows)}


@router.post("/api/groups/{group_id}/settlements", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_scope("write"))])
def create_settlement(
    group_id: int,
    payload: SettlementCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Record a new settlement payment (pending or immediately completed) with duplicate protection."""
    group, _membership = require_group_membership(db, group_id, user.id)
    member_ids = {
        row[0] for row in db.query(GroupMember.user_id).filter(GroupMember.group_id == group_id).all()
    }
    if payload.from_user_id == payload.to_user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sender and receiver must be two different group members.",
        )
    if payload.from_user_id not in member_ids or payload.to_user_id not in member_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both sender and receiver must belong to the group.",
        )

    try:
        currency = normalize_currency(payload.currency)
        info = get_currency_info(currency)
        amount_minor = to_minor_units(payload.amount, currency, strict_precision=True)
    except MoneyValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if amount_minor <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Settlement amount must be greater than zero.",
        )

    # Idempotency key guard
    if payload.idempotency_key:
        existing_idem = (
            db.query(Settlement)
            .filter(Settlement.idempotency_key == payload.idempotency_key.strip())
            .first()
        )
        if existing_idem:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Duplicate settlement request detected (idempotency key already used).",
            )

    # Duplicate pending settlement guard
    duplicate_pending = (
        db.query(Settlement)
        .filter(
            Settlement.group_id == group_id,
            Settlement.from_user_id == payload.from_user_id,
            Settlement.to_user_id == payload.to_user_id,
            Settlement.currency == currency,
            Settlement.amount_minor == amount_minor,
            Settlement.status == "pending",
        )
        .first()
    )
    if duplicate_pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "An identical pending settlement already exists. Complete or cancel it instead "
                "of creating a duplicate record."
            ),
        )

    now = datetime.now(timezone.utc)
    initial_status = "completed" if payload.mark_completed else "pending"
    settlement = Settlement(
        group_id=group.id,
        from_user_id=payload.from_user_id,
        to_user_id=payload.to_user_id,
        amount_minor=amount_minor,
        currency=currency,
        currency_minor_units=info.minor_units,
        status=initial_status,
        payment_method=payload.payment_method,
        reference_note=payload.reference_note,
        idempotency_key=payload.idempotency_key.strip() if payload.idempotency_key else None,
        created_by_id=user.id,
        completed_at=now if payload.mark_completed else None,
    )
    db.add(settlement)
    db.flush()

    db.add(
        SettlementRecord(
            settlement_id=settlement.id,
            action="completed" if payload.mark_completed else "created",
            actor_id=user.id,
            previous_status=None,
            new_status=initial_status,
            note=payload.reference_note or (
                "Payment recorded and marked completed." if payload.mark_completed else "Pending settlement recorded."
            ),
        )
    )

    from_u = db.query(User).filter(User.id == payload.from_user_id).first()
    to_u = db.query(User).filter(User.id == payload.to_user_id).first()
    formatted_amt = format_money(amount_minor, currency)

    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="settlement_completed" if payload.mark_completed else "settlement_created",
        summary=(
            f"{from_u.full_name if from_u else 'Member'} -> {to_u.full_name if to_u else 'Member'}: "
            f"{formatted_amt} ({initial_status})."
        ),
        entity_type="settlement",
        entity_id=settlement.id,
    )
    notify_users(
        db,
        user_ids=[payload.from_user_id, payload.to_user_id],
        exclude_user_id=user.id,
        group_id=group.id,
        notif_type="settlement_completed" if payload.mark_completed else "settlement_request",
        title=f"Settlement {initial_status} in {group.name}",
        message=(
            f"{user.full_name} recorded a {initial_status} payment of {formatted_amt} "
            f"({from_u.full_name if from_u else ''} → {to_u.full_name if to_u else ''})."
        ),
        link=f"/groups/{group.id}",
        preference_flag="notify_settlements",
    )

    group.updated_at = now
    db.commit()
    db.refresh(settlement)
    return _serialize_settlement(db, settlement)


@router.get("/api/settlements/{settlement_id}", dependencies=[Depends(require_scope("read"))])
def get_settlement(
    settlement_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stl = db.query(Settlement).filter(Settlement.id == settlement_id).first()
    if not stl:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Settlement not found.")
    require_group_membership(db, stl.group_id, user.id)
    return _serialize_settlement(db, stl)


@router.post("/api/settlements/{settlement_id}/complete", dependencies=[Depends(require_scope("write"))])
def complete_settlement(
    settlement_id: int,
    payload: SettlementActionRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Mark a pending settlement payment as completed (updates group net balances)."""
    stl = db.query(Settlement).filter(Settlement.id == settlement_id).first()
    if not stl:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Settlement not found.")
    group, membership = require_group_membership(db, stl.group_id, user.id)

    if stl.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot complete a settlement that is already '{stl.status}'.",
        )
    if (
        user.id not in (stl.from_user_id, stl.to_user_id, stl.created_by_id)
        and membership.role not in ("owner", "admin")
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only involved members or group admins can mark this settlement completed.",
        )

    now = datetime.now(timezone.utc)
    stl.status = "completed"
    stl.completed_at = now
    db.add(
        SettlementRecord(
            settlement_id=stl.id,
            action="completed",
            actor_id=user.id,
            previous_status="pending",
            new_status="completed",
            note=(payload.note if payload else None) or "Marked completed.",
        )
    )
    formatted_amt = format_money(stl.amount_minor, stl.currency)
    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="settlement_completed",
        summary=f"{user.full_name} marked settlement #{stl.id} ({formatted_amt}) as completed.",
        entity_type="settlement",
        entity_id=stl.id,
    )
    notify_users(
        db,
        user_ids=[stl.from_user_id, stl.to_user_id],
        exclude_user_id=user.id,
        group_id=group.id,
        notif_type="settlement_completed",
        title=f"Settlement completed in {group.name}",
        message=f"{user.full_name} marked payment of {formatted_amt} as completed.",
        link=f"/groups/{group.id}",
        preference_flag="notify_settlements",
    )
    group.updated_at = now
    db.commit()
    db.refresh(stl)
    return _serialize_settlement(db, stl)


@router.post("/api/settlements/{settlement_id}/cancel", dependencies=[Depends(require_scope("write"))])
def cancel_settlement(
    settlement_id: int,
    payload: SettlementActionRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cancel a pending settlement record."""
    stl = db.query(Settlement).filter(Settlement.id == settlement_id).first()
    if not stl:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Settlement not found.")
    group, membership = require_group_membership(db, stl.group_id, user.id)

    if stl.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only pending settlements can be cancelled (current status: '{stl.status}').",
        )
    if (
        user.id not in (stl.from_user_id, stl.to_user_id, stl.created_by_id)
        and membership.role not in ("owner", "admin")
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only involved members or group admins can cancel this settlement.",
        )

    now = datetime.now(timezone.utc)
    stl.status = "cancelled"
    stl.cancelled_at = now
    db.add(
        SettlementRecord(
            settlement_id=stl.id,
            action="cancelled",
            actor_id=user.id,
            previous_status="pending",
            new_status="cancelled",
            note=(payload.note if payload else None) or "Pending settlement cancelled.",
        )
    )
    formatted_amt = format_money(stl.amount_minor, stl.currency)
    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="settlement_cancelled",
        summary=f"{user.full_name} cancelled pending settlement #{stl.id} ({formatted_amt}).",
        entity_type="settlement",
        entity_id=stl.id,
    )
    group.updated_at = now
    db.commit()
    db.refresh(stl)
    return _serialize_settlement(db, stl)
