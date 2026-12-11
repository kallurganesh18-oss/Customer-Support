export const TICKET_CATEGORIES = [
  'Billing',
  'Technical Support',
  'Account Access',
  'Orders & Shipping',
  'Refunds',
  'Other',
] as const;

export const TICKET_PRIORITIES = [
  'P1 - Critical',
  'P2 - High',
  'P3 - Medium',
  'P4 - Low',
] as const;

export const TICKET_SENTIMENTS = [
  'Angry',
  'Frustrated',
  'Neutral',
  'Positive',
  'Confused',
] as const;

export const SUPPORT_TEAMS = [
  'Billing Team',
  'Technical Team',
  'Account Support Team',
  'Order Support Team',
  'Refund Team',
  'General Support Team',
] as const;

export const TICKET_STATUSES = ['Open', 'In Progress', 'Resolved'] as const;

export type TicketCategory = (typeof TICKET_CATEGORIES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type TicketSentiment = (typeof TICKET_SENTIMENTS)[number];
export type SupportTeam = (typeof SUPPORT_TEAMS)[number];
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export interface TicketRecord {
  id: number;
  ticket_code: string;
  customer_name: string;
  customer_email: string;
  subject: string;
  message: string;
  category: TicketCategory;
  priority: TicketPriority;
  sentiment: TicketSentiment;
  assigned_team: SupportTeam;
  summary: string;
  suggested_reply: string;
  status: TicketStatus;
  created_at: string;
}

export interface CountBucket {
  label: string;
  count: number;
}

export interface DashboardStats {
  total_tickets: number;
  high_priority_tickets: number;
  critical_tickets: number;
  open_tickets: number;
  resolved_tickets: number;
  by_category: CountBucket[];
  by_priority: CountBucket[];
  by_sentiment: CountBucket[];
  by_team: CountBucket[];
  recent_tickets: TicketRecord[];
}

export interface CSVRowError {
  row_number: number;
  reason: string;
}

export interface CSVUploadResponse {
  total_rows: number;
  processed_count: number;
  failed_count: number;
  errors: CSVRowError[];
  tickets: TicketRecord[];
}

export interface EvaluationCase {
  id: number;
  customer: string;
  subject: string;
  message: string;
  expected_category: TicketCategory;
  expected_priority: TicketPriority;
  expected_sentiment: TicketSentiment;
  expected_team: SupportTeam;
}

export interface EvaluationItemResult {
  id: number;
  customer: string;
  subject: string;
  message: string;
  expected_category: string;
  predicted_category: string | null;
  category_match: boolean;
  expected_priority: string;
  predicted_priority: string | null;
  priority_match: boolean;
  expected_sentiment: string;
  predicted_sentiment: string | null;
  sentiment_match: boolean;
  expected_team: string;
  predicted_team: string | null;
  team_match: boolean;
  error: string | null;
}

export interface EvaluationReport {
  evaluated_count: number;
  failed_count: number;
  overall_accuracy: number;
  category_accuracy: number;
  priority_accuracy: number;
  sentiment_accuracy: number;
  team_accuracy: number;
  evaluated_at: string;
  results: EvaluationItemResult[];
}

export type AppPage = 'dashboard' | 'submit' | 'tickets' | 'csv' | 'evaluation' | 'detail';
