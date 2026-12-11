"""CSV validation and bulk customer support ticket processing."""

from __future__ import annotations

import csv
import io
from typing import Callable, Optional

from pydantic import ValidationError

from backend.config import settings
from backend.database import create_ticket
from backend.gemini_service import AIClassificationError, classify_ticket
from backend.models import (
    CSVRowError,
    CSVUploadResponse,
    GeminiClassificationOutput,
    TicketCreateRequest,
    TicketRecord,
)

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def neutralize_csv_cell(value: Optional[str]) -> str:
    """Trim whitespace and neutralize leading spreadsheet formula characters."""
    text = (value or "").strip()
    if text and text[0] in FORMULA_PREFIXES:
        text = text.lstrip("=+-@\t\r").strip()
    return text


def parse_and_validate_csv_bytes(content: bytes) -> list[dict[str, str]]:
    """Decode CSV bytes, enforce size/row limits, and validate required 'message' column."""
    if not content:
        raise ValueError("Uploaded CSV file is empty.")
    if len(content) > settings.MAX_UPLOAD_BYTES:
        raise ValueError("CSV file exceeds the maximum allowed size of 2 MB.")

    try:
        decoded = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValueError("CSV file must be UTF-8 encoded.") from exc

    reader = csv.DictReader(io.StringIO(decoded))
    if not reader.fieldnames:
        raise ValueError("CSV file is missing a header row.")

    normalized_headers = {h.strip().lower(): h for h in reader.fieldnames if h and h.strip()}
    if "message" not in normalized_headers:
        raise ValueError("CSV must contain a required 'message' column.")

    rows: list[dict[str, str]] = []
    for raw_row in reader:
        if len(rows) >= settings.MAX_CSV_ROWS:
            raise ValueError(f"CSV exceeds the maximum limit of {settings.MAX_CSV_ROWS} tickets per upload.")
        normalized = {
            (k.strip().lower() if k else ""): (v if v is not None else "")
            for k, v in raw_row.items()
        }
        rows.append(normalized)

    if not rows:
        raise ValueError("CSV header found, but no ticket rows were present.")

    return rows


def process_csv_upload(
    content: bytes,
    classifier: Callable[[str, str, str], GeminiClassificationOutput] = classify_ticket,
    max_rows: Optional[int] = None,
) -> CSVUploadResponse:
    """Validate and triage every row in an uploaded CSV file."""
    rows = parse_and_validate_csv_bytes(content)
    if max_rows is not None:
        rows = rows[:max_rows]
    created_tickets: list[TicketRecord] = []
    errors: list[CSVRowError] = []

    for index, row in enumerate(rows, start=2):  # Row 1 is the CSV header
        raw_message = neutralize_csv_cell(row.get("message", ""))
        raw_customer = neutralize_csv_cell(row.get("customer") or row.get("customer_name") or "Anonymous Customer")
        raw_email = neutralize_csv_cell(row.get("email") or row.get("customer_email") or "")
        raw_subject = neutralize_csv_cell(row.get("subject") or "")
        if not raw_subject and raw_message:
            raw_subject = raw_message[:72].rstrip() + ("..." if len(raw_message) > 72 else "")

        try:
            ticket_req = TicketCreateRequest(
                customer_name=raw_customer,
                customer_email=raw_email,
                subject=raw_subject,
                message=raw_message,
            )
            classification = classifier(
                ticket_req.customer_name,
                ticket_req.subject,
                ticket_req.message,
            )
            saved = create_ticket(ticket_req, classification)
            created_tickets.append(saved)
        except ValidationError as exc:
            first_msg = exc.errors()[0].get("msg", "Invalid row data") if exc.errors() else "Invalid row data"
            errors.append(CSVRowError(row_number=index, reason=f"Validation error: {first_msg}"))
        except AIClassificationError as exc:
            errors.append(CSVRowError(row_number=index, reason=str(exc)))
        except Exception:
            errors.append(CSVRowError(row_number=index, reason="Unexpected error while processing row."))

    return CSVUploadResponse(
        total_rows=len(rows),
        processed_count=len(created_tickets),
        failed_count=len(errors),
        errors=errors,
        tickets=created_tickets,
    )
