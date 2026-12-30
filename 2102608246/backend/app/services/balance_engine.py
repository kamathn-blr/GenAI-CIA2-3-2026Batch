"""Deterministic balance calculation engine and debt simplification algorithm.

Rules:
- Balances are ALWAYS computed strictly per currency ledger (no silent FX mixing).
- Positive net balance => member should RECEIVE money (creditor).
- Negative net balance => member OWES money (debtor).
- Zero net balance => member is SETTLED.
- Within every currency ledger, sum(member_net_balance_minor) == 0 strictly.
- Only COMPLETED settlements affect settled net balances. Pending settlements are tracked separately.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Sequence

from app.services.money import format_money, from_minor_units, get_currency_info


@dataclass(frozen=True)
class LedgerExpense:
    expense_id: int
    currency: str
    amount_minor: int
    paid_by_id: int
    allocations: Sequence[tuple[int, int]]  # (user_id, share_minor)


@dataclass(frozen=True)
class LedgerSettlement:
    settlement_id: int
    currency: str
    from_user_id: int
    to_user_id: int
    amount_minor: int
    status: str  # pending | completed | cancelled


@dataclass(frozen=True)
class MemberBalance:
    user_id: int
    currency: str
    total_paid_minor: int
    total_share_minor: int
    settlements_paid_minor: int
    settlements_received_minor: int
    net_balance_minor: int

    def as_dict(self, user_lookup: dict[int, dict]) -> dict:
        info = get_currency_info(self.currency)
        status = (
            "owed" if self.net_balance_minor > 0 else ("owes" if self.net_balance_minor < 0 else "settled")
        )
        return {
            "user_id": self.user_id,
            "user": user_lookup.get(self.user_id, {"id": self.user_id, "full_name": f"User {self.user_id}"}),
            "currency": info.code,
            "currency_symbol": info.symbol,
            "total_paid_minor": self.total_paid_minor,
            "total_paid": from_minor_units(self.total_paid_minor, info.code),
            "total_share_minor": self.total_share_minor,
            "total_share": from_minor_units(self.total_share_minor, info.code),
            "settlements_paid_minor": self.settlements_paid_minor,
            "settlements_paid": from_minor_units(self.settlements_paid_minor, info.code),
            "settlements_received_minor": self.settlements_received_minor,
            "settlements_received": from_minor_units(self.settlements_received_minor, info.code),
            "net_balance_minor": self.net_balance_minor,
            "net_balance": from_minor_units(self.net_balance_minor, info.code),
            "status": status,
        }


@dataclass(frozen=True)
class SimplifiedTransfer:
    from_user_id: int
    to_user_id: int
    amount_minor: int
    currency: str
    reason: str

    def as_dict(self, user_lookup: dict[int, dict]) -> dict:
        info = get_currency_info(self.currency)
        return {
            "from_user_id": self.from_user_id,
            "from_user": user_lookup.get(self.from_user_id, {"id": self.from_user_id, "full_name": f"User {self.from_user_id}"}),
            "to_user_id": self.to_user_id,
            "to_user": user_lookup.get(self.to_user_id, {"id": self.to_user_id, "full_name": f"User {self.to_user_id}"}),
            "amount_minor": self.amount_minor,
            "amount": from_minor_units(self.amount_minor, info.code),
            "currency": info.code,
            "currency_symbol": info.symbol,
            "payment_status": "suggested",
            "reason": self.reason,
        }


def compute_currency_balances(
    member_ids: Sequence[int],
    expenses: Sequence[LedgerExpense],
    settlements: Sequence[LedgerSettlement],
) -> dict[str, list[MemberBalance]]:
    """Compute exact balances grouped by currency ledger."""
    currencies: set[str] = set()
    for exp in expenses:
        currencies.add(exp.currency)
    for stl in settlements:
        if stl.status == "completed":
            currencies.add(stl.currency)

    ledgers: dict[str, list[MemberBalance]] = {}
    for currency in sorted(currencies):
        all_users = set(member_ids)
        paid: dict[int, int] = defaultdict(int)
        owed: dict[int, int] = defaultdict(int)
        settled_out: dict[int, int] = defaultdict(int)
        settled_in: dict[int, int] = defaultdict(int)

        for exp in expenses:
            if exp.currency != currency:
                continue
            all_users.add(exp.paid_by_id)
            paid[exp.paid_by_id] += exp.amount_minor
            for uid, share_minor in exp.allocations:
                all_users.add(uid)
                owed[uid] += share_minor

        for stl in settlements:
            if stl.currency != currency or stl.status != "completed":
                continue
            all_users.add(stl.from_user_id)
            all_users.add(stl.to_user_id)
            # Payer sending money improves payer's net balance (+amount)
            # and reduces receiver's net balance (-amount).
            settled_out[stl.from_user_id] += stl.amount_minor
            settled_in[stl.to_user_id] += stl.amount_minor

        rows: list[MemberBalance] = []
        for uid in sorted(all_users):
            net = paid[uid] - owed[uid] + settled_out[uid] - settled_in[uid]
            rows.append(
                MemberBalance(
                    user_id=uid,
                    currency=currency,
                    total_paid_minor=paid[uid],
                    total_share_minor=owed[uid],
                    settlements_paid_minor=settled_out[uid],
                    settlements_received_minor=settled_in[uid],
                    net_balance_minor=net,
                )
            )
        # Mathematical ledger integrity check
        total_net = sum(r.net_balance_minor for r in rows)
        if total_net != 0:
            raise ValueError(
                f"Ledger imbalance detected for currency {currency}: sum of net balances = {total_net}"
            )
        ledgers[currency] = rows

    return ledgers


def simplify_debts(
    balances: Sequence[MemberBalance],
    user_lookup: dict[int, dict],
) -> tuple[list[SimplifiedTransfer], dict]:
    """Compute a minimal set of settlement transfers that reconciles all net balances to zero.

    Strategy:
      1. Pass 1: Match exact opposite pairs (debtor == -creditor) to eliminate 2 balances in 1 transfer.
      2. Pass 2: Greedy min-cash-flow matching largest remaining debtor with largest remaining creditor.
    Returns (transfers, explanation_metadata).
    """
    if not balances:
        return [], {
            "total_participants": 0,
            "active_non_zero_participants": 0,
            "raw_pair_count": 0,
            "simplified_transfer_count": 0,
            "transactions_saved": 0,
            "sum_of_net_balances_minor": 0,
            "reconciles_to_zero": True,
            "summary": "No transactions in this currency yet.",
            "steps": [],
        }

    currency = balances[0].currency
    net_map: dict[int, int] = {b.user_id: b.net_balance_minor for b in balances}
    sum_net = sum(net_map.values())
    if sum_net != 0:
        raise ValueError(f"Cannot simplify unbalanced {currency} ledger (sum={sum_net}).")

    def display_name(uid: int) -> str:
        return user_lookup.get(uid, {}).get("full_name", f"User {uid}")

    debtors: dict[int, int] = {uid: -bal for uid, bal in net_map.items() if bal < 0}
    creditors: dict[int, int] = {uid: bal for uid, bal in net_map.items() if bal > 0}
    active_count = len(debtors) + len(creditors)
    raw_pair_count = max(0, len(debtors) * len(creditors))

    transfers: list[SimplifiedTransfer] = []
    steps: list[str] = []

    # Pass 1: Exact matching pairs (eliminates 2 parties per single payment)
    for d_id in sorted(list(debtors.keys())):
        d_amt = debtors.get(d_id, 0)
        if d_amt == 0:
            continue
        exact_match = next(
            (c_id for c_id in sorted(creditors.keys()) if creditors[c_id] == d_amt),
            None,
        )
        if exact_match is not None:
            reason = (
                f"Exact offset: {display_name(d_id)} owes {format_money(d_amt, currency)}, "
                f"matching {display_name(exact_match)}'s exact receivable balance."
            )
            transfers.append(
                SimplifiedTransfer(
                    from_user_id=d_id,
                    to_user_id=exact_match,
                    amount_minor=d_amt,
                    currency=currency,
                    reason=reason,
                )
            )
            steps.append(reason)
            del debtors[d_id]
            del creditors[exact_match]

    # Pass 2: Greedy largest-debtor to largest-creditor matching
    while debtors and creditors:
        d_id, d_amt = max(debtors.items(), key=lambda kv: (kv[1], -kv[0]))
        c_id, c_amt = max(creditors.items(), key=lambda kv: (kv[1], -kv[0]))
        pay_amt = min(d_amt, c_amt)
        reason = (
            f"Net balance match: {display_name(d_id)} (owes {format_money(d_amt, currency)}) "
            f"pays {format_money(pay_amt, currency)} to {display_name(c_id)} "
            f"(owed {format_money(c_amt, currency)})."
        )
        transfers.append(
            SimplifiedTransfer(
                from_user_id=d_id,
                to_user_id=c_id,
                amount_minor=pay_amt,
                currency=currency,
                reason=reason,
            )
        )
        steps.append(reason)

        remaining_d = d_amt - pay_amt
        remaining_c = c_amt - pay_amt
        if remaining_d == 0:
            del debtors[d_id]
        else:
            debtors[d_id] = remaining_d
        if remaining_c == 0:
            del creditors[c_id]
        else:
            creditors[c_id] = remaining_c

    # Verify reconciliation proof mathematically
    reconciled = dict(net_map)
    for tr in transfers:
        reconciled[tr.from_user_id] += tr.amount_minor
        reconciled[tr.to_user_id] -= tr.amount_minor
    reconciles_to_zero = all(v == 0 for v in reconciled.values())

    saved = max(0, raw_pair_count - len(transfers))
    if not transfers:
        summary = f"All {currency} balances are completely settled."
    else:
        summary = (
            f"{len(transfers)} simplified {currency} transfer(s) settle all {active_count} "
            f"non-zero balance(s)"
            + (f", avoiding {saved} unnecessary pairwise payment(s)." if saved > 0 else ".")
        )

    explanation = {
        "total_participants": len(balances),
        "active_non_zero_participants": active_count,
        "raw_pair_count": raw_pair_count,
        "simplified_transfer_count": len(transfers),
        "transactions_saved": saved,
        "sum_of_net_balances_minor": sum_net,
        "reconciles_to_zero": reconciles_to_zero,
        "summary": summary,
        "steps": steps,
    }
    return transfers, explanation


def compute_pairwise_net_debts(
    expenses: Sequence[LedgerExpense],
    settlements: Sequence[LedgerSettlement],
) -> dict[str, list[tuple[int, int, int]]]:
    """Compute unsimplified pairwise net obligations for comparison against simplified transfers.

    Returns {currency: [(from_user_id, to_user_id, amount_minor), ...]}.
    """
    pair_totals: dict[str, dict[tuple[int, int], int]] = defaultdict(lambda: defaultdict(int))
    for exp in expenses:
        for uid, share in exp.allocations:
            if uid == exp.paid_by_id or share == 0:
                continue
            a, b = sorted((uid, exp.paid_by_id))
            if uid == a:
                pair_totals[exp.currency][(a, b)] += share  # a owes b
            else:
                pair_totals[exp.currency][(a, b)] -= share  # b owes a

    for stl in settlements:
        if stl.status != "completed":
            continue
        a, b = sorted((stl.from_user_id, stl.to_user_id))
        if stl.from_user_id == a:
            pair_totals[stl.currency][(a, b)] -= stl.amount_minor
        else:
            pair_totals[stl.currency][(a, b)] += stl.amount_minor

    result: dict[str, list[tuple[int, int, int]]] = {}
    for currency, pairs in sorted(pair_totals.items()):
        edges: list[tuple[int, int, int]] = []
        for (a, b), amt in sorted(pairs.items()):
            if amt > 0:
                edges.append((a, b, amt))
            elif amt < 0:
                edges.append((b, a, -amt))
        result[currency] = edges
    return result
