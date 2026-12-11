import { useEffect, useState } from 'react';
import { Plus, RotateCcw, Search } from 'lucide-react';
import { fetchTickets } from '../api';
import {
  SUPPORT_TEAMS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketRecord,
} from '../types';
import { formatShortDate, priorityTextColor, sentimentTextColor, statusTextColor } from '../utils/formatters';

interface TicketsTableViewProps {
  refreshKey: number;
  onOpenTicket: (ticket: TicketRecord) => void;
  onNavigateSubmit: () => void;
}

export function TicketsTableView({ refreshKey, onOpenTicket, onNavigateSubmit }: TicketsTableViewProps) {
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [priority, setPriority] = useState('All');
  const [team, setTeam] = useState('All');
  const [status, setStatus] = useState('All');

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchTickets({ search, category, priority, team, status });
        if (!cancelled) setTickets(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load tickets.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, category, priority, team, status, refreshKey]);

  const hasFilters = Boolean(search || category !== 'All' || priority !== 'All' || team !== 'All' || status !== 'All');

  const resetFilters = () => {
    setSearch('');
    setCategory('All');
    setPriority('All');
    setTeam('All');
    setStatus('All');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Ticket Management</h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            Showing {tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'} from SQLite. Click any row to open
            full details and suggested reply.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateSubmit}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          New Ticket
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
          <div className="relative xl:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, customer, subject, or complaint..."
              aria-label="Search tickets"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none xl:col-span-2"
          >
            <option value="All">All Categories</option>
            {TICKET_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none xl:col-span-2"
          >
            <option value="All">All Priorities</option>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by support team"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none xl:col-span-2"
          >
            <option value="All">All Teams</option>
            {SUPPORT_TEAMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div className="flex gap-2 xl:col-span-2">
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Statuses</option>
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset filters"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {error ? (
          <div className="p-6 text-sm text-red-700">{error}</div>
        ) : loading ? (
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center gap-4 px-6 py-4 animate-pulse">
                <div className="h-4 w-20 rounded bg-slate-200" />
                <div className="h-4 w-32 rounded bg-slate-200" />
                <div className="h-4 flex-1 rounded bg-slate-200" />
                <div className="h-4 w-24 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-slate-900">
              {hasFilters ? 'No tickets match your filters' : 'No tickets recorded yet'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {hasFilters
                ? 'Adjust your search terms or clear active filters to view all tickets.'
                : 'Submit a customer complaint or upload a CSV dataset to populate the queue.'}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex h-9 items-center rounded-lg border border-slate-300 px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Ticket ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Complaint</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Sentiment</th>
                  <th className="px-4 py-3">Assigned Team</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-6 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    onClick={() => onOpenTicket(ticket)}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className="px-6 py-3 font-mono text-xs font-medium text-slate-700 whitespace-nowrap tabular-nums">
                      {ticket.ticket_code}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-medium text-slate-900">{ticket.customer_name}</p>
                      {ticket.customer_email && <p className="text-xs text-slate-500">{ticket.customer_email}</p>}
                    </td>
                    <td className="max-w-sm px-4 py-3">
                      <p className="truncate font-medium text-slate-800">{ticket.subject}</p>
                      <p className="truncate text-xs text-slate-500">{ticket.message}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{ticket.category}</td>
                    <td className={`px-4 py-3 whitespace-nowrap ${priorityTextColor(ticket.priority)}`}>
                      {ticket.priority}
                    </td>
                    <td className={`px-4 py-3 whitespace-nowrap ${sentimentTextColor(ticket.sentiment)}`}>
                      {ticket.sentiment}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{ticket.assigned_team}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatShortDate(ticket.created_at)}
                    </td>
                    <td className={`px-6 py-3 text-right whitespace-nowrap ${statusTextColor(ticket.status)}`}>
                      {ticket.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
