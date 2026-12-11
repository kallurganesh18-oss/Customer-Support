import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  FilePlus2,
  FlaskConical,
  Inbox,
  Menu,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { fetchDashboardStats, loadSampleTickets } from './api';
import { CsvUploadView } from './components/CsvUploadView';
import { DashboardView } from './components/DashboardView';
import { EvaluationView } from './components/EvaluationView';
import { SubmitTicketView } from './components/SubmitTicketView';
import { TicketDetailView } from './components/TicketDetailView';
import { TicketsTableView } from './components/TicketsTableView';
import type { AppPage, CSVUploadResponse, DashboardStats, TicketRecord } from './types';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

const NAV_ITEMS: Array<{ id: Exclude<AppPage, 'detail'>; label: string; icon: typeof BarChart3 }> = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'submit', label: 'Submit Ticket', icon: FilePlus2 },
  { id: 'tickets', label: 'Ticket Management', icon: Inbox },
  { id: 'csv', label: 'CSV Upload', icon: Upload },
  { id: 'evaluation', label: 'Accuracy & Testing', icon: FlaskConical },
];

const PAGE_TITLES: Record<AppPage, string> = {
  dashboard: 'Dashboard',
  submit: 'Submit Ticket',
  tickets: 'Ticket Management',
  csv: 'CSV Upload',
  evaluation: 'Accuracy & Testing',
  detail: 'Ticket Details',
};

export default function App() {
  const [page, setPage] = useState<AppPage>('dashboard');
  const [previousPage, setPreviousPage] = useState<Exclude<AppPage, 'detail'>>('tickets');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [sampleLoading, setSampleLoading] = useState(false);

  const [selectedTicket, setSelectedTicket] = useState<TicketRecord | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const reloadStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const data = await fetchDashboardStats();
      setStats(data);
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'Unable to fetch dashboard analytics.');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadStats();
  }, [reloadStats, refreshKey]);

  const navigateTo = (target: Exclude<AppPage, 'detail'>) => {
    setPage(target);
    setSelectedTicket(null);
    setMobileNavOpen(false);
  };

  const handleOpenTicket = (ticket: TicketRecord) => {
    if (page !== 'detail') {
      setPreviousPage(page);
    }
    setSelectedTicket(ticket);
    setPage('detail');
    setMobileNavOpen(false);
  };

  const handleLoadSamples = async (count: number) => {
    setSampleLoading(true);
    try {
      const report = await loadSampleTickets(count);
      setRefreshKey((k) => k + 1);
      if (report.failed_count > 0) {
        showToast(
          'error',
          `Classified ${report.processed_count} of ${report.total_rows} sample tickets (${report.failed_count} failed).`
        );
      } else {
        showToast('success', `Successfully analyzed and saved ${report.processed_count} sample tickets with Gemini AI.`);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load sample tickets.');
    } finally {
      setSampleLoading(false);
    }
  };

  const handleTicketCreated = (ticket: TicketRecord) => {
    setRefreshKey((k) => k + 1);
    showToast('success', `Ticket ${ticket.ticket_code} classified as ${ticket.category} (${ticket.priority}).`);
  };

  const handleBatchProcessed = (report: CSVUploadResponse) => {
    setRefreshKey((k) => k + 1);
    if (report.processed_count > 0) {
      showToast(
        'success',
        `Processed ${report.processed_count} tickets from CSV${report.failed_count ? ` (${report.failed_count} failed)` : ''}.`
      );
    } else {
      showToast('error', 'No tickets from the CSV could be classified.');
    }
  };

  const handleTicketUpdated = (updated: TicketRecord) => {
    setSelectedTicket(updated);
    setRefreshKey((k) => k + 1);
    showToast('success', `${updated.ticket_code} status updated to ${updated.status}.`);
  };

  const handleTicketDeleted = () => {
    setSelectedTicket(null);
    setPage(previousPage);
    setRefreshKey((k) => k + 1);
    showToast('success', 'Ticket removed from SQLite database.');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-[#0F172A] text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="text-left text-base font-semibold tracking-tight text-white whitespace-nowrap"
          >
            Ticket Triage
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id || (page === 'detail' && previousPage === item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-400">
          <p className="font-medium text-slate-300">Customer Support Triage</p>
          <p className="mt-1">Gemini AI · SQLite · Chart.js</p>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden text-slate-400 sm:inline whitespace-nowrap">Ticket Triage</span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-slate-900">
                {page === 'detail' && selectedTicket
                  ? `${PAGE_TITLES.detail} · ${selectedTicket.ticket_code}`
                  : PAGE_TITLES[page]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('submit')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Submit Ticket
          </button>
        </header>

        {/* Notification Banner */}
        {toast && (
          <div className="px-4 pt-4 sm:px-6 lg:px-8">
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                toast.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {page === 'dashboard' && (
            <DashboardView
              stats={stats}
              loading={statsLoading}
              error={statsError}
              sampleLoading={sampleLoading}
              onLoadSamples={handleLoadSamples}
              onOpenTicket={handleOpenTicket}
              onNavigate={navigateTo}
            />
          )}

          {page === 'submit' && (
            <SubmitTicketView
              onTicketCreated={handleTicketCreated}
              onOpenTicket={handleOpenTicket}
            />
          )}

          {page === 'tickets' && (
            <TicketsTableView
              refreshKey={refreshKey}
              onOpenTicket={handleOpenTicket}
              onNavigateSubmit={() => navigateTo('submit')}
            />
          )}

          {page === 'csv' && (
            <CsvUploadView
              onBatchProcessed={handleBatchProcessed}
              onOpenTicket={handleOpenTicket}
            />
          )}

          {page === 'evaluation' && <EvaluationView />}

          {page === 'detail' && selectedTicket && (
            <TicketDetailView
              ticket={selectedTicket}
              onBack={() => navigateTo(previousPage)}
              onUpdated={handleTicketUpdated}
              onDeleted={handleTicketDeleted}
            />
          )}
        </main>
      </div>
    </div>
  );
}
