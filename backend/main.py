"""FastAPI backend server for the Customer Support Ticket Triage System."""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.config import BASE_DIR, logger, settings
from backend.csv_processor import process_csv_upload
from backend.database import (
    create_ticket,
    delete_ticket,
    get_dashboard_stats,
    get_ticket_by_id,
    init_database,
    list_tickets,
    update_ticket_status,
)
from backend.gemini_service import AIClassificationError, classify_ticket
from backend.models import (
    CSVUploadResponse,
    DashboardStatsResponse,
    EvaluationCase,
    EvaluationItemResult,
    EvaluationReportResponse,
    TicketCreateRequest,
    TicketRecord,
    TicketStatusUpdate,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_database()
    logger.info("SQLite database initialized.")
    yield


app = FastAPI(
    title="Customer Support Ticket Triage System API",
    version="1.0.0",
    description="AI-powered customer support ticket classification and analytics service powered by Gemini AI, Pydantic v2, and SQLite.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.get("/api/health")
def health_check() -> dict[str, object]:
    return {
        "status": "ok",
        "backend": "python-fastapi",
        "gemini_configured": bool(settings.GEMINI_API_KEY),
        "model": settings.GEMINI_MODEL,
    }


@app.get("/api/dashboard/stats", response_model=DashboardStatsResponse)
def dashboard_stats() -> DashboardStatsResponse:
    return get_dashboard_stats()


@app.get("/api/tickets", response_model=list[TicketRecord])
def get_tickets(
    search: Optional[str] = Query(default=None, max_length=200),
    category: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    team: Optional[str] = Query(default=None),
    ticket_status: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=200, ge=1, le=500),
) -> list[TicketRecord]:
    return list_tickets(
        search=search,
        category=category,
        priority=priority,
        team=team,
        status=ticket_status,
        limit=limit,
    )


@app.post("/api/tickets", response_model=TicketRecord, status_code=status.HTTP_201_CREATED)
def submit_ticket(payload: TicketCreateRequest) -> TicketRecord:
    try:
        classification = classify_ticket(
            customer_name=payload.customer_name,
            subject=payload.subject,
            message=payload.message,
        )
    except AIClassificationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return create_ticket(payload, classification)


@app.get("/api/tickets/sample-csv")
def download_sample_csv() -> FileResponse:
    if not settings.SAMPLE_CSV_PATH.exists():
        raise HTTPException(status_code=404, detail="Sample CSV file not found.")
    return FileResponse(
        path=settings.SAMPLE_CSV_PATH,
        media_type="text/csv",
        filename="sample_tickets_40.csv",
    )


@app.post("/api/tickets/load-sample", response_model=CSVUploadResponse)
def load_sample_tickets(count: int = Query(default=10, ge=1, le=40)) -> CSVUploadResponse:
    """Load N realistic tickets from sample_tickets_40.csv and triage each with Gemini AI."""
    if not settings.SAMPLE_CSV_PATH.exists():
        raise HTTPException(status_code=404, detail="Sample CSV dataset not found.")

    try:
        return process_csv_upload(settings.SAMPLE_CSV_PATH.read_bytes(), max_rows=count)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/tickets/upload-csv", response_model=CSVUploadResponse)
async def upload_csv(file: UploadFile = File(...)) -> CSVUploadResponse:
    filename = (file.filename or "").lower()
    if not filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")

    content = await file.read()
    if len(content) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded CSV exceeds the 2 MB size limit.")

    try:
        return process_csv_upload(content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/tickets/{ticket_id}", response_model=TicketRecord)
def get_ticket(ticket_id: int) -> TicketRecord:
    ticket = get_ticket_by_id(ticket_id)
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found.")
    return ticket


@app.patch("/api/tickets/{ticket_id}", response_model=TicketRecord)
def patch_ticket_status(ticket_id: int, payload: TicketStatusUpdate) -> TicketRecord:
    updated = update_ticket_status(ticket_id, payload.status)
    if not updated:
        raise HTTPException(status_code=404, detail="Ticket not found.")
    return updated


@app.delete("/api/tickets/{ticket_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_ticket(ticket_id: int) -> None:
    deleted = delete_ticket(ticket_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Ticket not found.")


@app.get("/api/evaluation/dataset", response_model=list[EvaluationCase])
def get_evaluation_dataset() -> list[EvaluationCase]:
    if not settings.TEST_DATASET_PATH.exists():
        raise HTTPException(status_code=404, detail="Evaluation dataset not found.")
    raw = json.loads(settings.TEST_DATASET_PATH.read_text(encoding="utf-8"))
    return [EvaluationCase(**item) for item in raw]


@app.post("/api/evaluation/run", response_model=EvaluationReportResponse)
def run_evaluation(limit: int = Query(default=20, ge=1, le=20)) -> EvaluationReportResponse:
    """Run live Gemini classification against the 20 manually labelled test tickets."""
    dataset = get_evaluation_dataset()[:limit]
    results: list[EvaluationItemResult] = []
    cat_hits = prio_hits = sent_hits = team_hits = 0
    evaluated = 0
    failed = 0

    for item in dataset:
        try:
            prediction = classify_ticket(
                customer_name=item.customer,
                subject=item.subject,
                message=item.message,
            )
            c_ok = prediction.category == item.expected_category
            p_ok = prediction.priority == item.expected_priority
            s_ok = prediction.sentiment == item.expected_sentiment
            t_ok = prediction.assigned_team == item.expected_team

            cat_hits += int(c_ok)
            prio_hits += int(p_ok)
            sent_hits += int(s_ok)
            team_hits += int(t_ok)
            evaluated += 1

            results.append(
                EvaluationItemResult(
                    id=item.id,
                    customer=item.customer,
                    subject=item.subject,
                    message=item.message,
                    expected_category=item.expected_category.value,
                    predicted_category=prediction.category.value,
                    category_match=c_ok,
                    expected_priority=item.expected_priority.value,
                    predicted_priority=prediction.priority.value,
                    priority_match=p_ok,
                    expected_sentiment=item.expected_sentiment.value,
                    predicted_sentiment=prediction.sentiment.value,
                    sentiment_match=s_ok,
                    expected_team=item.expected_team.value,
                    predicted_team=prediction.assigned_team.value,
                    team_match=t_ok,
                )
            )
        except AIClassificationError as exc:
            failed += 1
            results.append(
                EvaluationItemResult(
                    id=item.id,
                    customer=item.customer,
                    subject=item.subject,
                    message=item.message,
                    expected_category=item.expected_category.value,
                    category_match=False,
                    expected_priority=item.expected_priority.value,
                    priority_match=False,
                    expected_sentiment=item.expected_sentiment.value,
                    sentiment_match=False,
                    expected_team=item.expected_team.value,
                    team_match=False,
                    error=str(exc),
                )
            )

    denom = max(evaluated, 1)
    cat_acc = round((cat_hits / denom) * 100, 1) if evaluated else 0.0
    prio_acc = round((prio_hits / denom) * 100, 1) if evaluated else 0.0
    sent_acc = round((sent_hits / denom) * 100, 1) if evaluated else 0.0
    team_acc = round((team_hits / denom) * 100, 1) if evaluated else 0.0
    overall_acc = round(((cat_hits + prio_hits + sent_hits + team_hits) / (4 * denom)) * 100, 1) if evaluated else 0.0

    return EvaluationReportResponse(
        evaluated_count=evaluated,
        failed_count=failed,
        overall_accuracy=overall_acc,
        category_accuracy=cat_acc,
        priority_accuracy=prio_acc,
        sentiment_accuracy=sent_acc,
        team_accuracy=team_acc,
        evaluated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        results=results,
    )


@app.api_route("/api/{full_path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
def api_not_found(full_path: str) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": f"API endpoint '/api/{full_path}' not found."})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, _exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred while processing the request."},
    )


# Optionally serve compiled frontend bundle (dist/) when deploying as a single service
DIST_DIR = Path(BASE_DIR / "dist")
if DIST_DIR.exists():
    app.mount("/", StaticFiles(directory=str(DIST_DIR), html=True), name="frontend")
