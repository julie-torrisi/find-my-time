// "Find my best 3" scan (decision 4, mechanism M2): steps through the open dates in the next N days,
// reads each day's times the same way a person would see them, then puts the page back.
// Only ever clicks date cells and month arrows. Never clicks a time, "Next" or "Confirm".
import type { Interval } from '../engine/types';
import { localParts } from '../engine/time';
import { calendly, listOpenDates, nextMonthButton, prevMonthButton, readHeadingDate, readSelectedDate } from './adapters/calendly';
import { parseDateHeading } from './read-times';

const DAY = 86_400_000;

export interface ScanOptions {
  days: number;
  now: number;
  onProgress?: (done: number, total: number, date: string) => void;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface ScanResult {
  slots: Interval[];
  datesChecked: string[];
  datesFailed: string[];
  startedOn: string | null; // the date the person had open, if any
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const pageUrl = (doc: Document) => new URL(doc.location?.href ?? 'https://calendly.com/');

async function waitFor(check: () => boolean, timeoutMs: number, sleep: (ms: number) => Promise<void>): Promise<boolean> {
  const step = 100;
  for (let t = 0; t <= timeoutMs; t += step) {
    if (check()) return true;
    await sleep(step);
  }
  return check();
}

/** All date cells on screen (open or not), as YYYY-MM-DD, so we know which month is showing. */
function visibleDates(doc: Document, now: Date): string[] {
  const out: string[] = [];
  for (const el of doc.querySelectorAll('button[aria-label]')) {
    const label = el.getAttribute('aria-label') ?? '';
    if (!/-\s*(no )?times available\s*$/i.test(label)) continue;
    const d = parseDateHeading(label, now);
    if (d) out.push(d);
  }
  return out.sort();
}

async function changeMonth(doc: Document, dir: 1 | -1, now: Date, o: Required<Pick<ScanOptions, 'timeoutMs' | 'sleep'>>) {
  const btn = dir === 1 ? nextMonthButton(doc) : prevMonthButton(doc);
  if (!btn) return false;
  const before = visibleDates(doc, now).join();
  btn.click();
  return waitFor(() => {
    const after = visibleDates(doc, now).join();
    return after !== '' && after !== before;
  }, o.timeoutMs, o.sleep);
}

async function openDate(doc: Document, date: string, now: Date, o: Required<Pick<ScanOptions, 'timeoutMs' | 'sleep'>>) {
  const cell = listOpenDates(doc, now).find((d) => d.date === date);
  if (!cell) return false;
  if (readSelectedDate(doc, pageUrl(doc), now) !== date) cell.el.click();
  // Calendly reuses the same time buttons from day to day, so wait for the day heading to change too.
  const ready = await waitFor(
    () =>
      readSelectedDate(doc, pageUrl(doc), now) === date &&
      readHeadingDate(doc, now) === date &&
      calendly.readVisibleSlots(doc).length > 0,
    o.timeoutMs,
    o.sleep,
  );
  if (ready) await o.sleep(150); // let the time list finish drawing
  return ready;
}

/** Moves the month view to the one holding `date`, then opens that date. */
export async function goToDate(doc: Document, date: string, opts: Pick<ScanOptions, 'timeoutMs' | 'sleep'> = {}): Promise<boolean> {
  const o = { timeoutMs: opts.timeoutMs ?? 4000, sleep: opts.sleep ?? realSleep };
  const now = new Date();
  for (let i = 0; i < 3; i++) {
    const vis = visibleDates(doc, now);
    if (!vis.length) return false;
    if (date < vis[0]!) {
      if (!(await changeMonth(doc, -1, now, o))) return false;
    } else if (date > vis[vis.length - 1]!) {
      if (!(await changeMonth(doc, 1, now, o))) return false;
    } else break;
  }
  return openDate(doc, date, now, o);
}

export async function scanCalendly(doc: Document, opts: ScanOptions): Promise<ScanResult> {
  const o = { timeoutMs: opts.timeoutMs ?? 4000, sleep: opts.sleep ?? realSleep };
  const now = new Date(opts.now);
  const tz = calendly.readTimeZone(doc);
  const first = localParts(opts.now, tz).date;
  const last = localParts(opts.now + opts.days * DAY, tz).date;
  const inWindow = (d: string) => d >= first && d <= last;
  const original = readSelectedDate(doc, pageUrl(doc), now);

  // Collect the open dates in the window: this month, then next month if the window runs into it.
  const targets: string[] = [];
  let monthsForward = 0;
  for (;;) {
    for (const d of listOpenDates(doc, now)) if (inWindow(d.date) && !targets.includes(d.date)) targets.push(d.date);
    const vis = visibleDates(doc, now);
    if (!vis.length || vis[vis.length - 1]! >= last || monthsForward >= 1) break;
    if (!(await changeMonth(doc, 1, now, o))) break;
    monthsForward++;
  }
  // Return to the starting month before stepping through days.
  while (monthsForward > 0 && (await changeMonth(doc, -1, now, o))) monthsForward--;
  targets.sort();

  const slots: Interval[] = [];
  const datesChecked: string[] = [];
  const datesFailed: string[] = [];
  for (const [i, date] of targets.entries()) {
    opts.onProgress?.(i, targets.length, date);
    const ok = await goToDate(doc, date, o);
    if (!ok) {
      datesFailed.push(date);
      continue;
    }
    for (const s of calendly.readVisibleSlots(doc)) slots.push({ start: s.start, end: s.end });
    datesChecked.push(date);
  }
  opts.onProgress?.(targets.length, targets.length, '');

  // Put the page back where the person left it.
  if (original) await goToDate(doc, original, o);
  else {
    const vis = visibleDates(doc, now);
    const startMonth = first.slice(0, 7);
    if (vis.length && vis[0]!.slice(0, 7) > startMonth) await changeMonth(doc, -1, now, o);
  }
  return { slots, datesChecked, datesFailed, startedOn: original };
}
