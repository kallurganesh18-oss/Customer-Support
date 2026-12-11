# Testing & Accuracy Evaluation Guide

This document details all automated test suites, manual end-to-end verification procedures, and the 20-ticket AI classification accuracy benchmark.

---

## 1. Automated Test Suites

### A. Node / TypeScript Backend & API Tests (`tests/server.test.ts`)

Runs directly in Node.js (22+) using `tsx --test` against an isolated temporary SQLite database—no external test runner dependencies required:

```bash
npm test
```

**Coverage:**
1. **Input validation**: Verifies `validateTicketInput` accepts valid complaints, strips control characters, rejects malformed email addresses, and enforces minimum/maximum field lengths.
2. **AI JSON schema & deterministic team routing**: Verifies `validateClassificationPayload` rejects malformed JSON, invalid enums, and short summaries/replies, and deterministically aligns `assigned_team` to `CATEGORY_TEAM_MAP[category]`.
3. **CSV parsing & formula-injection defense**: Verifies `neutralizeCsvCell` strips leading `=`, `+`, `-`, `@` formula characters, and `parseCsvRecords` handles RFC 4180 quoted commas while rejecting CSVs missing the `message` column.
4. **Full REST API & SQLite lifecycle**: Exercises `/api/health`, unknown `/api/*` JSON 404, `POST /api/tickets`, `GET /api/dashboard/stats`, `GET /api/tickets` (search + category filtering), `PATCH /api/tickets/:id` (status transitions), `DELETE /api/tickets/:id`, `POST /api/tickets/upload-csv` (mixed valid/invalid rows + `.txt` rejection), `GET /api/evaluation/dataset`, and `POST /api/evaluation/run`.

### B. Python FastAPI & Pydantic Tests (`tests/test_models.py`, `tests/test_api.py`)

In a Python 3.11+ environment with `requirements.txt` installed:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest -v
```

**Coverage:**
- `tests/test_models.py`: Valid Pydantic schema parsing, deterministic team override validator, invalid category/priority rejection, short summary/reply rejection, email validation, CSV formula neutralization, Gemini retry-on-malformed-JSON behavior, and `AIClassificationError` after retry exhaustion.
- `tests/test_api.py`: FastAPI `TestClient` end-to-end tests with a temporary SQLite database covering ticket creation, dashboard statistics, filtered queries, status updates, mixed valid/invalid CSV uploads, and non-CSV file rejection.

### C. Static Type & Build Checks

```bash
npm run lint   # TypeScript type-checking (tsc --noEmit)
npm run build  # Production Vite bundle verification
python3 -m py_compile backend/*.py tests/*.py  # Python syntax verification
```

---

## 2. Live 20-Ticket Gemini Accuracy Benchmark

The project includes 20 manually labelled ground-truth complaints in `data/test_dataset_20.json` covering all 6 categories, P1–P4 priorities, and all 5 sentiments.

### Running the Benchmark
- **In the Web UI**: Open **Accuracy & Testing** in the sidebar, choose `5`, `10`, or `20` tickets, and click **Run Live Evaluation**.
- **Via Python CLI**:
  ```bash
  python tests/evaluate_accuracy.py
  ```
  Outputs per-ticket pass/partial status and saves `tests/evaluation_report.json`.

### Scoring Methodology
- **Category, Priority, Sentiment, and Team Accuracy**: Exact-match percentage across all successfully classified tickets.
- **Overall Accuracy**: Equal-weighted mean across all four dimensions.
- **Deterministic Routing Guarantee**: Because `assigned_team` is verified against `CATEGORY_TEAM_MAP[category]`, Team Accuracy always matches Category Accuracy.
- **Known Limitations**: Sentiment distinctions (e.g., `Angry` vs. `Frustrated`) and borderline `P2 - High` vs. `P3 - Medium` priorities can be subjective even among human reviewers; on a 20-ticket set, each ticket represents a 5% increment.

---

## 3. End-to-End Verification Checklist

1. **Health & Environment**: `GET /api/health` returns `{ "status": "ok", "gemini_configured": true }`.
2. **Ticket Submission & Live Gemini Triage**: Submit a complaint via **Submit Ticket** → verify structured category, P1–P4 priority, sentiment, assigned team, AI summary, and suggested reply appear and persist with a `TKT-100x` ID.
3. **Database Persistence & Ticket History**: Open **Ticket Management**, search by customer/subject, filter by Category/Priority/Team/Status, click a ticket to open **Ticket Details**, change status to `In Progress` or `Resolved`, and confirm persistence across reload.
4. **Live Dashboard Analytics**: Return to **Dashboard** and verify KPI counts, all four Chart.js visualizations, and the Recent Tickets table reflect the live SQLite records.
5. **Bulk CSV Upload**: Download `sample_tickets_40.csv` or upload a custom CSV in **CSV Upload** and verify row counts, error reporting, and newly saved tickets.
6. **Security Verification**: Confirm `GEMINI_API_KEY` never appears in frontend code (`src/`, `index.html`, `dist/`) or browser network responses.
