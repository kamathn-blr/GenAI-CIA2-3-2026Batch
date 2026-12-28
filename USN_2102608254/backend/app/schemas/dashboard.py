from datetime import datetime
from pydantic import BaseModel

class DashboardPolicy(BaseModel):
    policy_id: str
    name: str
    provider: str | None = None
    policy_type: str | None = None
    status: str
    created_at: datetime | None = None
    updated_at: datetime | None = None

class DashboardActivity(BaseModel):
    activity_id: str
    policy_id: str | None = None
    label: str
    status: str
    occurred_at: datetime | None = None

class DashboardSummaryResponse(BaseModel):
    total_uploaded_policies: int
    completed_policy_analyses: int
    total_comparisons: int
    average_processing_time_seconds: float | None = None
    coverage_comparison: list[dict]
    premium_comparison: list[dict]
    exclusion_comparison: list[dict]
    waiting_period_comparison: list[dict]
    recent_activity: list[DashboardActivity]
    policies: list[DashboardPolicy]
