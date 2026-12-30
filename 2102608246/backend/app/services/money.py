"""ISO 4217 currency metadata and exact Decimal / integer minor-unit arithmetic."""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_HALF_EVEN


@dataclass(frozen=True)
class CurrencyInfo:
    code: str
    name: str
    symbol: str
    minor_units: int
    region: str


SUPPORTED_CURRENCIES: dict[str, CurrencyInfo] = {
    "USD": CurrencyInfo("USD", "US Dollar", "$", 2, "United States"),
    "EUR": CurrencyInfo("EUR", "Euro", "€", 2, "Eurozone"),
    "GBP": CurrencyInfo("GBP", "British Pound", "£", 2, "United Kingdom"),
    "INR": CurrencyInfo("INR", "Indian Rupee", "₹", 2, "India"),
    "JPY": CurrencyInfo("JPY", "Japanese Yen", "¥", 0, "Japan"),
    "AUD": CurrencyInfo("AUD", "Australian Dollar", "A$", 2, "Australia"),
    "CAD": CurrencyInfo("CAD", "Canadian Dollar", "C$", 2, "Canada"),
    "CHF": CurrencyInfo("CHF", "Swiss Franc", "CHF", 2, "Switzerland"),
    "SGD": CurrencyInfo("SGD", "Singapore Dollar", "S$", 2, "Singapore"),
    "AED": CurrencyInfo("AED", "UAE Dirham", "د.إ", 2, "United Arab Emirates"),
    "CNY": CurrencyInfo("CNY", "Chinese Yuan", "¥", 2, "China"),
    "HKD": CurrencyInfo("HKD", "Hong Kong Dollar", "HK$", 2, "Hong Kong"),
    "NZD": CurrencyInfo("NZD", "New Zealand Dollar", "NZ$", 2, "New Zealand"),
    "SEK": CurrencyInfo("SEK", "Swedish Krona", "kr", 2, "Sweden"),
    "NOK": CurrencyInfo("NOK", "Norwegian Krone", "kr", 2, "Norway"),
    "DKK": CurrencyInfo("DKK", "Danish Krone", "kr", 2, "Denmark"),
    "KRW": CurrencyInfo("KRW", "South Korean Won", "₩", 0, "South Korea"),
    "THB": CurrencyInfo("THB", "Thai Baht", "฿", 2, "Thailand"),
    "MYR": CurrencyInfo("MYR", "Malaysian Ringgit", "RM", 2, "Malaysia"),
    "IDR": CurrencyInfo("IDR", "Indonesian Rupiah", "Rp", 0, "Indonesia"),
    "PHP": CurrencyInfo("PHP", "Philippine Peso", "₱", 2, "Philippines"),
    "VND": CurrencyInfo("VND", "Vietnamese Dong", "₫", 0, "Vietnam"),
    "MXN": CurrencyInfo("MXN", "Mexican Peso", "MX$", 2, "Mexico"),
    "BRL": CurrencyInfo("BRL", "Brazilian Real", "R$", 2, "Brazil"),
    "ZAR": CurrencyInfo("ZAR", "South African Rand", "R", 2, "South Africa"),
    "SAR": CurrencyInfo("SAR", "Saudi Riyal", "﷼", 2, "Saudi Arabia"),
    "QAR": CurrencyInfo("QAR", "Qatari Riyal", "﷼", 2, "Qatar"),
    "PLN": CurrencyInfo("PLN", "Polish Zloty", "zł", 2, "Poland"),
    "CZK": CurrencyInfo("CZK", "Czech Koruna", "Kč", 2, "Czechia"),
    "TRY": CurrencyInfo("TRY", "Turkish Lira", "₺", 2, "Turkey"),
    "KWD": CurrencyInfo("KWD", "Kuwaiti Dinar", "KD", 3, "Kuwait"),
    "BHD": CurrencyInfo("BHD", "Bahraini Dinar", "BD", 3, "Bahrain"),
    "OMR": CurrencyInfo("OMR", "Omani Rial", "OMR", 3, "Oman"),
    "NGN": CurrencyInfo("NGN", "Nigerian Naira", "₦", 2, "Nigeria"),
    "EGP": CurrencyInfo("EGP", "Egyptian Pound", "E£", 2, "Egypt"),
    "PKR": CurrencyInfo("PKR", "Pakistani Rupee", "₨", 2, "Pakistan"),
    "BDT": CurrencyInfo("BDT", "Bangladeshi Taka", "৳", 2, "Bangladesh"),
    "LKR": CurrencyInfo("LKR", "Sri Lankan Rupee", "Rs", 2, "Sri Lanka"),
    "TWD": CurrencyInfo("TWD", "New Taiwan Dollar", "NT$", 2, "Taiwan"),
    "ILS": CurrencyInfo("ILS", "Israeli Shekel", "₪", 2, "Israel"),
}


