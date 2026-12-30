"""Deterministic expense splitting engine supporting 5 exact splitting methods.

All calculations operate on integer minor currency units and exact Python Decimal arithmetic.
Binary floating-point is never used. Every valid split strictly guarantees:
    sum(allocation.share_minor for allocation in result) == total_amount_minor
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_FLOOR
from typing import Literal, Optional, Sequence

from app.services.money import (
    MoneyValidationError,
    from_minor_units,
    get_currency_info,
    parse_decimal,
    to_minor_units,
)

SplitMethod = Literal["equal", "percentage", "exact", "shares", "custom"]
VALID_SPLIT_METHODS: set[str] = {"equal", "percentage", "exact", "shares", "custom"}


class SplitValidationError(ValueError):
    """Raised when split inputs violate financial integrity rules."""


@dataclass(frozen=True)
class AllocationInput:
    user_id: int
    value: Optional[str | int | Decimal] = None
    label: Optional[str] = None


@dataclass(frozen=True)
class AllocationResult:
    user_id: int
    share_minor: int
    input_value: Optional[str] = None
    label: Optional[str] = None

    def as_dict(self, currency: str) -> dict:
        return {
            "user_id": self.user_id,
            "share_minor": self.share_minor,
            "share_amount": from_minor_units(self.share_minor, currency),
            "input_value": self.input_value,
            "label": self.label,
        }


def _distribute_by_weights(
    total_minor: int,
    entries: Sequence[tuple[int, Decimal, Optional[str], Optional[str]]],
) -> list[AllocationResult]:
    """Largest-remainder proportional distribution guaranteeing exact total_minor sum.

    Ties in remainder are broken deterministically by participant order.
    """
    total_weight = sum((w for _, w, _, _ in entries), Decimal("0"))
    if total_weight <= 0:
        raise SplitValidationError("Total split weights must be greater than zero.")

    floors: list[int] = []
    remainders: list[tuple[Decimal, int]] = []
    for idx, (_uid, weight, _input_val, _label) in enumerate(entries):
        exact_share = (Decimal(total_minor) * weight) / total_weight
        floored = int(exact_share.to_integral_value(rounding=ROUND_FLOOR))
        floors.append(floored)
        remainders.append((exact_share - Decimal(floored), idx))

    leftover = total_minor - sum(floors)
    # Sort descending by fractional remainder, ascending by index for determinism
    remainders.sort(key=lambda item: (-item[0], item[1]))
    for i in range(leftover):
        floors[remainders[i][1]] += 1

    results = [
        AllocationResult(
            user_id=entries[i][0],
            share_minor=floors[i],
            input_value=entries[i][2],
            label=entries[i][3],
        )
        for i in range(len(entries))
    ]
    assert sum(r.share_minor for r in results) == total_minor
    return results


def calculate_split(
    total_minor: int,
    currency: str,
    method: str,
    allocations: Sequence[AllocationInput],
) -> list[AllocationResult]:
    """Compute exact participant allocations for an expense."""
    if total_minor <= 0:
        raise SplitValidationError("Expense amount must be strictly greater than zero.")

    info = get_currency_info(currency)
    method_norm = (method or "").strip().lower()
    if method_norm not in VALID_SPLIT_METHODS:
        raise SplitValidationError(
            f"Unsupported split method '{method}'. Expected one of: {', '.join(sorted(VALID_SPLIT_METHODS))}."
        )

    if not allocations:
        raise SplitValidationError("At least one participant is required to split an expense.")

    seen_users: set[int] = set()
    for item in allocations:
        if item.user_id in seen_users:
            raise SplitValidationError(f"Duplicate participant user_id={item.user_id} in split.")
        seen_users.add(item.user_id)

    # Sort deterministically by user_id for reproducible rounding distribution
    ordered = sorted(allocations, key=lambda a: a.user_id)

    if method_norm == "equal":
        n = len(ordered)
        base, remainder = divmod(total_minor, n)
        results: list[AllocationResult] = []
        for idx, item in enumerate(ordered):
            share = base + (1 if idx < remainder else 0)
            results.append(
                AllocationResult(
                    user_id=item.user_id,
                    share_minor=share,
                    input_value=f"1/{n}",
                    label=item.label,
                )
            )
        return results

    if method_norm == "percentage":
        entries: list[tuple[int, Decimal, Optional[str], Optional[str]]] = []
        total_pct = Decimal("0")
        for item in ordered:
            if item.value is None:
                raise SplitValidationError(
                    f"Missing percentage value for participant user_id={item.user_id}."
                )
            try:
                pct = parse_decimal(item.value)
            except MoneyValidationError as exc:
                raise SplitValidationError(str(exc)) from exc
            if pct < 0 or pct > Decimal("100"):
                raise SplitValidationError("Percentages must be between 0 and 100.")
            total_pct += pct
            entries.append((item.user_id, pct, format(pct, "f"), item.label))

        if abs(total_pct - Decimal("100")) > Decimal("0.0001"):
            raise SplitValidationError(
                f"Percentage split must total 100%. Current total: {format(total_pct, 'f')}%."
            )
        return _distribute_by_weights(total_minor, entries)

    if method_norm == "shares":
        entries = []
        for item in ordered:
            if item.value is None:
                raise SplitValidationError(
                    f"Missing share value for participant user_id={item.user_id}."
                )
            try:
                weight = parse_decimal(item.value)
            except MoneyValidationError as exc:
                raise SplitValidationError(str(exc)) from exc
            if weight < 0:
                raise SplitValidationError("Share values cannot be negative.")
            entries.append((item.user_id, weight, format(weight, "f"), item.label))
        return _distribute_by_weights(total_minor, entries)

    # Both "exact" and "custom" require explicit monetary amounts summing strictly to total_minor
    results = []
    allocated_sum = 0
    for item in ordered:
        if item.value is None:
            raise SplitValidationError(
                f"Missing allocated amount for participant user_id={item.user_id}."
            )
        try:
            share_minor = to_minor_units(item.value, info.code, strict_precision=True)
        except MoneyValidationError as exc:
            raise SplitValidationError(str(exc)) from exc
        if share_minor < 0:
            raise SplitValidationError("Allocated amounts cannot be negative.")
        allocated_sum += share_minor
        results.append(
            AllocationResult(
                user_id=item.user_id,
                share_minor=share_minor,
                input_value=from_minor_units(share_minor, info.code),
                label=item.label,
            )
        )

    if allocated_sum != total_minor:
        expected_str = from_minor_units(total_minor, info.code)
        actual_str = from_minor_units(allocated_sum, info.code)
        diff_str = from_minor_units(total_minor - allocated_sum, info.code)
        raise SplitValidationError(
            f"{method_norm.capitalize()} split total ({actual_str} {info.code}) must match "
            f"expense amount ({expected_str} {info.code}). Remaining difference: {diff_str} {info.code}."
        )
    return results
