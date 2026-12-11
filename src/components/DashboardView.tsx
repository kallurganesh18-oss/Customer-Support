import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ArrowRight, Download, Loader2, Plus, Sparkles } from 'lucide-react';
import { getSampleCsvUrl } from '../api';
import type { DashboardStats, TicketRecord } from '../types';
import { formatShortDate, priorityTextColor, sentimentTextColor, statusTextColor } from '../utils/formatters';
import { ChartCanvas } from './ChartCanvas';

interface DashboardViewProps {
  stats: DashboardStats | null;
  loading: boolean;
  error: string | null;
  sampleLoading: boolean;
  onLoadSamples: (count: number) => Promise<void>;
  onOpenTicket: (ticket: TicketRecord) => void;
  onNavigate: (page: 'submit' | 'tickets' | 'csv' | 'evaluation') => void;
}

export function DashboardView({
  stats,
  loading,
  error,
  sampleLoading,
  onLoadSamples,
  onOpenTicket,
  onNavigate,
}: DashboardViewProps) {
  const [sampleCount, setSampleCount] = useState<number>(10);

  const categoryChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const items = stats?.by_category ?? [];
    return {
      type: 'bar',
      data: {
        labels: items.map((i) => i.label),
        datasets: [
          {
            label: 'Tickets',
            data: items.map((i) => i.count),
            backgroundColor: '#2563EB',
            borderRadius: 6,
            maxBarThickness: 40,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 6,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#475569', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748B', font: { size: 11 } },
            grid: { color: '#F1F5F9' },
          },
        },
      },
    };
  }, [stats]);

  const priorityChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const items = stats?.by_priority ?? [];
    return {
      type: 'bar',
      data: {
        labels: items.map((i) => i.label),
        datasets: [
          {
            label: 'Tickets',
            data: items.map((i) => i.count),
            backgroundColor: ['#DC2626', '#D97706', '#2563EB', '#64748B'],
            borderRadius: 6,
            maxBarThickness: 48,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 6,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#475569', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748B', font: { size: 11 } },
            grid: { color: '#F1F5F9' },
          },
        },
      },
    };
  }, [stats]);

  const sentimentChartConfig = useMemo<ChartConfiguration<'doughnut'>>(() => {
    const items = stats?.by_sentiment ?? [];
    return {
      type: 'doughnut',
      data: {
        labels: items.map((i) => i.label),
        datasets: [
          {
            data: items.map((i) => i.count),
            backgroundColor: ['#DC2626', '#D97706', '#64748B', '#16A34A', '#2563EB'],
            borderColor: '#FFFFFF',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'right',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              padding: 14,
              color: '#334155',
              font: { size: 12 },
            },
          },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 6,
          },
        },
      },
    };
  }, [stats]);

  const teamChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const items = stats?.by_team ?? [];
    return {
      type: 'bar',
      data: {
        labels: items.map((i) => i.label),
        datasets: [
          {
            label: 'Assigned Tickets',
            data: items.map((i) => i.count),
            backgroundColor: '#0F172A',
            borderRadius: 6,
            maxBarThickness: 26,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 6,
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748B', font: { size: 11 } },
            grid: { color: '#F1F5F9' },
          },
          y: {
            grid: { display: false },
            ticks: { color: '#334155', font: { size: 11 } },
          },
        },
      },
    };
  }, [stats]);

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-28 rounded-xl border border-slate-200 bg-white p-5 animate-pulse">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-16 rounded bg-slate-200" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-80 rounded-xl border border-slate-200 bg-white p-6 animate-pulse" />
          <div className="h-80 rounded-xl border border-slate-200 bg-white p-6 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6">
        <h2 className="text-base font-semibold text-red-700">Unable to load dashboard analytics</h2>
        <p className="mt-1 text-sm text-slate-600">{error}</p>
      </div>
    );
  }

  const total = stats?.total_tickets ?? 0;
  const highPriority = stats?.high_priority_tickets ?? 0;
  const criticalCount = stats?.critical_tickets ?? 0;
  const openCount = stats?.open_tickets ?? 0;
  const resolvedCount = stats?.resolved_tickets ?? 0;
  const highPriorityPct = total > 0 ? Math.round((highPriority / total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Page Intro & Real Sample Data Loader */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Support Operations Overview</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live ticket metrics aggregated directly from SQLite. Every classification is validated via Gemini AI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="sample-count-select">
            Sample batch size
          </label>
          <select
            id="sample-count-select"
            value={sampleCount}
            onChange={(e) => setSampleCount(Number(e.target.value))}
            disabled={sampleLoading}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value={5}>5 Sample Tickets</option>
            <option value={10}>10 Sample Tickets</option>
            <option value={20}>20 Sample Tickets</option>
            <option value={40}>All 40 Sample Tickets</option>
          </select>

          <button
            type="button"
            onClick={() => onLoadSamples(sampleCount)}
            disabled={sampleLoading}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {sampleLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing with Gemini...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Load &amp; Analyze Samples
              </>
            )}
          </button>

          <a
            href={getSampleCsvUrl()}
            download="sample_tickets_40.csv"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Sample CSV
          </a>
        </div>
      </div>

      {/* KPI Metric Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Total Tickets</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">{total}</p>
          <p className="mt-1 text-xs text-slate-500">Stored in SQLite database</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">High Priority (P1–P2)</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-red-600 tabular-nums">{highPriority}</p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {criticalCount} critical · {highPriorityPct}% of volume
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Open Queue</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-blue-600 tabular-nums">{openCount}</p>
          <p className="mt-1 text-xs text-slate-500">Awaiting agent review</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Resolved Tickets</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">{resolvedCount}</p>
          <p className="mt-1 text-xs text-slate-500">Completed support cases</p>
        </div>
      </div>

      {/* Empty State Prompt when 0 tickets are in SQLite */}
      {total === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <h2 className="text-lg font-semibold text-slate-900">No tickets in the database yet</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
            Dashboard charts update automatically from real SQLite records—no hardcoded numbers are shown. Submit a
            customer complaint, upload a CSV batch, or analyze realistic sample tickets with Gemini AI above.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('submit')}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Submit First Ticket
            </button>
            <button
              type="button"
              onClick={() => onNavigate('csv')}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              Upload CSV File
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 4 Interactive Chart.js Visualizations */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <h2 className="text-base font-semibold text-slate-900">Ticket Volume by Category</h2>
                <span className="text-xs text-slate-500 tabular-nums">6 categories</span>
              </div>
              <ChartCanvas config={categoryChartConfig} ariaLabel="Ticket volume by category bar chart" />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <h2 className="text-base font-semibold text-slate-900">Ticket Volume by Priority</h2>
                <span className="text-xs text-slate-500 tabular-nums">P1 Critical to P4 Low</span>
              </div>
              <ChartCanvas config={priorityChartConfig} ariaLabel="Ticket volume by priority bar chart" />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <h2 className="text-base font-semibold text-slate-900">Customer Sentiment Distribution</h2>
                <span className="text-xs text-slate-500">Detected tone</span>
              </div>
              <ChartCanvas config={sentimentChartConfig} ariaLabel="Customer sentiment distribution doughnut chart" />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <h2 className="text-base font-semibold text-slate-900">Team-Wise Ticket Routing</h2>
                <span className="text-xs text-slate-500">Verified team assignments</span>
              </div>
              <ChartCanvas config={teamChartConfig} ariaLabel="Team-wise ticket routing horizontal bar chart" />
            </section>
          </div>

          {/* Recent Tickets Table */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent Tickets</h2>
                <p className="text-xs text-slate-500">Select any ticket to review its AI summary and suggested reply.</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tickets')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
              >
                View all tickets
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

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
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(stats?.recent_tickets ?? []).map((ticket) => (
                    <tr
                      key={ticket.id}
                      onClick={() => onOpenTicket(ticket)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="px-6 py-3 font-mono text-xs font-medium text-slate-700 whitespace-nowrap tabular-nums">
                        {ticket.ticket_code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {ticket.customer_name}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <p className="truncate font-medium text-slate-800">{ticket.subject}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{ticket.category}</td>
                      <td className={`px-4 py-3 whitespace-nowrap ${priorityTextColor(ticket.priority)}`}>
                        {ticket.priority}
                      </td>
                      <td className={`px-4 py-3 whitespace-nowrap ${sentimentTextColor(ticket.sentiment)}`}>
                        {ticket.sentiment}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{ticket.assigned_team}</td>
                      <td className={`px-4 py-3 whitespace-nowrap ${statusTextColor(ticket.status)}`}>
                        {ticket.status}
                      </td>
                      <td className="px-6 py-3 text-right font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {formatShortDate(ticket.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
