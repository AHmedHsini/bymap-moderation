export type Role = 'admin' | 'moderator';
export type Reason = 'spam' | 'scam' | 'hate' | 'other';
export type Status = 'open' | 'closed';
export type Action = 'dismiss' | 'remove_post' | 'warn_author' | 'suspend_author';
export type PostStatus = 'published' | 'removed';
export type AuthorStatus = 'active' | 'warned' | 'suspended';

export interface Named {
  _id: string;
  name: string;
}

export interface Staff {
  id: string;
  name: string;
  role: Role;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ReportSummary {
  _id: string;
  reason: Reason;
  status: Status;
  createdAt: string;
  city: Named;
  post: { _id: string; placeName: string; content: string; status: PostStatus };
}

export interface ReportDetail {
  _id: string;
  reason: Reason;
  comment: string;
  status: Status;
  createdAt: string;
  city: Named;
  reporter: Named;
  openReportsOnPost: number;
  post: {
    placeName: string;
    content: string;
    status: PostStatus;
    createdAt: string;
    zone: Named;
    author: Named & { status: AuthorStatus };
  };
  decision?: { action: Action; reason: string; decidedAt: string; staffId: Named };
}

interface Snapshot {
  postStatus: PostStatus;
  authorStatus: AuthorStatus;
  openReports: number;
}

export interface AuditEntry {
  _id: string;
  actor: { name: string; role: Role };
  action: Action;
  reason: string;
  at: string;
  post: { placeName: string };
  author: Named;
  before: Snapshot;
  after: Snapshot;
}

export interface Summary {
  received: number;
  handled: number;
  averageHandlingHours: number | null;
}

export interface Stats {
  total: Summary;
  byDay: { day: string; received: number; handled: number }[];
  byCity: (Summary & { city: Named })[];
}

export interface Zone extends Named {
  cityId: string;
}

export interface Campaign {
  _id: string;
  title: string;
  message: string;
  city: Named;
  zone: Named | null;
  requestedAt: string;
  audience: number;
  delayed: { quietHours: number; cap: number };
  createdBy: { name: string };
}

export interface PlanLine {
  _id: string;
  sendAt: string;
  delay: 'none' | 'quiet_hours' | 'cap';
  user: Named;
  zone: Named;
}
