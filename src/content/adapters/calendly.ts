// Calendly adapter. Reads only what's rendered on screen: the selected date and the time buttons.
// Never clicks a time, "Next" or "Confirm".
// Checked Dec 14, 2026 against a live Calendly page: the selected date is in ?date=, time buttons are
// [data-container="time-button"] with data-start-time, date cells carry aria-labels like
// "Tuesday, December 15 - Times available", and the zone shows in #timezone-field.
import type { Slot, Verdict } from '../../engine/types';
import { zonedToUtc } from '../../engine/time';
import type { SiteAdapter } from './types';
import { parseDateHeading, parseDuration, parseTimeText } from '../read-times';

const MIN = 60_000;

function browserTz(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function readSelectedDate(doc: Document, url: URL, now = new Date()): string | null {
  const param = url.searchParams.get('date');
  if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) return param;
  const candidates = doc.querySelectorAll('h1, h2, h3, h4, [role="heading"], [data-container="selected-date"]');
  for (const el of candidates) {
    const d = parseDateHeading(el.textContent ?? '', now);
    if (d) return d;
  }
  return null;
}

/** The date in the heading above the time list. It updates once the new day's times are drawn. */
export function readHeadingDate(doc: Document, now = new Date()): string | null {
  for (const el of doc.querySelectorAll('h1, h2, h3, h4, [role="heading"]')) {
    const d = parseDateHeading(el.textContent ?? '', now);
    if (d) return d;
  }
  return null;
}

export function readDurationMin(doc: Document): number {
  const scope = doc.querySelector('[data-container="details"], [data-component="event-type-details"], main') ?? doc.body;
  return parseDuration(scope?.textContent ?? '') ?? 30;
}

export function findTimeButtons(doc: Document): { el: HTMLElement; minutes: number }[] {
  const out: { el: HTMLElement; minutes: number }[] = [];
  const tagged = doc.querySelectorAll<HTMLElement>('[data-container="time-button"]');
  if (tagged.length) {
    for (const el of tagged) {
      const minutes = parseTimeText(el.dataset.startTime ?? el.textContent ?? '');
      if (minutes !== null) out.push({ el, minutes });
    }
    return out;
  }
  // Fallback if Calendly drops the data attribute: any button whose whole text is a time.
  for (const el of doc.querySelectorAll<HTMLElement>('button, [role="button"]')) {
    const minutes = parseTimeText(el.textContent ?? '');
    if (minutes !== null) out.push({ el, minutes });
  }
  return out;
}

export const calendly: SiteAdapter = {
  id: 'calendly',
  matches: (url) => /(^|\.)calendly\.com$/.test(url.hostname),
  mode: () => 'slot-picker',
  readTimeZone: (doc) => readPageTimeZone(doc) ?? browserTz(),
  readVisibleSlots(doc) {
    const date = readSelectedDate(doc, new URL(doc.location?.href ?? 'https://calendly.com/'));
    if (!date) return [];
    const tz = this.readTimeZone(doc);
    const dur = readDurationMin(doc) * MIN;
    return findTimeButtons(doc).map(({ el, minutes }): Slot => {
      const start = zonedToUtc(date, minutes, tz);
      return { start, end: start + dur, el };
    });
  },
  observe(onChange) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const mo = new MutationObserver((records) => {
      if (records.every((r) => (r.target as Element).closest?.('[data-find-my-time]'))) return;
      clearTimeout(timer);
      timer = setTimeout(onChange, 400);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    let lastUrl = location.href;
    const poll = setInterval(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        onChange();
      }
    }, 500);
    return () => {
      mo.disconnect();
      clearInterval(poll);
    };
  },
  annotate(slot, verdict) {
    markSlot(slot.el as HTMLElement | undefined, verdict);
  },
};

// Calendly's zone picker shows names like "Eastern Time - US & Canada (8:56 pm)".
// The common ones map to IANA zones; anything else falls back to the browser's zone.
const ZONE_LABELS: [RegExp, string][] = [
  [/^eastern time/i, 'America/New_York'],
  [/^central time/i, 'America/Chicago'],
  [/^mountain time/i, 'America/Denver'],
  [/^arizona/i, 'America/Phoenix'],
  [/^pacific time/i, 'America/Los_Angeles'],
  [/^alaska/i, 'America/Anchorage'],
  [/^hawaii/i, 'Pacific/Honolulu'],
  [/^(uk|united kingdom|london)/i, 'Europe/London'],
  [/^central european/i, 'Europe/Paris'],
];

export function zoneFromLabel(label: string): string | null {
  const t = label.replace(/\(.*?\)/g, '').trim();
  for (const [re, zone] of ZONE_LABELS) if (re.test(t)) return zone;
  return null;
}

export function readPageTimeZone(doc: Document): string | null {
  const el = doc.querySelector('#timezone-field, [name="Timezone dropdown button"]');
  return el ? zoneFromLabel(el.textContent ?? '') : null;
}

export interface OpenDate {
  date: string; // YYYY-MM-DD
  el: HTMLButtonElement;
}

/** Date cells Calendly marks "Times available" in the month on screen. */
export function listOpenDates(doc: Document, now = new Date()): OpenDate[] {
  const out: OpenDate[] = [];
  for (const el of doc.querySelectorAll<HTMLButtonElement>('button[aria-label]')) {
    const label = el.getAttribute('aria-label') ?? '';
    // The selected date shows as disabled but still says "Times available", so keep it.
    if (!/-\s*times available\s*$/i.test(label) || /no times available/i.test(label)) continue;
    const date = parseDateHeading(label, now);
    if (date) out.push({ date, el });
  }
  return out;
}

export function nextMonthButton(doc: Document): HTMLButtonElement | null {
  const b = doc.querySelector<HTMLButtonElement>('button[aria-label="Go to next month"]');
  return b && !b.disabled ? b : null;
}

export function prevMonthButton(doc: Document): HTMLButtonElement | null {
  const b = doc.querySelector<HTMLButtonElement>('button[aria-label="Go to previous month"]');
  return b && !b.disabled ? b : null;
}

// Debug marking: plain outlines + hover reason. Styled later with the Cadence kit.
const OUTLINE: Record<Verdict['state'], string> = {
  best: '3px solid #1a7f37',
  fits: '2px solid #8c959f',
  tight: '2px dashed #bf8700',
  hidden: '2px dashed #cf222e',
};

export function markSlot(el: HTMLElement | undefined, v: Verdict): void {
  if (!el) return;
  el.style.outline = OUTLINE[v.state];
  el.style.outlineOffset = '2px';
  el.style.opacity = v.state === 'hidden' ? '0.45' : '';
  if (v.reason) el.title = `find-my-time: ${v.reason}`;
  el.dataset.fmtVerdict = v.state;
}
