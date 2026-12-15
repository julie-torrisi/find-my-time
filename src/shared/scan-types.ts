// Plain, serializable scan results shared by the content script, side panel and in-page panel.
// Times only: no page text, no calendar details.
export interface ScanPick {
  rank: number;
  start: number; // epoch ms
  end: number;
  date: string; // YYYY-MM-DD in the booking page's zone, used to jump to that day
  primary: string;
  secondary?: string;
}

export interface ScanSummary {
  picks: ScanPick[];
  keptCount: number;
  hidden: { start: number; reason: string }[];
  warnings: string[];
  tz: string; // the user's zone, for display
  datesChecked: number;
  datesFailed: number;
}

export interface ScanProgress {
  done: number;
  total: number;
  date: string;
}

export type ContentMsg =
  | { type: 'fmt:ping' }
  | { type: 'fmt:scan' }
  | { type: 'fmt:goto'; date: string; start?: number };

export type Reply<T> = { ok: true; data: T } | { ok: false; error: string };

/** "Tue, Dec 15 · 11:00 AM" in the given zone */
export function fmtPick(ms: number, tz: string): string {
  const d = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(ms);
  const t = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(ms);
  return `${d} · ${t}`;
}

/** "Tue, Dec 15" from YYYY-MM-DD */
export function fmtDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(Date.UTC(y!, m! - 1, d!));
}
