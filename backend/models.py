"""Pydantic v2 schemas for strict API request/response and Gemini output validation."""

from __future__ import annotations

import re
from enum import Enum
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class TicketCategory(str, Enum):
    BILLING = "Billing"
    TECHNICAL_SUPPORT = "Technical Support"
    ACCOUNT_ACCESS = "Account Access"
    ORDERS_SHIPPING = "Orders & Shipping"
    REFUNDS = "Refunds"
    OTHER = "Other"


class TicketPriority(str, Enum):
    P1 = "P1 - Critical"
    P2 = "P2 - High"
    P3 = "P3 - Medium"
    P4 = "P4 - Low"


class TicketSentiment(str, Enum):
    ANGRY = "Angry"
    FRUSTRATED = "Frustrated"
    NEUTRAL = "Neutral"
    POSITIVE = "Positive"
    CONFUSED = "Confused"


class SupportTeam(str, Enum):
    BILLING = "Billing Team"
    TECHNICAL = "Technical Team"
    ACCOUNT_SUPPORT = "Account Support Team"
    ORDER_SUPPORT = "Order Support Team"
    REFUND = "Refund Team"
    GENERAL_SUPPORT = "General Support Team"


class TicketStatus(str, Enum):
    OPEN = "Open"
    IN_PROGRESS = "In Progress"
    RESOLVED = "Resolved"


CATEGORY_TEAM_MAP: dict[TicketCategory, SupportTeam] = {
    TicketCategory.BILLING: SupportTeam.BILLING,
    TicketCategory.TECHNICAL_SUPPORT: SupportTeam.TECHNICAL,
    TicketCategory.ACCOUNT_ACCESS: SupportTeam.ACCOUNT_SUPPORT,
    TicketCategory.ORDERS_SHIPPING: SupportTeam.ORDER_SUPPORT,
    TicketCategory.REFUNDS: SupportTeam.REFUND,
    TicketCategory.OTHER: SupportTeam.GENERAL_SUPPORT,
}

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _strip_control_chars(value: str) -> str:
    """Remove ASCII control characters (except newlines and tabs) from user input."""
    return "".join(ch for ch in value if ch in ("\n", "\t") or ord(ch) >= 32).strip()


class GeminiClassificationOutput(BaseModel):
    """Strict Pydantic contract for validating Gemini AI JSON triage responses."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    category: TicketCategory = Field(
        ...,
        description="Primary ticket category from the permitted six categories.",
    )
    priority: TicketPriority = Field(
        ...,
        description="Urgency level from P1 - Critical to P4 - Low.",
    )
    sentiment: TicketSentiment = Field(
        ...,
        description="Detected emotional tone of the customer.",
    )
    assigned_team: SupportTeam = Field(
        ...,
        description="Support team aligned with the ticket category.",
    )
    summary: str = Field(
        ...,
        min_length=10,
        max_length=500,
        description="Concise 1-2 sentence explanation of the customer's issue.",
    )
    suggested_reply: str = Field(
        ...,
        min_length=25,
        max_length=2000,
        description="Polite, professional draft response for human agent review.",
    )

    @field_validator("summary", "suggested_reply")
    @classmethod
    def validate_non_placeholder_text(cls, value: str) -> str:
        cleaned = _strip_control_chars(value)
        if len(cleaned) < 10:
            raise ValueError("AI response text is too short to be valid.")
        return cleaned

    @model_validator(mode="after")
    def verify_team_matches_category(self) -> "GeminiClassificationOutput":
        """Verify AI's assigned_team strictly matches the deterministic category mapping."""
        expected_team = CATEGORY_TEAM_MAP[self.category]
        if self.assigned_team != expected_team:
            self.assigned_team = expected_team
        return self


class TicketCreateRequest(BaseModel):
    """Validated request body for creating and analyzing a single support ticket."""

    model_config = ConfigDict(str_strip_whitespace=True)

    customer_name: str = Field(..., min_length=2, max_length=120)
    customer_email: Optional[str] = Field(default="", max_length=180)
    subject: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=10, max_length=5000)

    @field_validator("customer_name", "subject", "message")
    @classmethod
    def sanitize_text(cls, value: str) -> str:
        cleaned = _strip_control_chars(value)
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("customer_email")
    @classmethod
    def validate_optional_email(cls, value: Optional[str]) -> str:
        if not value:
            return ""
        cleaned = _strip_control_chars(value)
        if not cleaned:
            return ""
        if not EMAIL_PATTERN.match(cleaned):
            raise ValueError("Please provide a valid email address.")
        return cleaned


class TicketStatusUpdate(BaseModel):
    """Validated payload for updating a ticket's workflow status."""

    status: TicketStatus


class TicketRecord(BaseModel):
    """Complete ticket record stored in SQLite and returned by the API."""

    id: int
    ticket_code: str
    customer_name: str
    customer_email: str
    subject: str
    message: str
    category: TicketCategory
    priority: TicketPriority
    sentiment: TicketSentiment
    assigned_team: SupportTeam
    summary: str
    suggested_reply: str
    status: TicketStatus
    created_at: str


class CountBucket(BaseModel):
    label: str
    count: int


class DashboardStatsResponse(BaseModel):
    total_tickets: int
    high_priority_tickets: int
    critical_tickets: int
    open_tickets: int
    resolved_tickets: int
    by_category: list[CountBucket]
    by_priority: list[CountBucket]
    by_sentiment: list[CountBucket]
    by_team: list[CountBucket]
    recent_tickets: list[TicketRecord]


class CSVRowError(BaseModel):
    row_number: int
    reason: str


class CSVUploadResponse(BaseModel):
    total_rows: int
    processed_count: int
    failed_count: int
    errors: list[CSVRowError]
    tickets: list[TicketRecord]


class EvaluationCase(BaseModel):
    id: int
    customer: str
    subject: str
    message: str
    expected_category: TicketCategory
    expected_priority: TicketPriority
    expected_sentiment: TicketSentiment
    expected_team: SupportTeam


class EvaluationItemResult(BaseModel):
    id: int
    customer: str
    subject: str
    message: str
    expected_category: str
    predicted_category: Optional[str] = None
    category_match: bool
    expected_priority: str
    predicted_priority: Optional[str] = None
    priority_match: bool
    expected_sentiment: str
    predicted_sentiment: Optional[str] = None
    sentiment_match: bool
    expected_team: str
    predicted_team: Optional[str] = None
    team_match: bool
    error: Optional[str] = None


class EvaluationReportResponse(BaseModel):
    evaluated_count: int
    failed_count: int
    overall_accuracy: float
    category_accuracy: float
    priority_accuracy: float
    sentiment_accuracy: float
    team_accuracy: float
    evaluated_at: str
    results: list[EvaluationItemResult]
