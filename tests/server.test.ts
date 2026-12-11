import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  createApp,
  neutralizeCsvCell,
  parseCsvRecords,
  validateClassificationPayload,
  validateTicketInput,
  type ClassifierFn,
} from '../server.ts';

const stubClassifier: ClassifierFn = async (customerName, _subject, message) => {
  const lower = message.toLowerCase();
  if (lower.includes('double') || lower.includes('billed') || lower.includes('invoice')) {
    return {
      category: 'Billing',
      priority: 'P2 - High',
      sentiment: 'Frustrated',
      assigned_team: 'Billing Team',
      summary: 'Customer reports a duplicate billing charge requiring investigation.',
      suggested_reply: `Hello ${customerName}, thank you for contacting us. Our Billing Team will review your transactions and follow up with you promptly.`,
    };
  }
  if (lower.includes('refund')) {
    return {
      category: 'Refunds',
      priority: 'P2 - High',
      sentiment: 'Frustrated',
      assigned_team: 'Refund Team',
      summary: 'Customer is inquiring about an overdue refund for a returned item.',
      suggested_reply: `Hello ${customerName}, thank you for reaching out. Our Refund Team will verify the return status and update you shortly.`,
    };
  }
  return {
    category: 'Technical Support',
    priority: 'P1 - Critical',
    sentiment: 'Angry',
    assigned_team: 'Technical Team',
    summary: 'Customer reports a critical API or application outage affecting checkout.',
    suggested_reply: `Hello ${customerName}, we have escalated this incident to our Technical Team for immediate investigation.`,
  };
};

describe('Validation & CSV Security Helpers', () => {
  it('validates clean ticket inputs and rejects invalid email or short fields', () => {
    const ok = validateTicketInput({
      customer_name: 'Maya Lin',
      customer_email: 'maya@example.com',
      subject: 'Login alert',
      message: 'I received an unexpected login alert from an unrecognized device.',
    });
    assert.equal(ok.customer_name, 'Maya Lin');
    assert.equal(ok.customer_email, 'maya@example.com');

    assert.throws(
      () =>
        validateTicketInput({
          customer_name: 'Maya Lin',
          customer_email: 'not-an-email',
          subject: 'Login alert',
          message: 'I received an unexpected login alert from an unrecognized device.',
        }),
      /valid customer email/i
    );

    assert.throws(
      () =>
        validateTicketInput({
          customer_name: 'A',
          subject: 'Hi',
          message: 'Too short',
        }),
      /must be between/i
    );
  });

  it('validates Gemini JSON output and deterministically aligns assigned_team to category', () => {
    const result = validateClassificationPayload(
      JSON.stringify({
        category: 'Refunds',
        priority: 'P2 - High',
        sentiment: 'Angry',
        assigned_team: 'General Support Team', // mismatched intentionally
        summary: 'Customer waited 14 days for a confirmed return refund.',
        suggested_reply:
          'Hello Devon, we apologize for the delay with your return refund. Our Refund Team will review your receipt and update you shortly.',
      })
    );
    assert.equal(result.category, 'Refunds');
    assert.equal(result.assigned_team, 'Refund Team');
  });

  it('rejects malformed JSON, invalid enums, and short summary/reply strings', () => {
    assert.throws(() => validateClassificationPayload('{not json'), /not valid JSON/i);
    assert.throws(
      () =>
        validateClassificationPayload(
          JSON.stringify({
            category: 'Unknown',
            priority: 'P2 - High',
            sentiment: 'Neutral',
            assigned_team: 'General Support Team',
            summary: 'Valid summary text here.',
            suggested_reply: 'Thank you for contacting support. Our team will review your request shortly.',
          })
        ),
      /Invalid category/i
    );
    assert.throws(
      () =>
        validateClassificationPayload(
          JSON.stringify({
            category: 'Other',
            priority: 'P4 - Low',
            sentiment: 'Positive',
            assigned_team: 'General Support Team',
            summary: 'Short',
            suggested_reply: 'Thanks!',
          })
        ),
      /length validation/i
    );
  });

  it('neutralizes CSV formula injection prefixes and parses RFC 4180 CSV rows', () => {
    assert.equal(neutralizeCsvCell("=CMD|' /C calc'!A0"), "CMD|' /C calc'!A0");
    assert.equal(neutralizeCsvCell('+SUM(A1:A5)'), 'SUM(A1:A5)');

    assert.throws(
      () => parseCsvRecords(Buffer.from('customer,subject\nAlex,Broken checkout\n', 'utf-8')),
      /required 'message' column/i
    );

    const rows = parseCsvRecords(
      Buffer.from(
        'customer,email,subject,message\n"Alex, Jr.","alex@example.com","App crash","Checkout crashes on iOS, every time."\n',
        'utf-8'
      )
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].customer, 'Alex, Jr.');
    assert.equal(rows[0].message, 'Checkout crashes on iOS, every time.');
  });
});

