"""Pydantic schemas for all SLATE API requests and responses."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


GROUP_CATEGORIES = [
    "Travel",
    "Household",
    "Accommodation",
    "Events",
    "Dining",
    "Business",
    "Other",
]

EXPENSE_CATEGORIES = [
    "Food",
    "Restaurants",
    "Accommodation",
    "Transportation",
    "Shopping",
    "Entertainment",
    "Travel",
    "Utilities",
    "Rent",
    "Healthcare",
    "Education",
    "Other",
]

SPLIT_METHODS = ["equal", "percentage", "exact", "shares", "custom"]


# ---------- Auth & Users ----------

class UserPreferencesOut(BaseModel):
    timezone: str = "UTC"
    language: str = "en"
    theme: str = "system"
    date_format: str = "medium"
    notify_invitations: bool = True
    notify_expenses: bool = True
    notify_settlements: bool = True
    monthly_budget_minor: Optional[int] = None


class UserPreferencesUpdate(BaseModel):
    timezone: Optional[str] = Field(default=None, max_length=64)
    language: Optional[str] = Field(default=None, max_length=10)
    theme: Optional[Literal["light", "dark", "system"]] = None
    date_format: Optional[Literal["short", "medium", "long", "iso"]] = None
    notify_invitations: Optional[bool] = None
    notify_expenses: Optional[bool] = None
    notify_settlements: Optional[bool] = None
    monthly_budget_minor: Optional[int] = Field(default=None, ge=0)


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    username: Optional[str] = None
    email: str
    avatar_url: Optional[str] = None
    upi_id: Optional[str] = None
    country: str
    preferred_currency: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    username: Optional[str] = None
    email: str
    country: str
    preferred_currency: str
    avatar_url: Optional[str] = None
    upi_id: Optional[str] = None
    auth_provider: str = "email"
    email_verified: bool = False
    is_placeholder: bool = False
    is_active: bool
    created_at: datetime
    preferences: UserPreferencesOut


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    username: Optional[str] = Field(default=None, max_length=32)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)
    country: str = Field(default="IN", min_length=2, max_length=2)
    preferred_currency: str = Field(default="INR", min_length=3, max_length=3)
    timezone: str = Field(default="UTC", max_length=64)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        s = v.strip()
        if len(s) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return s

    @field_validator("country")
    @classmethod
    def upper_country(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("preferred_currency")
    @classmethod
    def upper_currency(cls, v: str) -> str:
        return v.strip().upper()


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class GoogleAuthRequest(BaseModel):
    credential: Optional[str] = Field(default=None, description="Google Identity Services ID token (JWT)")
    access_token: Optional[str] = Field(default=None, description="Google OAuth2 access token from initTokenClient")
    country: Optional[str] = Field(default=None, min_length=2, max_length=2)
    preferred_currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    timezone: Optional[str] = Field(default=None, max_length=64)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime
    user: UserOut


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    username: Optional[str] = Field(default=None, max_length=32)
    upi_id: Optional[str] = Field(default=None, max_length=120)
    country: Optional[str] = Field(default=None, min_length=2, max_length=2)
    preferred_currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    preferences: Optional[UserPreferencesUpdate] = None


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)


# ---------- Groups & Invitations ----------

class GroupCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    category: str = Field(default="Other")
    default_currency: str = Field(default="INR", min_length=3, max_length=3)
    member_emails: list[EmailStr] = Field(default_factory=list)
    member_identifiers: list[str] = Field(
        default_factory=list,
        description="Optional emails or @usernames to invite (all require explicit acceptance).",
    )


class GroupUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    category: Optional[str] = None
    default_currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    is_archived: Optional[bool] = None


class AddMemberRequest(BaseModel):
    identifier: Optional[str] = Field(default=None, max_length=255, description="User email or @username")
    email: Optional[EmailStr] = None
    username: Optional[str] = Field(default=None, max_length=32)
    full_name: Optional[str] = Field(default=None, max_length=120, description="Optional display name for unregistered/guest member")
    role: Literal["admin", "member"] = "member"


class UpdateMemberRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    email: Optional[EmailStr] = None


class ReassignMemberRequest(BaseModel):
    target_user_id: int
    remove_after: bool = True


class CreateInvitationRequest(BaseModel):
    invited_email: Optional[EmailStr] = None
    expires_in_hours: int = Field(default=168, ge=1, le=720)
    max_uses: int = Field(default=10, ge=1, le=100)


# ---------- Expenses & Splitting ----------

class AllocationInputSchema(BaseModel):
    user_id: int
    value: Optional[str | int | float] = None
    label: Optional[str] = Field(default=None, max_length=120)

    @field_validator("value", mode="before")
    @classmethod
    def stringify_value(cls, v: Any) -> Any:
        # Preserve exact string representation when sent as JSON string; avoid float drift
        if v is None:
            return None
        if isinstance(v, float):
            return format(v, ".10g")
        return v


class ExpenseCreateRequest(BaseModel):
    group_id: int
    title: str = Field(min_length=1, max_length=160)
    description: Optional[str] = Field(default=None, max_length=1000)
    notes: Optional[str] = Field(default=None, max_length=1000)
    category: str = Field(default="Other")
    amount: str | int | float = Field(description="Major-unit amount string preferred (e.g. '125.50')")
    currency: str = Field(min_length=3, max_length=3)
    paid_by_id: int
    split_method: Literal["equal", "percentage", "exact", "shares", "custom"] = "equal"
    allocations: list[AllocationInputSchema] = Field(min_length=1)
    expense_date: Optional[datetime] = None
    recurrence_frequency: Optional[Literal["weekly", "monthly"]] = None
    convert_to_group_currency: bool = True

    @field_validator("amount", mode="before")
    @classmethod
    def clean_amount(cls, v: Any) -> Any:
        if isinstance(v, float):
            return format(v, ".10g")
        return v


class ExpenseUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    description: Optional[str] = Field(default=None, max_length=1000)
    notes: Optional[str] = Field(default=None, max_length=1000)
    category: Optional[str] = None
    amount: Optional[str | int | float] = None
    currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    paid_by_id: Optional[int] = None
    split_method: Optional[Literal["equal", "percentage", "exact", "shares", "custom"]] = None
    allocations: Optional[list[AllocationInputSchema]] = None
    expense_date: Optional[datetime] = None
    recurrence_frequency: Optional[Literal["weekly", "monthly"]] = None
    convert_to_group_currency: bool = True

    @field_validator("amount", mode="before")
    @classmethod
    def clean_amount(cls, v: Any) -> Any:
        if isinstance(v, float):
            return format(v, ".10g")
        return v


class SplitPreviewRequest(BaseModel):
    amount: str | int | float
    currency: str = Field(min_length=3, max_length=3)
    split_method: Literal["equal", "percentage", "exact", "shares", "custom"]
    allocations: list[AllocationInputSchema] = Field(min_length=1)

    @field_validator("amount", mode="before")
    @classmethod
    def clean_amount(cls, v: Any) -> Any:
        if isinstance(v, float):
            return format(v, ".10g")
        return v


# ---------- Settlements ----------

class SettlementCreateRequest(BaseModel):
    from_user_id: int
    to_user_id: int
    amount: str | int | float
    currency: str = Field(min_length=3, max_length=3)
    payment_method: Optional[str] = Field(default="Bank Transfer", max_length=64)
    reference_note: Optional[str] = Field(default=None, max_length=500)
    mark_completed: bool = False
    idempotency_key: Optional[str] = Field(default=None, max_length=128)

    @field_validator("amount", mode="before")
    @classmethod
    def clean_amount(cls, v: Any) -> Any:
        if isinstance(v, float):
            return format(v, ".10g")
        return v


class SettlementActionRequest(BaseModel):
    note: Optional[str] = Field(default=None, max_length=500)


# ---------- API Keys ----------

class ApiKeyCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    scopes: list[Literal["read", "write", "ai"]] = Field(default_factory=lambda: ["read", "write"])
    expires_in_days: Optional[int] = Field(default=None, ge=1, le=365)


# ---------- AI Assistant ----------

class ChatHistoryItem(BaseModel):
    role: Literal["user", "model", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class AiAssistantRequest(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    group_id: Optional[int] = None
    history: list[ChatHistoryItem] = Field(default_factory=list)


class ParseExpenseRequest(BaseModel):
    group_id: int
    text: str = Field(min_length=2, max_length=400)


class ParseSettlementRequest(BaseModel):
    group_id: int
    text: str = Field(min_length=2, max_length=400)
