import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Copy, Loader2, Send } from 'lucide-react';
import { createTicket } from '../api';
import type { TicketRecord } from '../types';
import { priorityTextColor, sentimentTextColor } from '../utils/formatters';

interface SubmitTicketViewProps {
  onTicketCreated: (ticket: TicketRecord) => void;
  onOpenTicket: (ticket: TicketRecord) => void;
}

const QUICK_EXAMPLES = [
  {
    label: 'Fintech Duplicate Charge',
    customer_name: 'Rohan Kulkarni',
    customer_email: 'rohan.kulkarni@example.com',
    subject: 'Charged twice for wire transfer fee',
    message:
      'I initiated a $620 rent payment through the mobile wallet this morning and my bank statement shows two identical deductions of $620. Please investigate urgently and help reverse the duplicate charge.',
  },
  {
    label: 'Fast-Food Delivery Issue',
    customer_name: 'Tessa Morgan',
    customer_email: 'tessa.morgan@example.com',
    subject: 'Missing meals and cold food in delivery',
    message:
      'Our office placed Order #QB-44102 for six combo meals. The courier arrived 50 minutes past the estimated window, two crispy chicken sandwiches were missing from the sealed bag, and all fries arrived cold.',
  },
  {
    label: 'Critical Account Takeover',
    customer_name: 'David Morales',
    customer_email: 'david.morales@example.com',
    subject: 'Unauthorized login and payout bank change',
    message:
      'URGENT: Someone logged into my merchant account from an unrecognized device, changed my password, and tried adding a new payout bank account. I am locked out—please freeze my account immediately!',
  },
];

export function SubmitTicketView({ onTicketCreated, onOpenTicket }: SubmitTicketViewProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TicketRecord | null>(null);
  const [copied, setCopied] = useState(false);

  const applyExample = (example: (typeof QUICK_EXAMPLES)[number]) => {
    setCustomerName(example.customer_name);
    setCustomerEmail(example.customer_email);
    setSubject(example.subject);
    setMessage(example.message);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const created = await createTicket({
        customer_name: customerName,
        customer_email: customerEmail,
        subject,
        message,
      });
      setResult(created);
      onTicketCreated(created);
      setCustomerName('');
      setCustomerEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to classify ticket right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReply = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.suggested_reply);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Clipboard copy was blocked by the browser.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Submit Customer Support Ticket</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter a customer complaint below to run real-time Gemini AI classification, priority scoring, team routing, and
          suggested reply drafting.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Complaint Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">Complaint Details</h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Prefill:</span>
              {QUICK_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => applyExample(ex)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="customer-name" className="block text-sm font-medium text-slate-700">
                Customer Name <span className="text-red-600">*</span>
              </label>
              <input
                id="customer-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Priya Nair"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="customer-email" className="block text-sm font-medium text-slate-700">
                Customer Email <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="customer-email"
                type="email"
                maxLength={180}
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="priya@example.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ticket-subject" className="block text-sm font-medium text-slate-700">
              Complaint Subject <span className="text-red-600">*</span>
            </label>
            <input
              id="ticket-subject"
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short summary of the customer's issue"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="ticket-message" className="block text-sm font-medium text-slate-700">
                Complaint Description <span className="text-red-600">*</span>
              </label>
              <span className="font-mono text-xs text-slate-400 tabular-nums">{message.length} / 5000</span>
            </div>
            <textarea
              id="ticket-message"
              required
              minLength={10}
              maxLength={5000}
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Paste or type the full customer support message..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <p className="text-xs text-slate-500">
              Customer messages are isolated as untrusted data and validated against strict schema rules.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Ticket...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Analyze &amp; Submit Ticket
                </>
              )}
            </button>
          </div>
        </form>

        {/* Triage Output Panel */}
        <aside className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          {!result ? (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900">AI Triage Output Preview</h2>
              <p className="text-sm text-slate-600">
                When you submit a complaint, the backend queries Gemini AI with structured JSON schema enforcement and
                verifies every field before saving to SQLite.
              </p>

              <dl className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Categories</dt>
                  <dd className="text-right font-medium text-slate-800">6 permitted domains</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Priority Scale</dt>
                  <dd className="text-right font-medium text-slate-800">P1 Critical to P4 Low</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Sentiment</dt>
                  <dd className="text-right font-medium text-slate-800">5 emotional states</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Team Routing</dt>
                  <dd className="text-right font-medium text-slate-800">Verified against category map</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Customer Reply</dt>
                  <dd className="text-right font-medium text-slate-800">Draft only (human review)</dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <p className="font-mono text-xs font-medium text-blue-600">{result.ticket_code} · Saved to SQLite</p>
                  <h2 className="mt-0.5 text-base font-semibold text-slate-900">{result.subject}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenTicket(result)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                >
                  Full details
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Category</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{result.category}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Priority</dt>
                  <dd className={`mt-0.5 ${priorityTextColor(result.priority)}`}>{result.priority}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Sentiment</dt>
                  <dd className={`mt-0.5 ${sentimentTextColor(result.sentiment)}`}>{result.sentiment}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Assigned Team</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{result.assigned_team}</dd>
                </div>
              </dl>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-medium text-slate-500">AI Summary</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-800">{result.summary}</p>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-medium text-slate-500">Suggested Reply (Human Review Required)</h3>
                  <button
                    type="button"
                    onClick={handleCopyReply}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy Reply'}
                  </button>
                </div>
                <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
                  {result.suggested_reply}
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
