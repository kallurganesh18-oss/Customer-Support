-- Customer Support Ticket Triage System — SQLite Database Schema
-- Shared identically by the Python FastAPI backend (backend/database.py)
-- and the AI Studio preview server (server.ts).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_code TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_email TEXT DEFAULT '',
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL CHECK (
        category IN (
            'Billing',
            'Technical Support',
            'Account Access',
            'Orders & Shipping',
            'Refunds',
            'Other'
        )
    ),
    priority TEXT NOT NULL CHECK (
        priority IN (
            'P1 - Critical',
            'P2 - High',
            'P3 - Medium',
            'P4 - Low'
        )
    ),
    sentiment TEXT NOT NULL CHECK (
        sentiment IN (
            'Angry',
            'Frustrated',
            'Neutral',
            'Positive',
            'Confused'
        )
    ),
    assigned_team TEXT NOT NULL CHECK (
        assigned_team IN (
            'Billing Team',
            'Technical Team',
            'Account Support Team',
            'Order Support Team',
            'Refund Team',
            'General Support Team'
        )
    ),
    summary TEXT NOT NULL,
    suggested_reply TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Open' CHECK (
        status IN ('Open', 'In Progress', 'Resolved')
    ),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_tickets_category ON tickets(category);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON tickets(priority);
CREATE INDEX IF NOT EXISTS idx_tickets_team ON tickets(assigned_team);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON tickets(created_at DESC);
