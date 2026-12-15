// Side panel: starts the scan in the booking page's tab and shows the results.
// Look and states follow design/find-my-time-component-spec.md.
import '../../design/find-my-time-tokens.css';
import './sidepanel.css';
import dangerSvg from '../../design/icons/danger.svg?raw';
import closeSquareSvg from '../../design/icons/close-square.svg?raw';
import chevronSvg from '../../design/icons/chevron-down.svg?raw';
import { fmtDay, fmtPick, type Reply, type ScanProgress, type ScanSummary } from '../shared/scan-types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const btn = $<HTMLButtonElement>('scan');
const BUTTON_LABEL = 'Find my best 3 · next 2 weeks';

class TabError extends Error {}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

async function toTab<T>(msg: object): Promise<T> {
  const id = await activeTabId();
  if (id === undefined) throw new TabError();
  let r: Reply<T> | undefined;
  try {
    r = (await chrome.tabs.sendMessage(id, msg)) as Reply<T> | undefined;
  } catch {
    throw new TabError();
  }
  if (!r) throw new TabError();
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

// Iconly Light-outline from design/icons/, inlined so currentColor works (spec: Icons).
function icon(svg: string): HTMLElement {
  const wrap = h('span', 'icon');
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = svg; // trusted: our own bundled design files
  return wrap;
}

// ---------- DotLoader: 5 × 5 grid clipped to a circle (21 dots), lit in reading order ----------
function loader(mode: 'run' | 'still'): HTMLElement {
  const grid = h('div', `loader ${mode === 'run' ? 'run' : ''}`);
  grid.setAttribute('aria-hidden', 'true');
  let n = 0;
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 5; c++) {
      const dot = h('i');
      const corner = (r === 0 || r === 4) && (c === 0 || c === 4);
      if (corner) dot.className = 'off';
      else {
        dot.style.setProperty('--n', String(n++));
        if (r === 2 && c === 2) dot.classList.add('mid');
      }
      grid.append(dot);
    }
  return grid;
}

// ---------- States ----------
const stateEl = $('state');
const hiddenEl = $('hidden');

function setButton(scanning: boolean) {
  btn.disabled = scanning;
  btn.textContent = scanning ? 'Checking…' : BUTTON_LABEL;
}

function showScanning(p?: ScanProgress) {
  hiddenEl.replaceChildren();
  let wrap = stateEl.querySelector<HTMLElement>('.scanning');
  if (!wrap) {
    wrap = h('div', 'scanning');
    const text = h('p', 'scanning-text');
    text.setAttribute('role', 'status');
    wrap.append(loader('run'), text);
    stateEl.replaceChildren(wrap);
  }
  wrap.querySelector('.scanning-text')!.textContent =
    p?.date ? `Checking ${fmtDay(p.date)} (${p.done + 1} of ${p.total})` : 'Checking your calendar…';
}

function showResults(s: ScanSummary) {
  if (!s.picks.length) return showEmpty(s);
  const list = h('ol', 'results');
  list.setAttribute('aria-label', `Found ${s.picks.length} best ${s.picks.length === 1 ? 'time' : 'times'}`);
  s.picks.forEach((p, i) => {
    const row = h('li', 'row');
    row.style.setProperty('--i', String(Math.min(i, 5)));
    const chip = h('span', 'chip', String(p.rank));
    chip.setAttribute('aria-hidden', 'true');
    const text = h('div', 'row-text');
    const when = h('p', 'when', fmtPick(p.start, s.tz));
    text.append(when, h('p', 'why', p.primary));
    if (p.secondary) text.append(h('p', 'why2', p.secondary));
    const go = h('button', 'link', 'Go to this time');
    go.type = 'button';
    go.addEventListener('click', async () => {
      row.classList.remove('highlight');
      void row.offsetWidth; // restart the pulse
      row.classList.add('highlight');
      await toTab({ type: 'fmt:goto', date: p.date, start: p.start }).catch(() => {});
    });
    text.append(go);
    row.append(chip, text);
    list.append(row);
  });
  stateEl.replaceChildren(list);
  showHidden(s);
}

function showEmpty(s: ScanSummary) {
  const box = h('div', 'empty');
  const link = h('button', 'link', 'Open Options');
  link.type = 'button';
  link.addEventListener('click', () => void chrome.runtime.openOptionsPage());
  box.append(loader('still'), h('p', 'empty-title', 'No good options in the next 2 weeks'), h('p', 'empty-line', 'Try widening your hours or buffer in Options.'), link);
  stateEl.replaceChildren(box);
  showHidden(s);
}

function showBanner(kind: 'warning' | 'error', text: string, action?: { label: string; run: () => void }) {
  hiddenEl.replaceChildren();
  const box = h('div', `banner ${kind === 'error' ? 'error' : ''}`);
  box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  const msg = h('div', 'banner-msg');
  msg.append(icon(kind === 'error' ? closeSquareSvg : dangerSvg), h('p', undefined, text));
  box.append(msg);
  if (action) {
    const link = h('button', 'link', action.label);
    link.type = 'button';
    link.addEventListener('click', action.run);
    box.append(link);
  }
  stateEl.replaceChildren(box);
}

const showConnect = () =>
  showBanner('warning', 'Connect a calendar to see your best times.', { label: 'Connect calendar', run: () => void chrome.runtime.openOptionsPage() });
const showNotBookingPage = () => showBanner('warning', 'Find My Time works on Calendly booking pages. Open one in this tab to see your best times.');
const showError = () => showBanner('error', "Couldn't read this booking page. Refresh and try again.", { label: 'Try again', run: () => void scan() });

function showHidden(s: ScanSummary) {
  if (!s.hidden.length) return hiddenEl.replaceChildren();
  const d = h('details', 'hidden-list');
  const sum = h('summary');
  sum.append(h('span', undefined, `Why some times are hidden (${s.hidden.length})`), icon(chevronSvg));
  d.append(sum);
  const ul = h('ul');
  for (const x of s.hidden) {
    const li = h('li');
    li.append(h('span', 'h-time', `${fmtPick(x.start, s.tz)} · `), h('span', 'h-why', x.reason));
    ul.append(li);
  }
  d.append(ul);
  hiddenEl.replaceChildren(d);
}

// ---------- Flow ----------
let connected = false;

async function refreshCalendarLine() {
  const r = (await chrome.runtime.sendMessage({ type: 'ics:status' })) as Reply<{ connected: boolean }>;
  connected = r.ok && r.data.connected;
  $('cal-line').textContent = connected ? 'Calendar feed connected' : 'No calendar connected';
  return connected;
}

async function scan() {
  if (!(await refreshCalendarLine())) return showConnect();
  setButton(true);
  showScanning();
  try {
    showResults(await toTab<ScanSummary>({ type: 'fmt:scan' }));
  } catch (e) {
    if (e instanceof TabError) showNotBookingPage();
    else if (e instanceof Error && /calendar/i.test(e.message) && /connect/i.test(e.message)) showConnect();
    else showError();
  } finally {
    setButton(false);
  }
}

chrome.runtime.onMessage.addListener((m: { type?: string } & Partial<ScanProgress>) => {
  if (m?.type === 'fmt:scan-progress' && btn.disabled) showScanning(m as ScanProgress);
  return false;
});

btn.addEventListener('click', () => void scan());
void refreshCalendarLine().then((ok) => {
  if (!ok) showConnect();
});