class MoneyValidationError(ValueError):
    """Raised when a currency code or monetary amount is invalid."""


def normalize_currency(code: str) -> str:
    cleaned = (code or "").strip().upper()
    if cleaned not in SUPPORTED_CURRENCIES:
        raise MoneyValidationError(f"Unsupported ISO 4217 currency code: '{code}'.")
    return cleaned


def get_currency_info(code: str) -> CurrencyInfo:
    return SUPPORTED_CURRENCIES[normalize_currency(code)]


def get_minor_units(code: str) -> int:
    return get_currency_info(code).minor_units


def parse_decimal(value: str | int | Decimal) -> Decimal:
    """Safely parse user numeric input without passing through binary float."""
    if isinstance(value, bool):
        raise MoneyValidationError("Boolean is not a valid monetary value.")
    if isinstance(value, Decimal):
        dec = value
    else:
        raw = str(value).strip()
        if not raw:
            raise MoneyValidationError("Monetary value cannot be empty.")
        try:
            dec = Decimal(raw)
        except InvalidOperation as exc:
            raise MoneyValidationError(f"Invalid decimal number: '{value}'.") from exc
    if not dec.is_finite():
        raise MoneyValidationError("Monetary value must be finite.")
    return dec


def to_minor_units(amount: str | int | Decimal, currency: str, *, strict_precision: bool = True) -> int:
    """Convert a major-unit amount to exact integer minor units."""
    info = get_currency_info(currency)
    dec = parse_decimal(amount)
    scale = Decimal(10) ** info.minor_units
    scaled = dec * scale
    if strict_precision and scaled != scaled.to_integral_value():
        raise MoneyValidationError(
            f"{info.code} supports at most {info.minor_units} decimal place(s); got '{amount}'."
        )
    return int(scaled.quantize(Decimal("1"), rounding=ROUND_HALF_EVEN))


def from_minor_units(amount_minor: int, currency: str) -> str:
    """Convert exact integer minor units to a canonical fixed-precision decimal string."""
    info = get_currency_info(currency)
    scale = Decimal(10) ** info.minor_units
    quantizer = Decimal("1") if info.minor_units == 0 else Decimal("1." + "0" * info.minor_units)
    value = (Decimal(amount_minor) / scale).quantize(quantizer, rounding=ROUND_HALF_EVEN)
    return format(value, "f")


def format_money(amount_minor: int, currency: str) -> str:
    """Format integer minor units as a human-readable currency string for logs/AI context."""
    info = get_currency_info(currency)
    dec_str = from_minor_units(amount_minor, info.code)
    sign = "-" if amount_minor < 0 else ""
    unsigned = dec_str.lstrip("-")
    # Add thousands separators cleanly without floating point
    if "." in unsigned:
        whole, frac = unsigned.split(".", 1)
        formatted = f"{int(whole):,}.{frac}"
    else:
        formatted = f"{int(unsigned):,}"
    return f"{sign}{info.symbol}{formatted} {info.code}"


def convert_minor_units(amount_minor: int, from_currency: str, to_currency: str, rate: Decimal) -> int:
    """Convert integer minor units from one currency to another using an exact Decimal rate."""
    if rate <= 0 or not rate.is_finite():
        raise MoneyValidationError("Exchange rate must be a positive finite decimal.")
    src = get_currency_info(from_currency)
    dst = get_currency_info(to_currency)
    if src.code == dst.code:
        return amount_minor
    major_src = Decimal(amount_minor) / (Decimal(10) ** src.minor_units)
    major_dst = major_src * rate
    scaled_dst = major_dst * (Decimal(10) ** dst.minor_units)
    return int(scaled_dst.quantize(Decimal("1"), rounding=ROUND_HALF_EVEN))
