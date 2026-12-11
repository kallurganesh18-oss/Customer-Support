"""Unit tests for Pydantic models, team routing verification, CSV validation, and Gemini retry logic."""

from __future__ import annotations

from types import SimpleNamespace
import pytest
from pydantic import ValidationError

from backend.csv_processor import neutralize_csv_cell, parse_and_validate_csv_bytes
from backend.gemini_service import AIClassificationError, classify_ticket
from backend.models import (
    CATEGORY_TEAM_MAP,
    GeminiClassificationOutput,
    SupportTeam,
    TicketCategory,
    TicketCreateRequest,
    TicketPriority,
    TicketSentiment,
)


def test_valid_gemini_classification_output() -> None:
    payload = {
        "category": "Billing",
        "priority": "P2 - High",
        "sentiment": "Frustrated",
        "assigned_team": "Billing Team",
        "summary": "Customer was charged twice for a monthly debit card transfer.",
        "suggested_reply": (
            "Hello Aarav, thank you for flagging the duplicate charge. Our Billing Team is reviewing "
            "both transactions and will follow up once we verify the settlement details."
        ),
    }
    parsed = GeminiClassificationOutput(**payload)
    assert parsed.category == TicketCategory.BILLING
    assert parsed.priority == TicketPriority.P2
    assert parsed.sentiment == TicketSentiment.FRUSTRATED
    assert parsed.assigned_team == SupportTeam.BILLING


def test_team_mapping_is_enforced_against_category() -> None:
    """If Gemini suggests a mismatched team, Pydantic enforces the deterministic category->team map."""
    parsed = GeminiClassificationOutput(
        category="Refunds",
        priority="P2 - High",
        sentiment="Angry",
        assigned_team="General Support Team",  # mismatched on purpose
        summary="Customer has waited 14 days for a confirmed return refund.",
        suggested_reply=(
            "Hello Devon, we apologize for the delay with your return refund. Our Refund Team will "
            "review your warehouse receipt and share an update shortly."
        ),
    )
    assert parsed.assigned_team == CATEGORY_TEAM_MAP[TicketCategory.REFUNDS]
    assert parsed.assigned_team == SupportTeam.REFUND


def test_invalid_category_rejected() -> None:
    with pytest.raises(ValidationError):
        GeminiClassificationOutput(
            category="Legal Inquiries",
            priority="P3 - Medium",
            sentiment="Neutral",
            assigned_team="General Support Team",
            summary="Customer asked an unrecognized category question.",
            suggested_reply="Thank you for reaching out. Our team will review your request promptly.",
        )


def test_invalid_priority_rejected() -> None:
    with pytest.raises(ValidationError):
        GeminiClassificationOutput(
            category="Billing",
            priority="Urgent",
            sentiment="Angry",
            assigned_team="Billing Team",
            summary="Customer disputed a duplicate charge on their invoice.",
            suggested_reply="Thank you for contacting us. Our Billing Team will review your invoice.",
        )


def test_short_summary_or_reply_rejected() -> None:
    with pytest.raises(ValidationError):
        GeminiClassificationOutput(
            category="Other",
            priority="P4 - Low",
            sentiment="Positive",
            assigned_team="General Support Team",
            summary="Short",
            suggested_reply="Thanks!",
        )


def test_ticket_request_email_validation() -> None:
    valid = TicketCreateRequest(
        customer_name="Maya Lin",
        customer_email="maya@example.com",
        subject="Login alert",
        message="I received an unexpected login alert from an unrecognized device.",
    )
    assert valid.customer_email == "maya@example.com"

    with pytest.raises(ValidationError):
        TicketCreateRequest(
            customer_name="Maya Lin",
            customer_email="not-an-email",
            subject="Login alert",
            message="I received an unexpected login alert from an unrecognized device.",
        )


def test_csv_validation_and_formula_neutralization() -> None:
    assert neutralize_csv_cell("=CMD|' /C calc'!A0") == "CMD|' /C calc'!A0"
    assert neutralize_csv_cell("+SUM(A1:A5)") == "SUM(A1:A5)"

    missing_message_csv = b"customer,subject\nAlex,Broken checkout\n"
    with pytest.raises(ValueError, match="message"):
        parse_and_validate_csv_bytes(missing_message_csv)

    valid_csv = b'customer,email,subject,message\n"Alex","alex@example.com","App crash","Checkout crashes on iOS."\n'
    rows = parse_and_validate_csv_bytes(valid_csv)
    assert len(rows) == 1
    assert rows[0]["message"] == "Checkout crashes on iOS."


def test_gemini_retries_malformed_json_then_succeeds() -> None:
    responses = [
        SimpleNamespace(text="{malformed json"),
        SimpleNamespace(
            text=(
                '{"category":"Technical Support","priority":"P1 - Critical","sentiment":"Angry",'
                '"assigned_team":"Technical Team",'
                '"summary":"Checkout API returns HTTP 502 for all customers.",'
                '"suggested_reply":"Hello Chloe, we have escalated this outage to our Technical Team for immediate investigation."}'
            )
        ),
    ]
    calls = {"count": 0}

    class FakeModels:
        def generate_content(self, **_kwargs):
            idx = calls["count"]
            calls["count"] += 1
            return responses[idx]

    fake_client = SimpleNamespace(models=FakeModels())
    result = classify_ticket("Chloe Kim", "502 outage", "Payment gateway returning 502 error.", client=fake_client)
    assert calls["count"] == 2
    assert result.priority == TicketPriority.P1
    assert result.assigned_team == SupportTeam.TECHNICAL


def test_gemini_raises_after_all_retries_exhausted() -> None:
    class FailingModels:
        def generate_content(self, **_kwargs):
            return SimpleNamespace(text='{"category":"Invalid"}')

    fake_client = SimpleNamespace(models=FailingModels())
    with pytest.raises(AIClassificationError):
        classify_ticket("Test User", "Subject", "Complaint body with sufficient length.", client=fake_client)
