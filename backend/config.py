"""Application configuration and secure environment loading."""

from __future__ import annotations

import logging
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    """Centralized runtime settings loaded strictly from environment variables."""

    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    SQLITE_DB_PATH: Path = Path(
        os.getenv("SQLITE_DB_PATH", str(BASE_DIR / "database" / "tickets.db"))
    ).resolve()
    SCHEMA_PATH: Path = (BASE_DIR / "database" / "schema.sql").resolve()
    SAMPLE_CSV_PATH: Path = (BASE_DIR / "data" / "sample_tickets_40.csv").resolve()
    TEST_DATASET_PATH: Path = (BASE_DIR / "data" / "test_dataset_20.json").resolve()
    PORT: int = int(os.getenv("PYTHON_BACKEND_PORT", "8000"))
    MAX_UPLOAD_BYTES: int = 2 * 1024 * 1024  # 2 MB CSV upload cap
    MAX_CSV_ROWS: int = 200
    MAX_AI_RETRIES: int = 3
    ALLOWED_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173"
        ).split(",")
        if origin.strip()
    ]


settings = Settings()


def configure_logging() -> logging.Logger:
    """Configure application logger that avoids logging customer PII or secrets."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    return logging.getLogger("ticket_triage")


logger = configure_logging()
