import logging
from datetime import datetime

from app.core.errors import AppError
from app.database.supabase_client import get_supabase

logger = logging.getLogger(__name__)

def _rows(table: str, user_id: str, columns: str = "*") -> list[dict]:
    try:
        response = get_supabase().table(table).select(columns).eq("user_id", user_id).execute()
        return response.data or []
    except Exception as exc:
        logger.exception("Dashboard query failed for table %s", table)
        raise AppError(502, "DASHBOARD_QUERY_FAILED", "Dashboard data could not be loaded.") from exc

def _parse_time(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None

def build_dashboard_summary(user_id: str) -> dict:
    policies = _rows("policies", user_id, "id,file_name,policy_name,insurer_name,status,created_at")
    analyses = _rows("policy_analyses", user_id, "id,policy_id,created_at,premium_amount,sum_insured")
    comparisons = _rows("comparisons", user_id, "id,created_at")
    exclusions = _rows("exclusions", user_id, "policy_id,title,severity")
    coverages = _rows("coverage_items", user_id, "policy_id,category,title,limit_amount")

    policy_by_id = {row["id"]: row for row in policies}
    analysis_by_policy = {row.get("policy_id"): row for row in analyses if row.get("policy_id")}
    processing_times = []
    for row in analyses:
        start = _parse_time(policy_by_id.get(row.get("policy_id"), {}).get("created_at"))
        end = _parse_time(row.get("created_at"))
        if start and end and end >= start:
            processing_times.append((end - start).total_seconds())

    recent = []
    for row in policies:
        recent.append({"activity_id": f"policy-{row['id']}", "policy_id": row["id"], "label": f"{row.get('policy_name') or row.get('file_name') or 'Policy'} uploaded", "status": row.get("status", "unknown"), "occurred_at": row.get("created_at")})
    for row in analyses:
        recent.append({"activity_id": f"analysis-{row['id']}", "policy_id": row.get("policy_id"), "label": f"{policy_by_id.get(row.get('policy_id'), {}).get('policy_name') or 'Policy'} analyzed", "status": "completed", "occurred_at": row.get("created_at")})
    recent.sort(key=lambda item: item.get("occurred_at") or "", reverse=True)

    coverage_comparison = []
    premium_comparison = []
    for policy_id, policy in policy_by_id.items():
        analysis = analysis_by_policy.get(policy_id, {})
        item = {"policy_id": policy_id, "policy_name": policy.get("policy_name") or policy.get("file_name") or "Untitled policy"}
        if analysis.get("sum_insured") is not None:
            coverage_comparison.append({**item, "sum_insured": analysis["sum_insured"]})
        if analysis.get("premium_amount") is not None:
            premium_comparison.append({**item, "premium": analysis["premium_amount"]})

    exclusion_counts = {}
    for row in exclusions:
        exclusion_counts.setdefault(row.get("policy_id"), {"policy_id": row.get("policy_id"), "policy_name": policy_by_id.get(row.get("policy_id"), {}).get("policy_name") or "Untitled policy", "exclusions": 0, "high_severity": 0})
        exclusion_counts[row.get("policy_id")]["exclusions"] += 1
        if str(row.get("severity", "")).lower() == "high":
            exclusion_counts[row.get("policy_id")]["high_severity"] += 1

    return {
        "total_uploaded_policies": len(policies),
        "completed_policy_analyses": sum(1 for row in analyses if row.get("policy_id") in policy_by_id),
        "total_comparisons": len(comparisons),
        "average_processing_time_seconds": sum(processing_times) / len(processing_times) if processing_times else None,
        "coverage_comparison": coverage_comparison,
        "premium_comparison": premium_comparison,
        "exclusion_comparison": list(exclusion_counts.values()),
        "waiting_period_comparison": [],
        "recent_activity": recent[:10],
        "policies": [{"policy_id": row["id"], "name": row.get("policy_name") or row.get("file_name") or "Untitled policy", "provider": row.get("insurer_name"), "policy_type": None, "status": row.get("status", "unknown"), "created_at": row.get("created_at"), "updated_at": row.get("created_at")} for row in policies],
    }
