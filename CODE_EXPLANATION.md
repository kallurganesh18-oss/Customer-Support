# Code Explanation — Customer Support Ticket Triage System

This document walks through each module in the repository, explaining its responsibilities and how data flows end-to-end.

---

## 1. Preview & Runtime Backend (`server.ts`)

`server.ts` is the Express + `node:sqlite` + Vite middleware server that powers the live preview and local Node.js runtime.

- **`openDatabase(dbPath)`**: Ensures the parent directory exists, opens the SQLite database via Node's built-in `DatabaseSync`, and applies `database/schema.sql`.
- **`validateTicketInput(body)`**: Strips unsafe ASCII control characters, validates field lengths (`customer_name`, `subject`, `message`), and checks optional email formatting.
- **`classifyTicketWithGemini(customerName, subject, message)`**: Calls `ai.models.generateContent` on `gemini-4-hydrogen` with `ThinkingLevel.LOW`, structured `responseSchema`, `<untrusted_customer_complaint>` delimiters, and exponential-backoff retries (failing fast on invalid API keys).
- **`validateClassificationPayload(rawJson)`**: Parses Gemini's JSON output, verifies every enum and text length bound, and enforces `CATEGORY_TEAM_MAP[category]` deterministically.
- **`insertTicket(db, input, classification)`**: Executes an atomic `BEGIN ... COMMIT` transaction that inserts the ticket with a UUID-based temporary code, derives the sequential `TKT-{1000 + id}` code, and returns the persisted row.
- **`parseCsvRecords(csvBuffer)` & `neutralizeCsvCell(value)`**: RFC 4180 CSV parser supporting quoted commas and embedded newlines, enforcing the 2 MB / 200-row limits and neutralizing spreadsheet formula prefixes (`=`, `+`, `-`, `@`).
- **`createApp(options)`**: Factory function registering all `/api/*` routes, security headers, JSON 404 fallback for unknown API routes, and Express error handling. Exporting `createApp` allows `tests/server.test.ts` to test every route against an isolated temporary database.

---

## 2. Python FastAPI + Pydantic Backend (`backend/`)

The `backend/` package provides the standalone Python 3.11 + FastAPI implementation using the exact same API contract and SQLite schema:

- **`backend/config.py`**: Loads `.env` via `python-dotenv`, exposes `Settings` (API key, model, DB path, CORS origins, upload limits), and configures PII-safe logging.
- **`backend/models.py`**: Defines Pydantic v2 enums (`TicketCategory`, `TicketPriority`, `TicketSentiment`, `SupportTeam`, `TicketStatus`), `CATEGORY_TEAM_MAP`, request schemas (`TicketCreateRequest`, `TicketStatusUpdate`), and `GeminiClassificationOutput` (which uses `@model_validator(mode="after")` to guarantee `assigned_team` matches `category`).
- **`backend/database.py`**: Context-managed SQLite access (`get_connection`) with parameterized queries for `create_ticket`, `get_ticket_by_id`, `list_tickets`, `update_ticket_status`, `delete_ticket`, and `get_dashboard_stats`.
- **`backend/gemini_service.py`**: Wraps the `google-genai` Python SDK, validates raw JSON with `GeminiClassificationOutput.model_validate_json()`, retries transient errors up to 3 times, and fails fast on authentication failures.
- **`backend/csv_processor.py`**: Validates UTF-8 CSV uploads, enforces required `message` headers, strips formula prefixes, supports optional `max_rows` slicing for sample loads, and returns a structured `CSVUploadResponse`.
- **`backend/main.py`**: FastAPI application wiring lifespan DB initialization, CORS middleware, all REST endpoints, and optional static serving of `dist/` for single-service deployment.
- **`backend/init_db.py`**: Standalone CLI helper (`python -m backend.init_db`) to initialize `database/tickets.db`.

---

## 3. Frontend Application (`src/`)

Built with React 19, TypeScript, Tailwind CSS v4, Lucide icons, and Chart.js:

- **`src/types.ts`**: Shared TypeScript constants and interfaces matching the backend Pydantic/JSON models.
- **`src/api.ts`**: Thin `fetch` client reading optional `VITE_API_BASE_URL` (defaulting to same-origin `''`), normalizing FastAPI and Express `{ detail }` error payloads.
- **`src/App.tsx`**: Responsive sidebar + header shell managing page navigation (`dashboard`, `submit`, `tickets`, `csv`, `evaluation`, `detail`), global `refreshKey` invalidation when tickets change, and toast notifications.
- **`src/components/DashboardView.tsx` & `ChartCanvas.tsx`**: Renders four KPI cards, four interactive Chart.js charts (Category bar, Priority bar, Sentiment doughnut, Team horizontal bar), a Recent Tickets table, and a sample batch analyzer (`5 / 10 / 20 / 40` tickets).
- **`src/components/SubmitTicketView.tsx`**: Controlled complaint submission form with 3 quick-fill domain examples (Fintech, Fast-Food, Security), live character counter, and side-by-side AI triage output with one-click copy for the suggested reply.
- **`src/components/TicketsTableView.tsx`**: Debounced search + Category, Priority, Team, and Status filter controls querying `/api/tickets`.
- **`src/components/TicketDetailView.tsx`**: Displays the full customer complaint, AI summary, verified routing metadata, workflow status selector (`PATCH`), confirmation-guarded delete (`DELETE`), and human-in-the-loop copyable reply box.
- **`src/components/CsvUploadView.tsx`**: Drag-and-drop / file-picker CSV uploader with client-side type/size validation and per-row success/error reporting.
- **`src/components/EvaluationView.tsx`**: Loads `data/test_dataset_20.json`, triggers live Gemini evaluation via `POST /api/evaluation/run`, charts dimension accuracy, and shows predicted-vs-expected diffs per ticket.
- **`src/utils/formatters.ts`**: Date formatting and semantic text color helpers for priority, sentiment, and workflow status.

---

## 4. Datasets & Automated Tests (`data/`, `tests/`)

- **`data/sample_tickets_40.csv`**: 40 realistic multi-domain complaints (fintech, e-commerce, fast-food) for live demos and bulk CSV testing.
- **`data/test_dataset_20.json` & `data/test_dataset_20.csv`**: 20 manually labelled ground-truth tickets spanning all 6 categories, P1–P4 priorities, and all 5 sentiments.
- **`tests/server.test.ts`**: Automated Node/TypeScript unit & HTTP integration tests (`npm test`) exercising `server.ts` against an isolated temporary SQLite database.
- **`tests/test_models.py` & `tests/test_api.py`**: Pytest unit and FastAPI `TestClient` integration suites for the Python backend.
- **`tests/evaluate_accuracy.py`**: CLI script for running the 20-ticket Gemini benchmark and writing `tests/evaluation_report.json`.
