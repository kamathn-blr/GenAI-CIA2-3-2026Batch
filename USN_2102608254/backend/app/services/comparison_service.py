import re
from uuid import uuid4

from app.document_intelligence.models import EvidenceField, ExtractionStatus
from app.schemas.comparison import ComparisonAssessment, ComparisonFieldResult, ComparisonResponse, ComparisonPolicy, ComparisonValue

NUMERIC_FIELDS = {
    "premium": ("Policy premium", "lower is generally less expensive", "lower"),
    "sum_insured": ("Sum insured", "higher indicates a larger stated limit", "higher"),
    "room_rent_limits": ("Room rent limits", "higher stated limits provide more room-cost headroom", "higher"),
    "pre_existing_disease_waiting_period": ("Pre-existing disease waiting period", "shorter periods provide earlier eligibility", "lower"),
    "specific_disease_waiting_periods": ("Specific disease waiting periods", "shorter periods provide earlier eligibility", "lower"),
    "co_payment": ("Co-payment", "lower co-payment leaves less of an eligible claim to the policyholder", "lower"),
    "deductibles": ("Deductibles", "lower deductibles require less out-of-pocket payment before cover applies", "lower"),
}

QUALITATIVE_FIELDS = {
    "hospitalization_coverage": "Hospitalization coverage",
    "maternity_coverage": "Maternity coverage",
    "exclusions": "Major exclusions",
    "claim_conditions": "Claim conditions",
    "renewal_conditions": "Renewal conditions",
}

FIELD_ORDER = [*NUMERIC_FIELDS.keys(), *QUALITATIVE_FIELDS.keys()]
NUMBER_RE = re.compile(r"(?P<number>\d+(?:[,.]\d+)?)")

def _parse_number(value: str | list[str] | None) -> tuple[float | None, str | None]:
    if not isinstance(value, str):
        return None, None
    match = NUMBER_RE.search(value.replace(",", ""))
    if not match:
        return None, None
    number = float(match.group("number"))
    lower = value.lower()
    if "%" in value or "percent" in lower:
        return number, "percent"
    if "year" in lower or "yr" in lower:
        return number * 12, "months"
    if "month" in lower:
        return number, "months"
    if "day" in lower:
        return number / 30, "months"
    if any(token in lower for token in ("₹", "inr", "$", "usd", "eur", "gbp")):
        currency = "INR" if "₹" in value or "inr" in lower else "USD" if "$" in value or "usd" in lower else "currency"
        return number, currency
    return number, "number"

def _normal(value: object) -> str:
    if isinstance(value, list):
        return " | ".join(str(item).strip().lower() for item in value)
    return str(value or "").strip().lower()

def _missing_assessment(evidence: EvidenceField) -> ComparisonAssessment:
    return ComparisonAssessment.NOT_FOUND if evidence.status == ExtractionStatus.NOT_FOUND else ComparisonAssessment.UNCLEAR

def _compare_numeric(values: list[ComparisonValue], direction: str) -> dict[str, ComparisonAssessment]:
    assessments: dict[str, ComparisonAssessment] = {}
    comparable = [item for item in values if item.evidence.status == ExtractionStatus.EXPLICITLY_STATED and item.numeric_value is not None]
    for item in values:
        if item not in comparable:
            assessments[item.policy_id] = _missing_assessment(item.evidence)
    units = {item.unit for item in comparable}
    if len(comparable) != len(values) or len(units) != 1:
        for item in comparable:
            assessments[item.policy_id] = ComparisonAssessment.UNCLEAR
        return assessments
    numbers = [item.numeric_value for item in comparable]
    best = max(numbers) if direction == "higher" else min(numbers)
    worst = min(numbers) if direction == "higher" else max(numbers)
    all_equal = best == worst
    for item in comparable:
        if all_equal:
            assessments[item.policy_id] = ComparisonAssessment.EQUIVALENT
        elif item.numeric_value == best:
            assessments[item.policy_id] = ComparisonAssessment.BETTER
        elif item.numeric_value == worst:
            assessments[item.policy_id] = ComparisonAssessment.WORSE
        else:
            assessments[item.policy_id] = ComparisonAssessment.DIFFERENT
    return assessments

def compare_policies(policies: list[ComparisonPolicy], evaluation_method: str | None = None) -> ComparisonResponse:
    fields: list[ComparisonFieldResult] = []
    chart_data: list[dict] = []
    for field_key in FIELD_ORDER:
        label, direction_description, direction = NUMERIC_FIELDS.get(field_key, (QUALITATIVE_FIELDS[field_key], None, None))
        values: list[ComparisonValue] = []
        for policy in policies:
            evidence = getattr(policy.extraction, field_key)
            numeric_value, unit = _parse_number(evidence.value)
            values.append(ComparisonValue(policy_id=policy.policy_id, policy_name=policy.policy_name, evidence=evidence, numeric_value=numeric_value, unit=unit))
        if direction:
            assessments = _compare_numeric(values, direction)
            comparison_type = "numeric"
            complete = all(item.evidence.status == ExtractionStatus.EXPLICITLY_STATED and item.numeric_value is not None for item in values) and len({item.unit for item in values}) == 1
            explanation = direction_description if complete else "A reliable numeric comparison is not possible because at least one value is missing, unclear, or expressed in a different unit."
            for item in values:
                if item.numeric_value is not None:
                    chart_data.append({"field_key": field_key, "label": label, "policy_id": item.policy_id, "policy_name": item.policy_name, "value": item.numeric_value, "unit": item.unit, "source_page": item.evidence.source_page})
        else:
            explicit = [item for item in values if item.evidence.status == ExtractionStatus.EXPLICITLY_STATED]
            same = len(explicit) == len(values) and len({_normal(item.evidence.value) for item in values}) == 1
            assessments = {item.policy_id: (ComparisonAssessment.EQUIVALENT if same else ComparisonAssessment.DIFFERENT if item.evidence.status == ExtractionStatus.EXPLICITLY_STATED else _missing_assessment(item.evidence)) for item in values}
            comparison_type = "qualitative"
            complete = len(explicit) == len(values)
            explanation = "The policies state equivalent terms." if same else "The policies state different terms; review each source page because this field cannot be ranked without a defined evaluation method."
        fields.append(ComparisonFieldResult(field_key=field_key, label=label, comparison_type=comparison_type, direction=direction, values=values, assessments=assessments, tradeoff_explanation=explanation, evidence_complete=complete))
    return ComparisonResponse(comparison_id=str(uuid4()), policies=policies, fields=fields, chart_data=chart_data, evaluation_method=evaluation_method)
