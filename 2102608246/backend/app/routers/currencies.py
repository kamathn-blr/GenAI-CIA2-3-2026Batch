"""ISO 4217 currency catalog and live exchange-rate endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.currency import ExchangeRateUnavailableError, get_exchange_rates, get_pair_rate
from app.services.money import (
    SUPPORTED_CURRENCIES,
    MoneyValidationError,
    convert_minor_units,
    from_minor_units,
    normalize_currency,
    to_minor_units,
)

router = APIRouter(prefix="/api/currencies", tags=["Currencies"])


@router.get("")
def list_currencies():
    """List supported ISO 4217 currencies with symbols and exact minor-unit precision."""
    items = [
        {
            "code": c.code,
            "name": c.name,
            "symbol": c.symbol,
            "minor_units": c.minor_units,
            "region": c.region,
        }
        for c in SUPPORTED_CURRENCIES.values()
    ]
    return {"currencies": items, "total": len(items)}


@router.get("/rates")
def get_rates(
    base: str = Query(default="INR", min_length=3, max_length=3),
    force_refresh: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    """Return live exchange rates from the configured provider (cached with timestamp)."""
    try:
        base_code = normalize_currency(base)
        snapshot = get_exchange_rates(db, base_code, force_refresh=force_refresh)
    except MoneyValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ExchangeRateUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{exc} No unverified fallback rates are returned.",
        ) from exc

    # Filter to supported currencies for clean response payload
    filtered = {k: v for k, v in snapshot.rates.items() if k in SUPPORTED_CURRENCIES}
    return {
        "base": snapshot.base_currency,
        "provider": snapshot.provider,
        "fetched_at": snapshot.fetched_at.isoformat(),
        "cached": snapshot.cached,
        "rates": filtered,
        "total": len(filtered),
    }


@router.get("/convert")
def convert_currency(
    amount: str = Query(..., description="Major-unit amount string"),
    from_currency: str = Query(..., alias="from", min_length=3, max_length=3),
    to_currency: str = Query(..., alias="to", min_length=3, max_length=3),
    db: Session = Depends(get_db),
):
    """Convert a monetary amount using a live verified exchange rate."""
    try:
        src = normalize_currency(from_currency)
        dst = normalize_currency(to_currency)
        amount_minor = to_minor_units(amount, src, strict_precision=True)
        rate, provider, fetched_at = get_pair_rate(db, src, dst)
        converted_minor = convert_minor_units(amount_minor, src, dst, rate)
    except MoneyValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ExchangeRateUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{exc} Original amount in {from_currency.upper()} should be preserved.",
        ) from exc

    return {
        "from_currency": src,
        "to_currency": dst,
        "original_amount": from_minor_units(amount_minor, src),
        "converted_amount": from_minor_units(converted_minor, dst),
        "converted_amount_minor": converted_minor,
        "rate": format(rate, "f"),
        "provider": provider,
        "fetched_at": fetched_at.isoformat(),
    }
