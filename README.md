# Customer Support Ticket Triage System

An AI-powered, full-stack customer support triage platform built for fast-food chains, e-commerce retailers, and fintech support teams. It automatically classifies incoming customer complaints using **Gemini AI**, enforces strict **Pydantic v2** schema validation, assigns **P1–P4** priorities, detects customer sentiment, routes tickets deterministically to the right support team, drafts human-reviewed replies, persists all records in **SQLite**, and displays live analytics with **Chart.js**.

---

## Key Features

- **Real-Time AI Ticket Triage**: Analyzes customer complaints via a secure backend Gemini API call and outputs structured JSON (`category`, `priority`, `sentiment`, `assigned_team`, `summary`, `suggested_reply`).
- **Strict Pydantic v2 Validation & Retry Logic**: Every Gemini response is validated against permitted enums and text constraints. Malformed outputs trigger automatic retries with exponential backoff and are never stored as valid tickets.
- **Deterministic Support Team Routing**: Verifies Gemini's team assignment against the official `Category → Support Team` mapping (`Billing → Billing Team`, `Technical Support → Technical Team`, `Account Access → Account Support Team`, `Orders & Shipping → Order Support Team`, `Refunds → Refund Team`, `Other → General Support Team`).
- **Interactive Chart.js Dashboard**: Displays live database-backed metrics—Total Tickets, High-Priority Tickets (P1–P2), Ticket Volume by Category, Volume by Priority, Sentiment Distribution, Team-Wise Routing, and Recent Tickets.
- **Ticket Management & Details**: Full-text search plus Category, Priority, Support Team, and Status filters. Clicking any ticket opens its original complaint, AI summary, verified routing metadata, workflow status controls, and copyable human-reviewed suggested reply.
- **Bulk CSV Processing**: Upload CSV batches (`message` required; `customer`, `email`, `subject` optional) with 2 MB size cap, formula-injection sanitization, per-row error reporting, and instant classification results.
- **40 Realistic Sample Tickets & 20-Ticket Accuracy Benchmark**: Includes `data/sample_tickets_40.csv` and `data/test_dataset_20.json` with both an in-app **Accuracy & Testing** runner and a CLI script (`tests/evaluate_accuracy.py`).
- **Human-in-the-Loop Safety**: Replies are generated strictly as drafts for human agent review and are never sent automatically.

---

## Technology Stack & Architecture Note

| Layer | Core Assignment Stack | Role |
| :--- | :--- | :--- |
| **Primary Backend** | **Python 3.11 + FastAPI + Pydantic v2 + `google-genai`** (`backend/`) | Complete production REST API, Pydantic validation, CSV processing, SQLite persistence |
| **Preview Runtime Bridge** | **Express + `node:sqlite` + `@google/genai`** (`server.ts`) | Allows the live application to execute inside Google AI Studio's Node.js preview sandbox using the **exact same REST API contract and SQLite schema** |
| **Frontend** | **HTML5, CSS3 (Tailwind CSS), TypeScript/JavaScript, React, Chart.js** (`src/`) | SaaS dashboard UI compatible with both the Python FastAPI server (`VITE_API_BASE_URL=http://localhost:8000`) and the preview server |
| **Database** | **SQLite** (`database/schema.sql`, `database/tickets.db`) | Lightweight, zero-config relational storage with `CHECK` constraints and indexes |
| **Testing** | **Pytest + FastAPI TestClient + Live Accuracy Script** (`tests/`) | Automated validation, API integration, and 20-ticket Gemini accuracy benchmarking |

> **Why are both `backend/` (Python FastAPI + Pydantic) and `server.ts` included?**  
> Google AI Studio Build's hosted preview container executes Node.js on port 3000 without `pip`. Rather than sacrificing the Python + Pydantic requirement or leaving the preview static, this repository provides the **complete, runnable Python FastAPI + Pydantic v2 backend in `backend/`** AND a contract-identical preview bridge in `server.ts` sharing the exact same `database/schema.sql` and REST routes.

---

## Folder Structure

```text
├── backend/                     # Complete Python FastAPI + Pydantic v2 backend
│   ├── config.py                # Environment variables & PII-safe logging
│   ├── models.py                # Pydantic v2 enums, validators, and schemas
│   ├── database.py              # Parameterized SQLite operations & analytics
│   ├── gemini_service.py        # Gemini API integration, prompt defense & retries
│   ├── csv_processor.py         # CSV validation, formula sanitization & batching
│   ├── main.py                  # FastAPI routes, CORS, static hosting
│   ├── init_db.py               # Standalone SQLite initialization script
│   └── Dockerfile               # Production container for Python backend
├── database/
│   └── schema.sql               # Shared SQLite schema with CHECK constraints
├── data/
│   ├── sample_tickets_40.csv    # 40 realistic multi-domain sample complaints
│   ├── test_dataset_20.json     # 20 manually labelled evaluation tickets
│   └── test_dataset_20.csv      # CSV version of the 20-ticket test set
├── src/                         # Frontend application (HTML5/CSS3/TS + Chart.js)
│   ├── api.ts                   # REST client (supports VITE_API_BASE_URL)
│   ├── types.ts                 # Shared API types
│   ├── utils/formatters.ts      # Semantic formatting helpers
│   └── components/              # Dashboard, Submit, Tickets, CSV, Detail, Evaluation
├── tests/
│   ├── test_models.py           # Pydantic, team routing, CSV & retry unit tests
│   ├── test_api.py              # FastAPI TestClient integration tests
│   └── evaluate_accuracy.py     # Live 20-ticket Gemini accuracy CLI runner
├── server.ts                    # AI Studio preview server (same API + SQLite DB)
├── requirements.txt             # Python dependencies
├── package.json                 # Frontend & preview dependencies
├── .env.example                 # Safe environment variable template (no secrets)
├── .gitignore                   # Excludes .env, caches, and runtime SQLite DB
├── render.yaml / Procfile       # Cloud deployment configs for Python backend
├── README.md
├── TECHNICAL_DOCUMENTATION.md
├── CODE_EXPLANATION.md
└── TESTING.md
```

