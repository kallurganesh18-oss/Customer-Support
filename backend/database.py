"""SQLite persistence layer using strictly parameterized queries."""

from __future__ import annotations

import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Generator, Optional

from backend.config import settings
from backend.models import (
    CountBucket,
    DashboardStatsResponse,
    GeminiClassificationOutput,
    SupportTeam,
    TicketCategory,
    TicketCreateRequest,
    TicketPriority,
    TicketRecord,
    TicketSentiment,
    TicketStatus,
)


def init_database(db_path: Optional[Path] = None) -> None:
    """Create the SQLite database file and execute schema.sql if needed."""
    target_path = db_path or settings.SQLITE_DB_PATH
    target_path.parent.mkdir(parents=True, exist_ok=True)
    schema_sql = settings.SCHEMA_PATH.read_text(encoding="utf-8")
    with sqlite3.connect(target_path) as conn:
        conn.executescript(schema_sql)
        conn.commit()


@contextmanager
def get_connection(db_path: Optional[Path] = None) -> Generator[sqlite3.Connection, None, None]:
    """Yield a SQLite connection configured with dict-like Row access."""
    target_path = db_path or settings.SQLITE_DB_PATH
    conn = sqlite3.connect(target_path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _row_to_ticket(row: sqlite3.Row) -> TicketRecord:
    return TicketRecord(
        id=row["id"],
        ticket_code=row["ticket_code"],
        customer_name=row["customer_name"],
        customer_email=row["customer_email"] or "",
        subject=row["subject"],
        message=row["message"],
        category=TicketCategory(row["category"]),
        priority=TicketPriority(row["priority"]),
        sentiment=TicketSentiment(row["sentiment"]),
        assigned_team=SupportTeam(row["assigned_team"]),
        summary=row["summary"],
        suggested_reply=row["suggested_reply"],
        status=TicketStatus(row["status"]),
        created_at=row["created_at"],
    )


def create_ticket(
    request: TicketCreateRequest,
    classification: GeminiClassificationOutput,
    db_path: Optional[Path] = None,
) -> TicketRecord:
    """Insert a newly triaged ticket into SQLite and return the saved record."""
    created_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    temp_code = f"TKT-PENDING-{uuid.uuid4().hex[:12]}"

    with get_connection(db_path) as conn:
        cursor = conn.execute(
            """
            INSERT INTO tickets (
                ticket_code,
                customer_name,
                customer_email,
                subject,
                message,
                category,
                priority,
                sentiment,
                assigned_team,
                summary,
                suggested_reply,
                status,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                temp_code,
                request.customer_name,
                request.customer_email or "",
                request.subject,
                request.message,
                classification.category.value,
                classification.priority.value,
                classification.sentiment.value,
                classification.assigned_team.value,
                classification.summary,
                classification.suggested_reply,
                TicketStatus.OPEN.value,
                created_at,
            ),
        )
        new_id = cursor.lastrowid
        ticket_code = f"TKT-{1000 + int(new_id)}"
        conn.execute(
            "UPDATE tickets SET ticket_code = ? WHERE id = ?",
            (ticket_code, new_id),
        )
        row = conn.execute("SELECT * FROM tickets WHERE id = ?", (new_id,)).fetchone()
        return _row_to_ticket(row)


def get_ticket_by_id(ticket_id: int, db_path: Optional[Path] = None) -> Optional[TicketRecord]:
    """Fetch a single ticket by integer primary key."""
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
        return _row_to_ticket(row) if row else None


def list_tickets(
    search: Optional[str] = None,
    category: Optional[str] = None,
    priority: Optional[str] = None,
    team: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 200,
    db_path: Optional[Path] = None,
) -> list[TicketRecord]:
    """Query tickets with optional full-text search and category/priority/team/status filters."""
    clauses: list[str] = []
    params: list[object] = []

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        clauses.append(
            "(ticket_code LIKE ? OR customer_name LIKE ? OR subject LIKE ? OR message LIKE ? OR summary LIKE ?)"
        )
        params.extend([pattern, pattern, pattern, pattern, pattern])

    if category and category != "All":
        clauses.append("category = ?")
        params.append(category)

    if priority and priority != "All":
        clauses.append("priority = ?")
        params.append(priority)

    if team and team != "All":
        clauses.append("assigned_team = ?")
        params.append(team)

    if status and status != "All":
        clauses.append("status = ?")
        params.append(status)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    safe_limit = max(1, min(limit, 500))
    params.append(safe_limit)

    query = f"SELECT * FROM tickets {where_sql} ORDER BY id DESC LIMIT ?"
    with get_connection(db_path) as conn:
        rows = conn.execute(query, params).fetchall()
        return [_row_to_ticket(r) for r in rows]


def update_ticket_status(
    ticket_id: int,
    status: TicketStatus,
    db_path: Optional[Path] = None,
) -> Optional[TicketRecord]:
    """Update a ticket's workflow status."""
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            "UPDATE tickets SET status = ? WHERE id = ?",
            (status.value, ticket_id),
        )
        if cursor.rowcount == 0:
            return None
        row = conn.execute("SELECT * FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
        return _row_to_ticket(row) if row else None


def delete_ticket(ticket_id: int, db_path: Optional[Path] = None) -> bool:
    """Delete a ticket by primary key."""
    with get_connection(db_path) as conn:
        cursor = conn.execute("DELETE FROM tickets WHERE id = ?", (ticket_id,))
        return cursor.rowcount > 0


def get_dashboard_stats(db_path: Optional[Path] = None) -> DashboardStatsResponse:
    """Aggregate real-time dashboard analytics directly from SQLite records."""
    with get_connection(db_path) as conn:
        summary_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_tickets,
                SUM(CASE WHEN priority IN ('P1 - Critical', 'P2 - High') THEN 1 ELSE 0 END) AS high_priority,
                SUM(CASE WHEN priority = 'P1 - Critical' THEN 1 ELSE 0 END) AS critical_tickets,
                SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) AS open_tickets,
                SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_tickets
            FROM tickets
            """
        ).fetchone()

        allowed_columns = {"category", "priority", "sentiment", "assigned_team"}

        def _fetch_counts(column: str, ordered_labels: list[str]) -> list[CountBucket]:
            if column not in allowed_columns:
                raise ValueError(f"Unsupported aggregation column: {column}")
            rows = conn.execute(
                f"SELECT {column} AS label, COUNT(*) AS cnt FROM tickets GROUP BY {column}"
            ).fetchall()
            counts = {row["label"]: int(row["cnt"]) for row in rows}
            return [CountBucket(label=label, count=counts.get(label, 0)) for label in ordered_labels]

        by_category = _fetch_counts("category", [c.value for c in TicketCategory])
        by_priority = _fetch_counts("priority", [p.value for p in TicketPriority])
        by_sentiment = _fetch_counts("sentiment", [s.value for s in TicketSentiment])
        by_team = _fetch_counts("assigned_team", [t.value for t in SupportTeam])

        recent_rows = conn.execute(
            "SELECT * FROM tickets ORDER BY id DESC LIMIT 8"
        ).fetchall()

    return DashboardStatsResponse(
        total_tickets=int(summary_row["total_tickets"] or 0),
        high_priority_tickets=int(summary_row["high_priority"] or 0),
        critical_tickets=int(summary_row["critical_tickets"] or 0),
        open_tickets=int(summary_row["open_tickets"] or 0),
        resolved_tickets=int(summary_row["resolved_tickets"] or 0),
        by_category=by_category,
        by_priority=by_priority,
        by_sentiment=by_sentiment,
        by_team=by_team,
        recent_tickets=[_row_to_ticket(r) for r in recent_rows],
    )
