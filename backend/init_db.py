"""Standalone database initialization script for SQLite."""

from backend.config import settings
from backend.database import init_database


def main() -> None:
    init_database()
    print(f"SQLite database initialized at: {settings.SQLITE_DB_PATH}")


if __name__ == "__main__":
    main()
