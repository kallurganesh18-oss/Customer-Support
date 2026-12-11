import type { TicketPriority, TicketSentiment, TicketStatus } from '../types';

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function priorityTextColor(priority: TicketPriority | string): string {
  switch (priority) {
    case 'P1 - Critical':
      return 'text-red-600 font-semibold';
    case 'P2 - High':
      return 'text-amber-700 font-semibold';
    case 'P3 - Medium':
      return 'text-blue-700 font-medium';
    case 'P4 - Low':
      return 'text-slate-600 font-medium';
    default:
      return 'text-slate-700';
  }
}

export function sentimentTextColor(sentiment: TicketSentiment | string): string {
  switch (sentiment) {
    case 'Angry':
      return 'text-red-600 font-medium';
    case 'Frustrated':
      return 'text-amber-700 font-medium';
    case 'Confused':
      return 'text-blue-700 font-medium';
    case 'Positive':
      return 'text-emerald-700 font-medium';
    case 'Neutral':
    default:
      return 'text-slate-600';
  }
}

export function statusTextColor(status: TicketStatus | string): string {
  switch (status) {
    case 'Open':
      return 'text-blue-700 font-medium';
    case 'In Progress':
      return 'text-amber-700 font-medium';
    case 'Resolved':
      return 'text-emerald-700 font-medium';
    default:
      return 'text-slate-700';
  }
}
