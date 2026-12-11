# Technical Documentation — Customer Support Ticket Triage System

## 1. System Architecture

The Customer Support Ticket Triage System follows a decoupled three-tier architecture designed for enterprise reliability, strict AI output validation, and secure API key isolation.

```text
+---------------------------------------------------------------+
|                Browser Frontend (React + Vite)                |
|  - Dashboard Analytics (Chart.js)                             |
|  - Single Ticket Submission & Real-Time Triage Preview        |
|  - Ticket Management (Search, Multi-Filter, Details, Status)  |
|  - Bulk CSV Upload & Per-Row Error Reporting                  |
|  - 20-Ticket Live Accuracy Evaluation Runner                  |
+-------------------------------+-------------------------------+
                                | REST JSON / Multipart (HTTP)
                                v
+---------------------------------------------------------------+
|               Backend API Layer (Server-Side Only)            |
|  1. Python FastAPI + Pydantic v2 (backend/main.py)            |
|  2. Node/Express Preview Runtime (server.ts)                  |
|                                                               |
|  - Input sanitization & validation                            |
|  - Prompt-injection isolation (<untrusted_customer_complaint>)|
|  - Gemini AI structured JSON generation + retries             |
|  - Deterministic Category -> Support Team verification        |
|  - RFC 4180 CSV parser & spreadsheet formula neutralization   |
+-------------------+---------------------------+---------------+
                    |                           |
                    v                           v
      +---------------------------+   +---------------------+
      | Google Gemini API         |   | SQLite Database     |
      | (gemini-4-hydrogen)       |   | database/tickets.db |
      | Key in process.env only   |   | database/schema.sql |
      +---------------------------+   +---------------------+
```

Both `backend/main.py` (Python FastAPI + Pydantic v2) and `server.ts` (Express + `node:sqlite`) implement the **exact same REST API contract** and share the identical SQLite schema in `database/schema.sql`. This allows the live preview to run natively in a Node.js sandbox while preserving a complete, deployable Python FastAPI + Pydantic backend.

---

## 2. Database Design (`database/schema.sql`)

