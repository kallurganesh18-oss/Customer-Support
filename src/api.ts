import type {
  CSVUploadResponse,
  DashboardStats,
  EvaluationCase,
  EvaluationReport,
  TicketRecord,
  TicketStatus,
} from './types';

// Defaults to same-origin ('') in AI Studio preview, or points directly to the
// standalone Python FastAPI service when VITE_API_BASE_URL is configured (e.g. http://localhost:8000).
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function looksLikeHtml(text: string): boolean {
  const sample = text.trimStart().slice(0, 120).toLowerCase();
  return sample.startsWith('<!doctype') || sample.startsWith('<html') || sample.startsWith('<pre');
}

function tryParseJson(rawText: string): { ok: true; data: unknown } | { ok: false } {
  if (!rawText.trim()) {
    return { ok: true, data: null };
  }
  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return { ok: false };
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new Error('Unable to reach the backend API server. Please check that the server is running and try again.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawText = await response.text();
  const parsed = tryParseJson(rawText);

  if (!response.ok) {
    if (parsed.ok && parsed.data && typeof parsed.data === 'object') {
      const errBody = parsed.data as Record<string, unknown>;
      if (typeof errBody.detail === 'string' && errBody.detail.trim()) {
        throw new Error(errBody.detail);
      }
      if (Array.isArray(errBody.detail) && errBody.detail[0] && typeof errBody.detail[0] === 'object') {
        const firstMsg = (errBody.detail[0] as Record<string, unknown>).msg;
        if (typeof firstMsg === 'string' && firstMsg.trim()) {
          throw new Error(firstMsg);
        }
      }
      if (typeof errBody.error === 'string' && errBody.error.trim()) {
        throw new Error(errBody.error);
      }
    }

    if (response.status === 504 || response.status === 502) {
      throw new Error(
        `The server returned HTTP ${response.status} while processing ${path}. If you uploaded a large CSV, try a smaller batch or wait a moment before retrying.`
      );
    }

    if (looksLikeHtml(rawText) || !contentType.includes('application/json')) {
      throw new Error(
        `API request to ${path} failed with HTTP ${response.status} and returned a non-JSON response. Please verify the backend API server is running.`
      );
    }

    throw new Error(`Request failed (${response.status})`);
  }

  if (!parsed.ok || (!contentType.includes('application/json') && looksLikeHtml(rawText))) {
    throw new Error(
      `The server returned an HTML page instead of JSON for ${path}. Make sure the backend API server is running and serving /api routes.`
    );
  }

  return parsed.data as T;
}

export function getSampleCsvUrl(): string {
  return `${API_BASE}/api/tickets/sample-csv`;
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  return requestJson<DashboardStats>('/api/dashboard/stats');
}

export async function fetchTickets(filters?: {
  search?: string;
  category?: string;
  priority?: string;
  team?: string;
  status?: string;
}): Promise<TicketRecord[]> {
  const params = new URLSearchParams();
  if (filters?.search?.trim()) params.set('search', filters.search.trim());
  if (filters?.category && filters.category !== 'All') params.set('category', filters.category);
  if (filters?.priority && filters.priority !== 'All') params.set('priority', filters.priority);
  if (filters?.team && filters.team !== 'All') params.set('team', filters.team);
  if (filters?.status && filters.status !== 'All') params.set('status', filters.status);

  const qs = params.toString();
  return requestJson<TicketRecord[]>(`/api/tickets${qs ? `?${qs}` : ''}`);
}

export async function fetchTicketById(id: number): Promise<TicketRecord> {
  return requestJson<TicketRecord>(`/api/tickets/${id}`);
}

export async function createTicket(payload: {
  customer_name: string;
  customer_email?: string;
  subject: string;
  message: string;
}): Promise<TicketRecord> {
  return requestJson<TicketRecord>('/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function updateTicketStatus(id: number, status: TicketStatus): Promise<TicketRecord> {
  return requestJson<TicketRecord>(`/api/tickets/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
}

export async function deleteTicket(id: number): Promise<void> {
  return requestJson<void>(`/api/tickets/${id}`, { method: 'DELETE' });
}

export async function uploadTicketsCsv(file: File): Promise<CSVUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  return requestJson<CSVUploadResponse>('/api/tickets/upload-csv', {
    method: 'POST',
    body: formData,
  });
}

export async function loadSampleTickets(count: number): Promise<CSVUploadResponse> {
  return requestJson<CSVUploadResponse>(`/api/tickets/load-sample?count=${encodeURIComponent(count)}`, {
    method: 'POST',
  });
}

export async function fetchEvaluationDataset(): Promise<EvaluationCase[]> {
  return requestJson<EvaluationCase[]>('/api/evaluation/dataset');
}

export async function runAccuracyEvaluation(limit: number): Promise<EvaluationReport> {
  return requestJson<EvaluationReport>(`/api/evaluation/run?limit=${encodeURIComponent(limit)}`, {
    method: 'POST',
  });
}
