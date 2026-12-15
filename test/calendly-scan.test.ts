// @vitest-environment jsdom
// A made-up Calendly page with the same structure as a live page checked on Dec 14, 2026:
// date cells with "<Weekday>, <Month> <D> - Times available" labels, month arrows, a #timezone-field
// button, and [data-container="time-button"][data-start-time] times. Names and times are fake.
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { calendly, findTimeButtons, listOpenDates, readPageTimeZone, zoneFromLabel } from '../src/content/adapters/calendly';
import { goToDate, scanCalendly } from '../src/content/scan';
import { summarize } from '../src/content/summarize';
import { defaultSettings, rankSlots } from '../src/engine';
import { TZ, at, block } from './helpers';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Open dates and their times (Eastern), Dec 2026 to Jan 2027.
const OPEN: Record<string, string[]> = {
  '2026-12-15': ['11:00 am', '12:00 pm', '1:10 pm', '3:15 pm'],
  '2026-12-16': ['10:00 am', '2:00 pm'],
  '2026-12-22': ['9:30 am', '11:00 am'],
  '2026-12-29': ['11:00 am'],
  '2027-01-05': ['10:00 am'],
};

function label(iso: string, open: boolean) {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} - ${open ? 'Times available' : 'No times available'}`;
}

function makePage(startUrl: string) {
  const dom = new JSDOM(`<!doctype html><body><main>
    <div data-container="details"><h1>Sam Example</h1><h2>Intro call</h2><div>30 min</div></div>
    <h2>Select a Date &amp; Time</h2>
    <button aria-label="Go to previous month">‹</button><button aria-label="Go to next month">›</button>
    <div id="grid"></div>
    <button data-cui-component="bare-button" id="timezone-field" name="Timezone dropdown button">Eastern Time - US &amp; Canada<span>(8:56 pm)</span></button>
    <div id="times"></div>
    <button>Next</button>
  </main></body>`, { url: startUrl });
  const { document: doc, window: win } = dom.window;
  let month = new URL(startUrl).searchParams.get('month') ?? '2026-12';
  const clicks: string[] = [];

  function drawGrid() {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const grid = doc.getElementById('grid')!;
    grid.replaceChildren();
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (let d = 1; d <= days; d++) {
      const iso = `${month}-${String(d).padStart(2, '0')}`;
      const b = doc.createElement('button');
      const open = iso in OPEN;
      b.setAttribute('aria-label', label(iso, open));
      b.textContent = String(d);
      if (!open) b.disabled = true;
      b.addEventListener('click', () => {
        if (b.disabled) return; // like Calendly, the selected day can't be clicked again
        clicks.push(iso);
        for (const other of grid.querySelectorAll<HTMLButtonElement>('button')) other.disabled = !(other.getAttribute('aria-label') ?? '').endsWith(' - Times available');
        b.disabled = true;
        const u = new URL(win.location.href);
        u.searchParams.set('date', iso);
        win.history.replaceState(null, '', u.toString());
        const h = doc.createElement('h3');
        h.textContent = label(iso, true).split(' - ')[0]!;
        doc.getElementById('times')!.replaceChildren(
          h,
          ...OPEN[iso]!.map((t) => {
            const tb = doc.createElement('button');
            tb.dataset.container = 'time-button';
            tb.dataset.startTime = t;
            tb.textContent = t;
            tb.addEventListener('click', () => clicks.push(`TIME ${t}`));
            return tb;
          }),
        );
      });
      grid.append(b);
    }
  }
  const shift = (n: number) => {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    doc.getElementById('times')!.replaceChildren();
    drawGrid();
  };
  doc.querySelector('[aria-label="Go to next month"]')!.addEventListener('click', () => shift(1));
  doc.querySelector('[aria-label="Go to previous month"]')!.addEventListener('click', () => shift(-1));
  drawGrid();
  const date = new URL(startUrl).searchParams.get('date');
  if (date) doc.querySelector<HTMLButtonElement>(`button[aria-label^="${label(date, true).split(' - ')[0]}"]`)!.click();
  clicks.length = 0;
  return { doc, clicks, month: () => month };
}

const fast = { sleep: () => Promise.resolve(), timeoutMs: 300 };
const NOW = at('2026-12-14', '8:56pm');

describe('calendly: live-page structure', () => {
  it('reads the page time zone from the zone picker', () => {
    expect(zoneFromLabel('Eastern Time - US & Canada(8:56 pm)')).toBe('America/New_York');
    expect(zoneFromLabel('Pacific Time - US & Canada (5:56 pm)')).toBe('America/Los_Angeles');
    expect(zoneFromLabel('Somewhere Else')).toBeNull();
    expect(readPageTimeZone(makePage('https://calendly.com/x/y?month=2026-12').doc)).toBe('America/New_York');
  });
  it('lists only open dates, across the year end', () => {
    const { doc } = makePage('https://calendly.com/x/y?month=2026-12');
    expect(listOpenDates(doc, new Date(NOW)).map((d) => d.date)).toEqual(['2026-12-15', '2026-12-16', '2026-12-22', '2026-12-29']);
  });
  it('reads times from data-start-time', () => {
    const { doc } = makePage('https://calendly.com/x/y?month=2026-12&date=2026-12-15');
    expect(findTimeButtons(doc).map((b) => b.minutes)).toEqual([660, 720, 790, 915]);
    const s = calendly.readVisibleSlots(doc);
    expect(s[0]!.start).toBe(at('2026-12-15', '11:00am'));
    expect(s[0]!.end - s[0]!.start).toBe(30 * 60_000);
  });
});

describe('Find my best 3 scan', () => {
  it('checks every open date in the next 14 days, crossing into next month, then puts the page back', async () => {
    const page = makePage('https://calendly.com/x/y?month=2026-12&date=2026-12-16');
    const progress: string[] = [];
    const r = await scanCalendly(page.doc, { days: 14, now: NOW, onProgress: (_d, _t, date) => progress.push(date), ...fast });
    expect(r.datesChecked).toEqual(['2026-12-15', '2026-12-16', '2026-12-22']); // the selected day counts; Dec 29 is past the window
    expect(r.datesFailed).toEqual([]);
    expect(r.slots).toHaveLength(8);
    expect(progress).toEqual(['2026-12-15', '2026-12-16', '2026-12-22', '']);
    expect(page.month()).toBe('2026-12');
    expect(new URL(page.doc.location.href).searchParams.get('date')).toBe('2026-12-16');
  });
  it('never clicks a time button', async () => {
    const page = makePage('https://calendly.com/x/y?month=2026-12');
    await scanCalendly(page.doc, { days: 22, now: NOW, ...fast });
    expect(page.clicks.some((c) => c.startsWith('TIME'))).toBe(false);
    expect(page.clicks).toContain('2027-01-05');
    expect(page.month()).toBe('2026-12');
  });
  it('ranks across days and gives a jump target for each pick', async () => {
    const page = makePage('https://calendly.com/x/y?month=2026-12');
    const r = await scanCalendly(page.doc, { days: 14, now: NOW, ...fast });
    const busy = [block('2026-12-15', '10:00am', '11:00am'), block('2026-12-16', '1:30pm', '2:30pm')];
    const ranked = rankSlots(r.slots, busy, defaultSettings(TZ), { now: NOW });
    const s = summarize(ranked, TZ, TZ, r.datesChecked.length, 0);
    expect(s.picks).toHaveLength(3);
    expect(s.picks.map((p) => p.rank)).toEqual([1, 2, 3]);
    for (const p of s.picks) expect(Object.keys(OPEN)).toContain(p.date);
    expect(s.hidden.map((h) => h.start)).toContain(at('2026-12-16', '2:00pm')); // overlaps the 1:30 block
    expect(JSON.parse(JSON.stringify(s))).toEqual(s); // plain data only, safe to message
  });
  it('goToDate moves months when needed', async () => {
    const page = makePage('https://calendly.com/x/y?month=2026-12');
    expect(await goToDate(page.doc, '2027-01-05', fast)).toBe(true);
    expect(page.month()).toBe('2027-01');
    expect(await goToDate(page.doc, '2026-12-22', fast)).toBe(true);
    expect(page.month()).toBe('2026-12');
  });
});
