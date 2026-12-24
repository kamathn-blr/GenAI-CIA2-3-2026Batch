"""Deterministic comparison of page-verified policy analysis findings."""
import re

from services.gemini_service import MISSING


COMPARISON_FIELDS = (
    ("Insurance company", "insurance_company"),
    ("Policy name", "policy_name"),
    ("Policy type", "policy_type"),
    ("Premium", "premium"),
    ("Sum insured", "sum_insured"),
    ("Deductibles", "deductibles"),
    ("Co-payments", "co_payments"),
    ("Room rent limits", "room_rent"),
    ("ICU limits", "icu"),
    ("Hospitalisation coverage", "hospitalisation"),
    ("Daycare benefits", "daycare"),
    ("Maternity benefits", "maternity"),
    ("Ambulance coverage", "ambulance"),
    ("Exclusions", "exclusions"),
    ("Waiting periods", "waiting_periods"),
    ("Important conditions", "important_conditions"),
    ("Sub-limits", "sub_limits"),
)


def _findings(analysis, keys):
    result = []
    for key in keys:
        for item in analysis.get(key, []):
            if item.get("text") and item["text"] != MISSING:
                result.append({"text": item["text"], "page": item.get("page"),
                               "explanation": item.get("explanation", "")})
    return result


def _normalized(findings):
    return sorted(re.sub(r"\s+", " ", item["text"]).strip().casefold()
                  for item in findings)


def compare_analyses(policy_a, policy_b):
    rows = []
    for label, key in COMPARISON_FIELDS:
        keys = ("claims", "renewals", "other_conditions") if key == "important_conditions" else (key,)
        a = _findings(policy_a, keys)
        b = _findings(policy_b, keys)
        if not a and not b:
            status = "Missing from both"
            note = "This information was not identified in either uploaded document."
        elif not a:
            status = "Missing from Policy A"
            note = "This information was not identified in Policy A."
        elif not b:
            status = "Missing from Policy B"
            note = "This information was not identified in Policy B."
        elif _normalized(a) == _normalized(b):
            status = "Similar"
            note = "The extracted wording matches in both documents."
        elif len(a) > 1 or len(b) > 1:
            status = "Requires review"
            note = "Multiple excerpts were found. Review the cited clauses in both documents."
        else:
            status = "Different"
            note = "The extracted wording differs. Review both cited clauses in context."
        rows.append({"field": label, "status": status, "policy_a": a,
                     "policy_b": b, "comparison_note": note})
    return rows
