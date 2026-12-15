// Injected only on supported booking hosts (see manifest). Suggests only: never clicks a time or books.
import { defaultSettings, rankSlots, type Settings } from '../engine';
import type { BusyCache } from '../background/busy-cache';
import { calendly } from './adapters/calendly';
import type { SiteAdapter } from './adapters/types';
import { createPanel } from './overlay';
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
  if (!r.ok) throw new Error(`${r.error} Open Find My Time settings to connect a calendar.`);
  return r.data;
}

// Only run in frames that show a booking calendar (embeds load Calendly in an iframe).
const isBookingFrame = () => !!document.querySelector('button[aria-label$="Times available"], [data-container="time-button"]');

if (adapter) {
  let panel: ReturnType<typeof createPanel> | null = null;
  let scanning = false;
  let dayBusy = false;
  let again = false;

  const ensurePanel = () =>
    (panel ??= createPanel({
      onScan: () => void runScan(),
      onGoTo: (date) => void goToDate(document, date),
    }));

  const updateDay = async () => {
    if (scanning) return; // the scan moves the page around; redraw once it's done
    if (dayBusy) {
      again = true;
      return;
    }
    dayBusy = true;
    try {
      if (!isBookingFrame()) return;
      const p = ensurePanel();
      const slots = adapter.readVisibleSlots(document);
      if (!slots.length) return p.setDay({ kind: 'none' });
      const busy = await getBusy();
      const settings = await loadSettings();
      const inRange = slots.filter((s) => s.end <= busy.range.end);
      const result = rankSlots(inRange, busy.busy, settings, { now: Date.now(), pageTimeZone: adapter.readTimeZone(document) });
      for (const k of result.kept) adapter.annotate(k.slot, { state: k.verdict, reason: k.primary });
      for (const h of result.hidden) adapter.annotate(h.slot, { state: 'hidden', reason: h.reason });
      p.setDay({ kind: 'result', result, tz: settings.timeZone, outOfRange: slots.length - inRange.length });
    } catch (e) {
      ensurePanel().setDay({ kind: 'message', text: e instanceof Error ? e.message : String(e) });
    } finally {
      dayBusy = false;
      if (again) {
        again = false;
        void updateDay();
      }
    }
  };

  const progress = (done: number, total: number, date: string) => {
    ensurePanel().setScan({ kind: 'scanning', progress: { done, total, date } });
    chrome.runtime.sendMessage({ type: 'fmt:scan-progress', done, total, date }).catch(() => {});
  };

  async function runScan(): Promise<ScanSummary> {
    if (scanning) throw new Error('A check is already running.');
    scanning = true;
    const p = ensurePanel();
    try {
      progress(0, 0, '');
      const [busy, settings] = await Promise.all([getBusy(), loadSettings()]);
      const now = Date.now();
      const scan = await scanCalendly(document, { days: SCAN_DAYS, now, onProgress: progress });
      const pageTz = adapter!.readTimeZone(document);
      const inRange = scan.slots.filter((s) => s.end <= busy.range.end);
      const result = rankSlots(inRange, busy.busy, settings, { now, pageTimeZone: pageTz });
      const summary = summarize(result, settings.timeZone, pageTz, scan.datesChecked.length, scan.datesFailed.length);
      p.setScan({ kind: 'done', summary });
      // No day was open before the check, so open the top pick's day instead of a random last one.
      if (!scan.startedOn && summary.picks[0]) await goToDate(document, summary.picks[0].date);
      return summary;
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      p.setScan({ kind: 'error', text });
      throw e;
    } finally {
      scanning = false;
      void updateDay();
    }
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
        return reply(goToDate(document, m.date));
      default:
        return false;
    }
  });

  adapter.observe(() => void updateDay());
  void updateDay();
}
