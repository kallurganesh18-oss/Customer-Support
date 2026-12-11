import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Loader2, ShieldAlert, Trash2 } from 'lucide-react';
import { deleteTicket, updateTicketStatus } from '../api';
import { TICKET_STATUSES, type TicketRecord, type TicketStatus } from '../types';
import { formatDateTime, priorityTextColor, sentimentTextColor, statusTextColor } from '../utils/formatters';

interface TicketDetailViewProps {
  ticket: TicketRecord;
  onBack: () => void;
  onUpdated: (ticket: TicketRecord) => void;
  onDeleted: (ticketId: number) => void;
}

export function TicketDetailView({ ticket, onBack, onUpdated, onDeleted }: TicketDetailViewProps) {
  const [status, setStatus] = useState<TicketStatus>(ticket.status);
  const [savingStatus, setSavingStatus] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStatus(ticket.status);
    setConfirmDelete(false);
    setCopied(false);
    setError(null);
  }, [ticket.id, ticket.status]);

  const handleStatusChange = async (nextStatus: TicketStatus) => {
    setError(null);
    setSavingStatus(true);
    try {
      const updated = await updateTicketStatus(ticket.id, nextStatus);
      setStatus(updated.status);
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket status.');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleCopyReply = async () => {
    try {
      await navigator.clipboard.writeText(ticket.suggested_reply);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Unable to copy to clipboard in this browser context.');
    }
  };

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      await deleteTicket(ticket.id);
      onDeleted(ticket.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete ticket.');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to tickets
        </button>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="detail-status-select" className="text-xs font-medium text-slate-500">
              Workflow Status
            </label>
            <select
              id="detail-status-select"
              value={status}
              disabled={savingStatus}
              onChange={(e) => handleStatusChange(e.target.value as TicketStatus)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-600 transition-colors hover:border-red-300 hover:text-red-600 whitespace-nowrap"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-sm font-medium text-white hover:bg-red-700 whitespace-nowrap"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      {/* Header Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="font-mono font-semibold text-slate-800">{ticket.ticket_code}</span>
          <span aria-hidden="true">·</span>
          <span>Created {formatDateTime(ticket.created_at)}</span>
          <span aria-hidden="true">·</span>
          <span className={statusTextColor(status)}>{status}</span>
        </div>

        <h1 className="mt-2 text-xl font-semibold text-slate-900">{ticket.subject}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Submitted by <span className="font-medium text-slate-900">{ticket.customer_name}</span>
          {ticket.customer_email ? ` (${ticket.customer_email})` : ''}
        </p>

        {/* Triage Metadata Strip (Unboxed clean grid) */}
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-slate-500">Category</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">{ticket.category}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Priority</dt>
            <dd className={`mt-1 text-sm ${priorityTextColor(ticket.priority)}`}>{ticket.priority}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Customer Sentiment</dt>
            <dd className={`mt-1 text-sm ${sentimentTextColor(ticket.sentiment)}`}>{ticket.sentiment}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Assigned Support Team</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">{ticket.assigned_team}</dd>
          </div>
        </dl>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Original Customer Complaint + AI Summary */}
        <div className="space-y-6 lg:col-span-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">Original Customer Complaint</h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{ticket.message}</p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">AI-Generated Summary</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{ticket.summary}</p>
          </section>
        </div>

        {/* Suggested Customer Reply (Human Review Only) */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Suggested Customer Reply</h2>
              <p className="mt-0.5 text-xs text-slate-500">Draft generated by Gemini AI for agent review</p>
            </div>
            <button
              type="button"
              onClick={handleCopyReply}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-3.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Reply Copied' : 'Copy Suggested Reply'}
            </button>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Human-in-the-loop safeguard: Replies are never sent automatically. Verify order, billing, or account
              details before pasting and sending to the customer.
            </span>
          </div>

          <div className="mt-4 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
            {ticket.suggested_reply}
          </div>
        </section>
      </div>
    </div>
  );
}