describe('Express + SQLite REST API Integration', () => {
  let tmpDir: string;
  let baseUrl: string;
  let closeServer: () => Promise<void>;
  let closeDb: () => void;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-test-'));
    const dbPath = path.join(tmpDir, 'test_tickets.db');
    const { app, db } = createApp({ dbPath, classifier: stubClassifier });
    closeDb = () => db.close();

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
  });

  after(async () => {
    await closeServer();
    closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('serves health check and JSON 404 for unknown API paths', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(health.status, 'ok');

    const missingRes = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(missingRes.status, 404);
    const missing = (await missingRes.json()) as Record<string, unknown>;
    assert.match(String(missing.detail), /not found/i);
  });

  it('creates, lists, filters, updates, deletes tickets, and aggregates dashboard stats', async () => {
    const createRes = await fetch(`${baseUrl}/api/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Aarav Mehta',
        customer_email: 'aarav@example.com',
        subject: 'Double charge on wallet transfer',
        message: 'I was billed twice for my electricity transfer this morning.',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as Record<string, unknown>;
    assert.equal(created.ticket_code, 'TKT-1001');
    assert.equal(created.category, 'Billing');
    assert.equal(created.assigned_team, 'Billing Team');
    assert.equal(created.status, 'Open');

    const statsRes = await fetch(`${baseUrl}/api/dashboard/stats`);
    assert.equal(statsRes.status, 200);
    const stats = (await statsRes.json()) as Record<string, unknown>;
    assert.equal(stats.total_tickets, 1);
    assert.equal(stats.high_priority_tickets, 1);
    assert.equal(stats.open_tickets, 1);

    const listRes = await fetch(`${baseUrl}/api/tickets?category=Billing&search=Aarav`);
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as Array<Record<string, unknown>>;
    assert.equal(list.length, 1);
    assert.equal(list[0].id, created.id);

    const patchRes = await fetch(`${baseUrl}/api/tickets/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Resolved' }),
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as Record<string, unknown>;
    assert.equal(patched.status, 'Resolved');

    const statsAfterPatch = (await (await fetch(`${baseUrl}/api/dashboard/stats`)).json()) as Record<
      string,
      unknown
    >;
    assert.equal(statsAfterPatch.resolved_tickets, 1);
    assert.equal(statsAfterPatch.open_tickets, 0);

    const delRes = await fetch(`${baseUrl}/api/tickets/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 204);

    const getDeleted = await fetch(`${baseUrl}/api/tickets/${created.id}`);
    assert.equal(getDeleted.status, 404);
  });

  it('processes CSV uploads with partial row errors and rejects non-CSV files', async () => {
    const csvContent = [
      'customer,email,subject,message',
      'Chloe Kim,chloe@example.com,API Outage,Checkout API is returning 502 errors for all buyers.',
      'Bad Row,not-an-email,Short,Too short',
    ].join('\n');

    const form = new FormData();
    form.append('file', new Blob([csvContent], { type: 'text/csv' }), 'complaints.csv');

    const uploadRes = await fetch(`${baseUrl}/api/tickets/upload-csv`, {
      method: 'POST',
      body: form,
    });
    assert.equal(uploadRes.status, 200);
    assert.match(uploadRes.headers.get('content-type') || '', /application\/json/i);
    const report = (await uploadRes.json()) as Record<string, unknown>;
    assert.equal(report.total_rows, 2);
    assert.equal(report.processed_count, 1);
    assert.equal(report.failed_count, 1);

    // Reject non-CSV extension with valid JSON
    const badForm = new FormData();
    badForm.append('file', new Blob(['hello world'], { type: 'text/plain' }), 'notes.txt');
    const badRes = await fetch(`${baseUrl}/api/tickets/upload-csv`, {
      method: 'POST',
      body: badForm,
    });
    assert.equal(badRes.status, 400);
    assert.match(badRes.headers.get('content-type') || '', /application\/json/i);
    const badBody = (await badRes.json()) as Record<string, unknown>;
    assert.match(String(badBody.detail), /Only \.csv files/i);

    // Reject unexpected multipart field name with valid JSON (never HTML)
    const wrongFieldForm = new FormData();
    wrongFieldForm.append('csv_upload', new Blob([csvContent], { type: 'text/csv' }), 'complaints.csv');
    const wrongFieldRes = await fetch(`${baseUrl}/api/tickets/upload-csv`, {
      method: 'POST',
      body: wrongFieldForm,
    });
    assert.equal(wrongFieldRes.status, 400);
    assert.match(wrongFieldRes.headers.get('content-type') || '', /application\/json/i);
    const wrongFieldBody = (await wrongFieldRes.json()) as Record<string, unknown>;
    assert.match(String(wrongFieldBody.detail), /field name/i);

    // Reject missing file attachment with valid JSON
    const emptyForm = new FormData();
    const emptyRes = await fetch(`${baseUrl}/api/tickets/upload-csv`, {
      method: 'POST',
      body: emptyForm,
    });
    assert.equal(emptyRes.status, 400);
    assert.match(emptyRes.headers.get('content-type') || '', /application\/json/i);
    const emptyBody = (await emptyRes.json()) as Record<string, unknown>;
    assert.match(String(emptyBody.detail), /attach a CSV/i);
  });

  it('short-circuits batch CSV uploads cleanly on daily quota exhaustion and returns JSON', async () => {
    const quotaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'triage-quota-'));
    let calls = 0;
    const quotaClassifier: ClassifierFn = async () => {
      calls++;
      throw new Error(
        '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED","details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}}'
      );
    };
    const { app: quotaApp, db: quotaDb } = createApp({
      dbPath: path.join(quotaDir, 'quota.db'),
      classifier: quotaClassifier,
    });
    const srv = await new Promise<ReturnType<typeof quotaApp.listen>>((resolve) => {
      const s = quotaApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    const port = (srv.address() as AddressInfo).port;
    try {
      const rows = Array.from(
        { length: 8 },
        (_, i) => `User ${i},u${i}@example.com,Billing issue ${i},I was charged twice on invoice #${100 + i}.`
      );
      const csv = ['customer,email,subject,message', ...rows].join('\n');
      const form = new FormData();
      form.append('file', new Blob([csv], { type: 'text/csv' }), 'batch.csv');

      const res = await fetch(`http://127.0.0.1:${port}/api/tickets/upload-csv`, {
        method: 'POST',
        body: form,
      });
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') || '', /application\/json/i);
      const body = (await res.json()) as {
        total_rows: number;
        processed_count: number;
        failed_count: number;
        errors: Array<{ row_number: number; reason: string }>;
      };
      assert.equal(body.total_rows, 8);
      assert.equal(body.processed_count, 0);
      assert.equal(body.failed_count, 8);
      assert.match(body.errors[0].reason, /daily free-tier quota exceeded/i);
      assert.ok(calls <= 2, `Expected short-circuit after <= 2 calls, got ${calls}`);
    } finally {
      await new Promise<void>((resolve, reject) => srv.close((e) => (e ? reject(e) : resolve())));
      quotaDb.close();
      fs.rmSync(quotaDir, { recursive: true, force: true });
    }
  });

  it('loads the 20-ticket evaluation dataset and computes accuracy metrics', async () => {
    const dsRes = await fetch(`${baseUrl}/api/evaluation/dataset`);
    assert.equal(dsRes.status, 200);
    const dataset = (await dsRes.json()) as Array<Record<string, unknown>>;
    assert.equal(dataset.length, 20);

    const evalRes = await fetch(`${baseUrl}/api/evaluation/run?limit=3`, { method: 'POST' });
    assert.equal(evalRes.status, 200);
    const evalReport = (await evalRes.json()) as Record<string, unknown>;
    assert.equal(evalReport.evaluated_count, 3);
    assert.equal(evalReport.failed_count, 0);
    assert.equal(typeof evalReport.overall_accuracy, 'number');
  });
});
