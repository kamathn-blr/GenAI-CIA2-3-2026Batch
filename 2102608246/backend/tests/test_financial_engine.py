"""Unit tests for money minor-unit math, 5 split methods, balance ledger, and debt simplification."""
from __future__ import annotations

from decimal import Decimal

import pytest

from app.services.balance_engine import (
    LedgerExpense,
    LedgerSettlement,
    compute_currency_balances,
    simplify_debts,
)
from app.services.money import (
    MoneyValidationError,
    convert_minor_units,
    from_minor_units,
    to_minor_units,
)
from app.services.splitting import AllocationInput, SplitValidationError, calculate_split


def test_currency_precision_minor_units():
    assert to_minor_units("125.50", "USD") == 12550
    assert from_minor_units(12550, "USD") == "125.50"

    # Zero-decimal currency (JPY)
    assert to_minor_units("5000", "JPY") == 5000
    assert from_minor_units(5000, "JPY") == "5000"
    with pytest.raises(MoneyValidationError):
        to_minor_units("5000.5", "JPY")

    # Three-decimal currency (KWD)
    assert to_minor_units("12.345", "KWD") == 12345
    assert from_minor_units(12345, "KWD") == "12.345"

    # Classic float-trapping value
    assert to_minor_units("0.10", "USD") + to_minor_units("0.20", "USD") == 30
    assert from_minor_units(30, "USD") == "0.30"


def test_currency_conversion_exact_decimal():
    # 100.00 USD -> JPY at 150.256
    assert convert_minor_units(10000, "USD", "JPY", Decimal("150.256")) == 15026
    # Same currency identity
    assert convert_minor_units(9999, "EUR", "EUR", Decimal("1")) == 9999


def test_equal_split_rounding_exact_sum():
    # $100.00 split among 3 => 33.34 + 33.33 + 33.33 == 100.00
    res = calculate_split(
        total_minor=10000,
        currency="USD",
        method="equal",
        allocations=[AllocationInput(1), AllocationInput(2), AllocationInput(3)],
    )
    assert [r.share_minor for r in res] == [3334, 3333, 3333]
    assert sum(r.share_minor for r in res) == 10000


def test_percentage_split_validation_and_precision():
    res = calculate_split(
        total_minor=10000,
        currency="USD",
        method="percentage",
        allocations=[
            AllocationInput(1, "50"),
            AllocationInput(2, "33.33"),
            AllocationInput(3, "16.67"),
        ],
    )
    assert sum(r.share_minor for r in res) == 10000
    assert [r.share_minor for r in res] == [5000, 3333, 1667]

    with pytest.raises(SplitValidationError):
        calculate_split(
            total_minor=10000,
            currency="USD",
            method="percentage",
            allocations=[AllocationInput(1, "50"), AllocationInput(2, "40")],
        )


def test_exact_split_validation():
    res = calculate_split(
        total_minor=7525,
        currency="USD",
        method="exact",
        allocations=[AllocationInput(1, "25.00"), AllocationInput(2, "50.25")],
    )
    assert [r.share_minor for r in res] == [2500, 5025]

    with pytest.raises(SplitValidationError):
        calculate_split(
            total_minor=7525,
            currency="USD",
            method="exact",
            allocations=[AllocationInput(1, "25.00"), AllocationInput(2, "50.00")],
        )


def test_shares_split_proportional_exact():
    # 2 : 1 : 1 on $100.00 => 50, 25, 25
    res = calculate_split(
        total_minor=10000,
        currency="USD",
        method="shares",
        allocations=[AllocationInput(1, "2"), AllocationInput(2, "1"), AllocationInput(3, "1")],
    )
    assert [r.share_minor for r in res] == [5000, 2500, 2500]

    # 1 : 1 : 1 on ¥100 => 34, 33, 33
    res_jpy = calculate_split(
        total_minor=100,
        currency="JPY",
        method="shares",
        allocations=[AllocationInput(1, "1"), AllocationInput(2, "1"), AllocationInput(3, "1")],
    )
    assert sum(r.share_minor for r in res_jpy) == 100


def test_custom_split_with_labels():
    res = calculate_split(
        total_minor=6000,
        currency="EUR",
        method="custom",
        allocations=[
            AllocationInput(1, "40.00", label="Main + wine"),
            AllocationInput(2, "20.00", label="Salad"),
        ],
    )
    assert [r.share_minor for r in res] == [4000, 2000]
    assert res[0].label == "Main + wine"


def test_debt_simplification_prompt_example():
    """Verify exact prompt scenario: A owes B $30, B owes C $20, C owes A $10.

    Net balances: A = -20, B = +10, C = +10.
    Simplified: A -> B $10, A -> C $10 (2 transfers, sum = 0).
    """
    users = {
        1: {"full_name": "Person A"},
        2: {"full_name": "Person B"},
        3: {"full_name": "Person C"},
    }
    expenses = [
        LedgerExpense(1, "USD", 3000, paid_by_id=2, allocations=[(1, 3000)]),  # A owes B $30
        LedgerExpense(2, "USD", 2000, paid_by_id=3, allocations=[(2, 2000)]),  # B owes C $20
        LedgerExpense(3, "USD", 1000, paid_by_id=1, allocations=[(3, 1000)]),  # C owes A $10
    ]
    ledgers = compute_currency_balances([1, 2, 3], expenses, [])
    bals = ledgers["USD"]
    net_map = {b.user_id: b.net_balance_minor for b in bals}
    assert net_map == {1: -2000, 2: 1000, 3: 1000}
    assert sum(net_map.values()) == 0

    transfers, explanation = simplify_debts(bals, users)
    assert explanation["reconciles_to_zero"] is True
    assert len(transfers) == 2
    assert {(t.from_user_id, t.to_user_id, t.amount_minor) for t in transfers} == {
        (1, 2, 1000),
        (1, 3, 1000),
    }

    # Applying completed settlements brings everyone to exact 0
    settlements = [
        LedgerSettlement(idx, "USD", t.from_user_id, t.to_user_id, t.amount_minor, "completed")
        for idx, t in enumerate(transfers, start=1)
    ]
    final_bals = compute_currency_balances([1, 2, 3], expenses, settlements)["USD"]
    assert all(b.net_balance_minor == 0 for b in final_bals)
