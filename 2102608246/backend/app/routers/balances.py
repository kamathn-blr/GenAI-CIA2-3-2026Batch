"""Group balance ledger and debt simplification endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, selectinload

from app.core.deps import get_current_user, require_group_membership, require_scope
from app.database import get_db
from app.models.entities import Expense, GroupMember, Settlement, User
from app.services.balance_engine import (
    LedgerExpense,
    LedgerSettlement,
    compute_currency_balances,
    compute_pairwise_net_debts,
    simplify_debts,
)
from app.services.money import from_minor_units, get_currency_info

router = APIRouter(prefix="/api/groups", tags=["Balances"])


@router.get("/{group_id}/balances", dependencies=[Depends(require_scope("read"))])
def get_group_balances(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Compute authoritative per-currency balances and simplified settlement suggestions."""
    group, _membership = require_group_membership(db, group_id, user.id)
    members = db.query(GroupMember).filter(GroupMember.group_id == group_id).all()
    member_ids = [m.user_id for m in members]
    users_rows = db.query(User).filter(User.id.in_(member_ids)).all() if member_ids else []
    user_lookup = {
        u.id: {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "is_placeholder": bool(getattr(u, "is_placeholder", False)),
            "avatar_url": u.avatar_url,
            "upi_id": getattr(u, "upi_id", None),
        }
        for u in users_rows
    }

    exp_rows = (
        db.query(Expense)
        .options(selectinload(Expense.allocations))
        .filter(Expense.group_id == group_id)
        .all()
    )
    stl_rows = db.query(Settlement).filter(Settlement.group_id == group_id).all()

    ledger_expenses = [
        LedgerExpense(
            expense_id=e.id,
            currency=e.currency,
            amount_minor=e.amount_minor,
            paid_by_id=e.paid_by_id,
            allocations=[(a.user_id, a.share_minor) for a in e.allocations],
        )
        for e in exp_rows
    ]
    ledger_settlements = [
        LedgerSettlement(
            settlement_id=s.id,
            currency=s.currency,
            from_user_id=s.from_user_id,
            to_user_id=s.to_user_id,
            amount_minor=s.amount_minor,
            status=s.status,
        )
        for s in stl_rows
    ]

    balances_map = compute_currency_balances(member_ids, ledger_expenses, ledger_settlements)
    pairwise_map = compute_pairwise_net_debts(ledger_expenses, ledger_settlements)

    ledgers_out = []
    for currency, member_balances in sorted(balances_map.items()):
        info = get_currency_info(currency)
        transfers, explanation = simplify_debts(member_balances, user_lookup)
        pairwise_edges = [
            {
                "from_user_id": f_id,
                "from_user": user_lookup.get(f_id, {"id": f_id, "full_name": f"User {f_id}"}),
                "to_user_id": t_id,
                "to_user": user_lookup.get(t_id, {"id": t_id, "full_name": f"User {t_id}"}),
                "amount_minor": amt,
                "amount": from_minor_units(amt, currency),
                "currency": currency,
            }
            for f_id, t_id, amt in pairwise_map.get(currency, [])
        ]
        ledgers_out.append(
            {
                "currency": info.code,
                "currency_symbol": info.symbol,
                "minor_units": info.minor_units,
                "member_balances": [b.as_dict(user_lookup) for b in member_balances],
                "simplified_settlements": [t.as_dict(user_lookup) for t in transfers],
                "pairwise_debts": pairwise_edges,
                "explanation": explanation,
            }
        )

    return {
        "group_id": group.id,
        "group_name": group.name,
        "default_currency": group.default_currency,
        "multi_currency_notice": (
            "Balances are kept strictly separated per currency ledger to preserve accuracy "
            "without unverified cross-currency aggregation."
            if len(ledgers_out) > 1
            else None
        ),
        "ledgers": ledgers_out,
    }
