"""Live exchange-rate service with DB caching.

CRITICAL POLICY:
- Never invent or hardcode fake exchange rates.
- If the external provider is unavailable, raise ExchangeRateUnavailableError clearly.
- Preserve exact provider name and fetch timestamp for historical audit snapshots.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.entities import ExchangeRateCache
from app.services.money import normalize_currency


class ExchangeRateUnavailableError(RuntimeError):
    """Raised when live exchange rates cannot be fetched from the configured provider."""


@dataclass(frozen=True)
class RateSnapshot:
    base_currency: str
    provider: str
    rates: dict[str, str]
    fetched_at: datetime
    cached: bool


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _fetch_from_provider(base_currency: str) -> tuple[str, dict[str, str], datetime]:
    settings = get_settings()
    provider = settings.exchange_rate_provider.strip().lower()
    timeout = settings.exchange_rate_timeout_seconds

    try:
        with httpx.Client(timeout=timeout) as client:
            if provider == "frankfurter":
                resp = client.get(
                    "https://api.frankfurter.app/latest",
                    params={"from": base_currency},
                )
                resp.raise_for_status()
                data = resp.json()
                raw_rates = data.get("rates")
                if not isinstance(raw_rates, dict):
                    raise ExchangeRateUnavailableError("Frankfurter API returned unexpected payload.")
                rates = {k.upper(): str(Decimal(str(v))) for k, v in raw_rates.items()}
                rates[base_currency] = "1"
                return "frankfurter.app (ECB)", rates, datetime.now(timezone.utc)

            if provider == "exchangerate_api":
                if not settings.exchange_rate_api_key:
                    raise ExchangeRateUnavailableError(
                        "EXCHANGE_RATE_API_KEY is not configured for provider 'exchangerate_api'."
                    )
                url = f"https://v6.exchangerate-api.com/v6/{settings.exchange_rate_api_key}/latest/{base_currency}"
                resp = client.get(url)
                resp.raise_for_status()
                data = resp.json()
                if data.get("result") != "success":
                    raise ExchangeRateUnavailableError(
                        f"ExchangeRate-API error: {data.get('error-type', 'unknown')}"
                    )
                raw_rates = data.get("conversion_rates")
                if not isinstance(raw_rates, dict):
                    raise ExchangeRateUnavailableError("ExchangeRate-API returned unexpected payload.")
                rates = {k.upper(): str(Decimal(str(v))) for k, v in raw_rates.items()}
                rates[base_currency] = "1"
                return "exchangerate-api.com", rates, datetime.now(timezone.utc)

            # Default: open.er-api.com (free, no key required, real ISO 4217 rates)
            resp = client.get(f"https://open.er-api.com/v6/latest/{base_currency}")
            resp.raise_for_status()
            data = resp.json()
            if data.get("result") != "success":
                raise ExchangeRateUnavailableError(
                    f"Open ER API error: {data.get('error-type', 'unknown')}"
                )
            raw_rates = data.get("rates")
            if not isinstance(raw_rates, dict):
                raise ExchangeRateUnavailableError("Open ER API returned unexpected payload.")
            rates = {k.upper(): str(Decimal(str(v))) for k, v in raw_rates.items()}
            rates[base_currency] = "1"
            return "open.er-api.com", rates, datetime.now(timezone.utc)

    except ExchangeRateUnavailableError:
        raise
    except httpx.HTTPError as exc:
        raise ExchangeRateUnavailableError(
            f"Unable to reach live exchange-rate service ({provider}): {exc.__class__.__name__}."
        ) from exc
    except Exception as exc:
        raise ExchangeRateUnavailableError(
            f"Failed to parse live exchange rates ({provider})."
        ) from exc


def get_exchange_rates(db: Session, base_currency: str, *, force_refresh: bool = False) -> RateSnapshot:
    """Return verified exchange rates for base_currency from cache (within TTL) or live API."""
    base = normalize_currency(base_currency)
    settings = get_settings()
    ttl = timedelta(seconds=settings.exchange_rate_cache_ttl_seconds)
    now = datetime.now(timezone.utc)

    cache_row = db.query(ExchangeRateCache).filter(ExchangeRateCache.base_currency == base).first()
    if cache_row and not force_refresh:
        fetched = _ensure_utc(cache_row.fetched_at)
        if now - fetched <= ttl:
            return RateSnapshot(
                base_currency=base,
                provider=cache_row.provider,
                rates=json.loads(cache_row.rates_json),
                fetched_at=fetched,
                cached=True,
            )

    provider_name, rates, fetched_at = _fetch_from_provider(base)
    payload_json = json.dumps(rates)
    if cache_row:
        cache_row.provider = provider_name
        cache_row.rates_json = payload_json
        cache_row.fetched_at = fetched_at
    else:
        cache_row = ExchangeRateCache(
            base_currency=base,
            provider=provider_name,
            rates_json=payload_json,
            fetched_at=fetched_at,
        )
        db.add(cache_row)
    db.commit()

    return RateSnapshot(
        base_currency=base,
        provider=provider_name,
        rates=rates,
        fetched_at=fetched_at,
        cached=False,
    )


def get_pair_rate(db: Session, from_currency: str, to_currency: str) -> tuple[Decimal, str, datetime]:
    """Get a single verified conversion rate (from -> to), provider name, and fetch timestamp."""
    src = normalize_currency(from_currency)
    dst = normalize_currency(to_currency)
    if src == dst:
        return Decimal("1"), "identity", datetime.now(timezone.utc)

    snapshot = get_exchange_rates(db, src)
    raw = snapshot.rates.get(dst)
    if raw is None:
        raise ExchangeRateUnavailableError(
            f"No verified exchange rate available for {src} -> {dst} from {snapshot.provider}."
        )
    rate = Decimal(raw)
    if rate <= 0 or not rate.is_finite():
        raise ExchangeRateUnavailableError(
            f"Provider {snapshot.provider} returned invalid rate for {src} -> {dst}."
        )
    return rate, snapshot.provider, snapshot.fetched_at
