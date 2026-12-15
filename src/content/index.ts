// Injected only on supported booking hosts (see manifest). Suggests only: never clicks a time or books.
// Results live in Chrome's side panel; this script draws verdict badges beside the page's time buttons.
import { defaultSettings, rankSlots, type Settings } from '../engine';
import type { BusyCache } from '../background/busy-cache';
import { calendly } from './adapters/calendly';
import type { SiteAdapter } from './adapters/types';
import { createBadgeLayer, type BadgeSpec } from './overlay/badges';
import { goToDate, scanCalendly } from './scan';
import { summarize } from './summarize';
import type { ContentMsg, Reply, ScanSummary } from '../shared/scan-types';

const SCAN_DAYS = 14;
const adapters: SiteAdapter[] = [calendly];
const adapter = adapters.find((a) => a.matches(new URL(location.href), document));

async function loadSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...defaultSettings(Intl.DateTimeFormat().resolvedOptions().timeZone), ...(settings ?? {}) };
}

async function getBusy(): Promise<BusyCache> {
  const r = (await chrome.runtime.sendMessage({ type: 'busy:get' })) as Reply<BusyCache>;
  if (!r.ok) throw new Error(`${r.error} Connect a calendar in Find My Time options.`);
  return r.data;
}

// Only run in frames that show a booking calendar (embeds load Calendly in an iframe).
const isBookingFrame = () => !!document.querySelector('button[aria-label$="Times available"], [data-container="time-button"]');

if (adapter) {
  const badges = createBadgeLayer();
  let lastScan: ScanSummary | null = null; // after a scan, "Best 1–3" follow the scan's ranks across days
  let scanning = false;
  let dayBusy = false;
  let again = false;

  const updateDay = async () => {
    if (scanning) return; // the scan moves the page around; redraw once it's done
    if (dayBusy) {
      again = true;
      return;
    }
    dayBusy = true;
    try {
      if (!isBookingFrame()) return badges.clear();
      const slots = adapter.readVisibleSlots(document);
      if (!slots.length) return badges.clear();
      const busy = await getBusy();
      const settings = await loadSettings();
      const inRange = slots.filter((s) => s.end <= busy.range.end);
      const result = rankSlots(inRange, busy.busy, settings, { now: Date.now(), pageTimeZone: adapter.readTimeZone(document) });
      const scanRank = new Map(lastScan?.picks.map((p) => [p.start, p.rank]) ?? []);
      const specs: BadgeSpec[] = [];
      for (const k of result.kept) {
        let state = k.verdict;
        let rank = k.rank;
        if (lastScan) {
          rank = scanRank.get(k.slot.start) as 1 | 2 | 3 | undefined;
          state = rank ? 'best' : state === 'best' ? 'fits' : state;
        }
        adapter.annotate(k.slot, { state, reason: k.primary });
        specs.push({ el: k.slot.el as HTMLElement, start: k.slot.start, state, rank, reason: k.primary });
      }
      for (const x of result.hidden) {
        adapter.annotate(x.slot, { state: 'hidden', reason: x.reason });
        specs.push({ el: x.slot.el as HTMLElement, start: x.slot.start, state: 'hidden', reason: x.reason });
      }
      specs.sort((a, b) => a.start - b.start);
      badges.render(specs.filter((s) => s.el));
    } catch {
      badges.clear(); // the side panel explains errors; the page stays clean
    } finally {
      dayBusy = false;
      if (again) {
        again = false;
        void updateDay();
      }
    }
  };

  const progress = (done: number, total: number, date: string) => {
    chrome.runtime.sendMessage({ type: 'fmt:scan-progress', done, total, date }).catch(() => {});
  };

  async function runScan(): Promise<ScanSummary> {
    if (scanning) throw new Error('A check is already running.');
    scanning = true;
    badges.clear();
    try {
      progress(0, 0, '');
      const [busy, settings] = await Promise.all([getBusy(), loadSettings()]);
      const now = Date.now();
      const scan = await scanCalendly(document, { days: SCAN_DAYS, now, onProgress: progress });
      // Days were listed as open but none could be read: the page changed or didn't load.
      if (!scan.datesChecked.length && scan.datesFailed.length) throw new Error("Couldn't read this booking page.");
      const pageTz = adapter!.readTimeZone(document);
      const inRange = scan.slots.filter((s) => s.end <= busy.range.end);
      const result = rankSlots(inRange, busy.busy, settings, { now, pageTimeZone: pageTz });
      const summary = summarize(result, settings.timeZone, pageTz, scan.datesChecked.length, scan.datesFailed.length);
      lastScan = summary;
      // No day was open before the check, so open the top pick's day instead of a random last one.
      if (!scan.startedOn && summary.picks[0]) await goToDate(document, summary.picks[0].date);
      return summary;
    } finally {
      scanning = false;
      void updateDay();
    }
  }

  async function goTo(date: string, start?: number) {
    const ok = await goToDate(document, date);
    if (ok && start !== undefined) {
      await updateDay();
      badges.pulse(start);
    }
    return ok;
  }

  chrome.runtime.onMessage.addListener((m: ContentMsg, _sender, sendResponse) => {
    if (!isBookingFrame()) return false; // let the frame that shows the calendar answer
    const reply = (p: Promise<unknown>) => {
      p.then((data) => sendResponse({ ok: true, data }), (e: unknown) => sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) }));
      return true;
    };
    switch (m?.type) {
      case 'fmt:ping':
        sendResponse({ ok: true, data: { site: adapter.id } });
        return false;
      case 'fmt:scan':
        return reply(runScan());
      case 'fmt:goto':
        return reply(goTo(m.date, m.start));
      default:
        return false;
    }
  });

  adapter.observe(() => void updateDay());
  void updateDay();
}