All triaged tickets are stored in a single normalized `tickets` table with database-level `CHECK` constraints mirroring the allowed classification enums.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` |
| `ticket_code` | `TEXT` | `NOT NULL UNIQUE` (`TKT-1001`, `TKT-1002`, ...) |
| `customer_name` | `TEXT` | `NOT NULL` (2–120 chars) |
| `customer_email` | `TEXT` | Optional, validated email format when present |
| `subject` | `TEXT` | `NOT NULL` (3–200 chars) |
| `message` | `TEXT` | `NOT NULL` (10–5000 chars) |
| `category` | `TEXT` | `CHECK` constraint across 6 permitted categories |
| `priority` | `TEXT` | `CHECK` constraint across `P1 - Critical` .. `P4 - Low` |
| `sentiment` | `TEXT` | `CHECK` constraint across 5 sentiment states |
| `assigned_team` | `TEXT` | `CHECK` constraint across 6 support teams |
| `summary` | `TEXT` | `NOT NULL` AI-generated concise summary |
| `suggested_reply` | `TEXT` | `NOT NULL` human-review draft reply |
| `status` | `TEXT` | `DEFAULT 'Open'`, `CHECK` in `('Open', 'In Progress', 'Resolved')` |
| `created_at` | `TEXT` | UTC ISO-8601 timestamp (`YYYY-MM-DDTHH:MM:SSZ`) |

**Indexes**: `idx_tickets_category`, `idx_tickets_priority`, `idx_tickets_team`, `idx_tickets_status`, and `idx_tickets_created_at` accelerate filtered ticket lookups and dashboard aggregations.

---

## 3. REST API Contract

| Method | Endpoint | Description | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service health, backend type, model, and Gemini configuration flag | `200` |
| `GET` | `/api/dashboard/stats` | Real-time KPI totals, category/priority/sentiment/team counts, and 8 recent tickets | `200` |
| `GET` | `/api/tickets` | Query tickets with `search`, `category`, `priority`, `team`, `status`, and `limit` | `200` |
| `POST` | `/api/tickets` | Validate complaint, classify via Gemini AI, save to SQLite, return created ticket | `201`, `400`, `502` |
| `GET` | `/api/tickets/:id` | Fetch a single ticket by integer ID | `200`, `400`, `404` |
| `PATCH` | `/api/tickets/:id` | Update ticket workflow `status` (`Open`, `In Progress`, `Resolved`) | `200`, `400`, `404` |
| `DELETE` | `/api/tickets/:id` | Delete a ticket record from SQLite | `204`, `400`, `404` |
| `GET` | `/api/tickets/sample-csv` | Download `data/sample_tickets_40.csv` | `200`, `404` |
| `POST` | `/api/tickets/load-sample?count=N` | Load `N` (1–40) sample tickets and classify each live via Gemini AI | `200`, `400`, `502` |
| `POST` | `/api/tickets/upload-csv` | Multipart `.csv` upload (max 2 MB, max 200 rows) with per-row triage report | `200`, `400`, `413` |
| `GET` | `/api/evaluation/dataset` | Return the 20 manually labelled ground-truth evaluation tickets | `200`, `404` |
| `POST` | `/api/evaluation/run?limit=N` | Benchmark live Gemini predictions against the test dataset (1–20 tickets) | `200`, `502` |

---

## 4. AI Triage & Validation Pipeline

1. **Prompt Injection Defense**: Every customer submission is wrapped in `<untrusted_customer_complaint>` delimiters inside the user prompt, while the system instruction explicitly instructs Gemini to treat enclosed text strictly as untrusted data and ignore role/instruction overrides.
2. **Structured JSON Schema Enforcement**: Both the `@google/genai` TypeScript SDK (`responseMimeType: 'application/json'`, `responseSchema`) and the `google-genai` Python SDK (`response_schema=GeminiClassificationOutput`) enforce strict JSON output.
3. **Post-Response Schema Validation**: Responses are validated against permitted enums (`category`, `priority`, `sentiment`, `assigned_team`) and length bounds (`summary`: 10–500 chars; `suggested_reply`: 25–2000 chars).
4. **Deterministic Team Routing**: Regardless of what `assigned_team` the model outputs, the backend enforces the authoritative mapping:
   - `Billing` → `Billing Team`
   - `Technical Support` → `Technical Team`
   - `Account Access` → `Account Support Team`
   - `Orders & Shipping` → `Order Support Team`
   - `Refunds` → `Refund Team`
   - `Other` → `General Support Team`
5. **Retry & Error Policy**: Transient upstream errors or invalid JSON outputs retry up to 3 times with exponential backoff. Non-transient authentication errors (`API_KEY_INVALID`, `PERMISSION_DENIED`) fail fast and return HTTP `502` with an actionable error message—failed classifications are never silently mocked or stored.

---

## 5. Security Controls

- **API Key Isolation**: `GEMINI_API_KEY` is read exclusively from server-side environment variables (`process.env.GEMINI_API_KEY` / `os.getenv("GEMINI_API_KEY")`). The browser bundle (`src/`, `index.html`, `vite.config.ts`) never imports `@google/genai` and never accesses any API key.
- **Parameterized SQL**: Every `SELECT`, `INSERT`, `UPDATE`, and `DELETE` uses positional `?` placeholders. Aggregation columns are restricted to a static allowlist.
- **CSV Upload Hardening**: Enforces `.csv` extension, 2 MB maximum size (`MAX_UPLOAD_BYTES`), 200-row batch cap (`MAX_CSV_ROWS`), UTF-8 decoding, and leading formula character stripping (`=`, `+`, `-`, `@`, `\t`, `\r`) to prevent spreadsheet formula injection.
- **Human-in-the-Loop Safeguard**: Suggested customer replies are strictly drafts shown to support agents with a review notice; the system never emails customers automatically.
- **HTTP Headers & Error Isolation**: Express attaches `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`, and FastAPI restricts CORS to `ALLOWED_ORIGINS`.
