"""Integration tests for FastAPI endpoints and SQLite persistence."""

from __future__ import annotations

from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from backend import database
from backend.config import settings
from backend.main import app
from backend.models import (
    GeminiClassificationOutput,
    SupportTeam,
    TicketCategory,
    TicketPriority,
    TicketSentiment,
)


@pytest.fixture()
def test_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    temp_db = tmp_path / "test_tickets.db"
    monkeypatch.setattr(settings, "SQLITE_DB_PATH", temp_db)
    database.init_database(temp_db)

    def fake_classify(customer_name: str, subject: str, message: str) -> GeminiClassificationOutput:
        if "double" in message.lower() or "billed" in message.lower():
            return GeminiClassificationOutput(
                category=TicketCategory.BILLING,
                priority=TicketPriority.P2,
                sentiment=TicketSentiment.FRUSTRATED,
                assigned_team=SupportTeam.BILLING,
                summary="Customer reports being billed twice for a single transaction.",
                suggested_reply=(
                    f"Hello {customer_name}, thank you for contacting support. Our Billing Team will "
                    "investigate the duplicate charge and follow up with you promptly."
                ),
            )
        return GeminiClassificationOutput(
            category=TicketCategory.TECHNICAL_SUPPORT,
            priority=TicketPriority.P1,
            sentiment=TicketSentiment.ANGRY,
            assigned_team=SupportTeam.TECHNICAL,
            summary="Customer reports a critical payment API outage affecting checkout.",
            suggested_reply=(
                f"Hello {customer_name}, we are escalating this incident to our Technical Team "
                "immediately to investigate the service disruption."
            ),
        )

    monkeypatch.setattr("backend.main.classify_ticket", fake_classify)
    monkeypatch.setattr("backend.csv_processor.classify_ticket", fake_classify)

    with TestClient(app) as client:
        yield client


def test_create_list_filter_update_ticket_and_dashboard_stats(test_client: TestClient) -> None:
    create_resp = test_client.post(
        "/api/tickets",
        json={
            "customer_name": "Aarav Mehta",
            "customer_email": "aarav@example.com",
            "subject": "Double charge on wallet transfer",
            "message": "I was billed twice for my electricity transfer this morning.",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["ticket_code"].startswith("TKT-")
    assert created["category"] == "Billing"
    assert created["assigned_team"] == "Billing Team"

    stats_resp = test_client.get("/api/dashboard/stats")
    assert stats_resp.status_code == 200
    stats = stats_resp.json()
    assert stats["total_tickets"] == 1
    assert stats["high_priority_tickets"] == 1

    filtered = test_client.get("/api/tickets", params={"category": "Billing", "search": "Aarav"})
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1

    patch_resp = test_client.patch(f"/api/tickets/{created['id']}", json={"status": "Resolved"})
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "Resolved"


def test_csv_upload_endpoint_processes_valid_and_reports_invalid_rows(test_client: TestClient) -> None:
    csv_body = (
        "customer,email,subject,message\n"
        "Chloe Kim,chloe@example.com,API Outage,Checkout API is returning 502 errors for all buyers.\n"
        "Bad Row,not-an-email,Short,Too short\n"
    ).encode("utf-8")

    resp = test_client.post(
        "/api/tickets/upload-csv",
        files={"file": ("complaints.csv", csv_body, "text/csv")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_rows"] == 2
    assert data["processed_count"] == 1
    assert data["failed_count"] == 1
    assert len(data["errors"]) == 1


def test_csv_upload_rejects_non_csv_extension(test_client: TestClient) -> None:
    resp = test_client.post(
        "/api/tickets/upload-csv",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert resp.status_code == 400