---

## Installation & Setup (Python FastAPI + Frontend)

### 1. Prerequisites
- **Python 3.11+**
- **Node.js 20+** (22+ if running the preview server)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your Gemini API key:

```bash
cp .env.example .env
```

Edit `.env`:
```env
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-4-hydrogen
SQLITE_DB_PATH=./database/tickets.db
PYTHON_BACKEND_PORT=8000
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173
```

> **Security Note:** Never commit `.env` to GitHub. `.gitignore` automatically ignores `.env` and `.env.*` while keeping `.env.example`.

### 3. Run the Python FastAPI Backend (Recommended for Evaluation)

```bash
# Create and activate a virtual environment
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate

# Install Python dependencies
pip install -r requirements.txt

# Initialize SQLite database
python -m backend.init_db

# Start FastAPI with Uvicorn on port 8000
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive OpenAPI / Swagger documentation is automatically available at `http://localhost:8000/docs`.

### 4. Connect and Run the Frontend Against the Python Backend

In a second terminal:

```bash
npm install

# Option A: Development mode pointing Vite directly to FastAPI on port 8000
VITE_API_BASE_URL=http://localhost:8000 npx vite --port 5173

# Option B: Production single-server mode (FastAPI serves the built frontend)
npm run build
uvicorn backend.main:app --host 0.0.0.0 --port 8000
# Open http://localhost:8000
```

### 5. Running Inside Google AI Studio Preview
When running directly in Google AI Studio:
1. Ensure `GEMINI_API_KEY` is configured in **Settings → Secrets**.
2. The platform starts `npm run dev` (`tsx server.ts`) on port `3000`, which serves the frontend and routes `/api/*` requests to SQLite (`database/tickets.db`) and Gemini AI.

---

## Testing & Accuracy Evaluation

### Run Automated Unit & Integration Tests
- **Node / TypeScript Backend & API Tests (runs in this workspace):**
  ```bash
  npm test
  ```
- **Python FastAPI & Pydantic Tests (requires `pip install -r requirements.txt`):**
  ```bash
  pytest -v
  ```

### Run Live 20-Ticket Gemini Accuracy Benchmark
- **Via CLI (Python):**
  ```bash
  python tests/evaluate_accuracy.py
  ```
- **Via Web UI:** Open the **Accuracy & Testing** page in the sidebar and click **Run Live Evaluation**.

See [`TESTING.md`](./TESTING.md) for complete test cases, edge-case coverage, and accuracy methodology.

---

## Screenshots

*(Add screenshots from your running application before submitting your repository to GitHub:)*

| Page | Capture Path |
| :--- | :--- |
| **Dashboard Analytics (Chart.js)** | `docs/screenshots/dashboard.png` |
| **Submit Ticket & Live AI Triage** | `docs/screenshots/submit_ticket.png` |
| **Ticket Management Table & Filters** | `docs/screenshots/ticket_management.png` |
| **Bulk CSV Upload Report** | `docs/screenshots/csv_upload.png` |
| **Ticket Details & Suggested Reply** | `docs/screenshots/ticket_details.png` |
| **Accuracy Evaluation Benchmark** | `docs/screenshots/accuracy_evaluation.png` |

---

## Deployment Guide

### Option A: Single-Service Deployment (Docker / Render / Railway)
Build the static frontend (`npm run build`), include `dist/` alongside `backend/`, and let FastAPI serve both `/api/*` and the frontend UI on a single domain (eliminating CORS issues):
1. Set `GEMINI_API_KEY` as a **Secret Environment Variable** in your cloud provider dashboard (never inside `render.yaml` or Dockerfile).
2. Deploy with `backend/Dockerfile` or `render.yaml`.
3. Note: For ephemeral container filesystems, mount a persistent disk at `/app/database` so `tickets.db` survives container restarts.

### Option B: Split Hosting (Frontend on Vercel/Netlify + Python API on Render/Cloud Run)
1. Deploy the Python backend (`uvicorn backend.main:app --host 0.0.0.0 --port $PORT`) on Render, Railway, or Google Cloud Run with `GEMINI_API_KEY` and `ALLOWED_ORIGINS=https://your-frontend-domain.com`.
2. Deploy the frontend (`npm run build` → `dist/`) on Vercel or Netlify with build environment variable:
   ```env
   VITE_API_BASE_URL=https://your-python-api-domain.com
   ```

---

## GitHub Publication Instructions

Follow these steps to publish your completed project to a public GitHub repository:

1. **Verify no secrets are tracked:**
   ```bash
   git status
   # Confirm .env and database/*.db are NOT listed
   ```
2. **Initialize Git and make your first commit:**
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Customer Support Ticket Triage System"
   ```
3. **Create a new public repository on GitHub** (via [github.com/new](https://github.com/new)) named `customer-support-ticket-triage-system` without initializing a duplicate README.
4. **Connect the remote and push:**
   ```bash
   git branch -M main
   git remote add origin https://github.com/<your-username>/customer-support-ticket-triage-system.git
   git push -u origin main
   ```
5. **Verify on GitHub:** Confirm `.env.example`, `backend/`, `src/`, `database/schema.sql`, `data/`, `tests/`, and all four documentation files are visible—and confirm no API keys or `.env` files exist in the repository history.
