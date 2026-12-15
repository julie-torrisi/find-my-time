// Side panel: starts the scan in the booking page's tab and shows the results.
// Unstyled on purpose: the design system pass replaces this markup's look.
import { fmtDay, fmtPick, type Reply, type ScanProgress, type ScanSummary } from '../shared/scan-types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = (t: string) => ($('status').textContent = t);
const NOT_HERE = 'Open a Calendly booking page in this tab, then try again.';

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

async function toTab<T>(msg: object): Promise<Reply<T>> {
  const id = await activeTabId();
  if (id === undefined) return { ok: false, error: NOT_HERE };
  try {
    const r = (await chrome.tabs.sendMessage(id, msg)) as Reply<T> | undefined;
    return r ?? { ok: false, error: NOT_HERE };
  } catch {
    return { ok: false, error: NOT_HERE };
  }
}

function render(s: ScanSummary) {
  const picks = $('picks');
  picks.replaceChildren();
  status(s.picks.length ? 'Your best 3, next 2 weeks' : 'No good options in the next 2 weeks.');
  for (const p of s.picks) {
    const li = document.createElement('li');
    const when = document.createElement('div');
    when.textContent = fmtPick(p.start, s.tz);
    when.style.fontWeight = '600';
    const why = document.createElement('div');
    why.textContent = p.primary + (p.secondary ? ` · ${p.secondary}` : '');
    const go = document.createElement('button');
    go.textContent = 'Go to this time';
    go.addEventListener('click', () => void toTab({ type: 'fmt:goto', date: p.date }));
    li.append(when, why, go);
    li.style.marginBottom = '10px';
    picks.append(li);
  }
  $('counts').textContent = `${s.datesChecked} days checked · ${s.keptCount} times fit · ${s.hidden.length} hidden${s.datesFailed ? ` · ${s.datesFailed} days couldn't be read` : ''}`;
  const hidden = $('hidden');
  hidden.replaceChildren(
    ...s.hidden.map((h) => {
      const li = document.createElement('li');
      li.textContent = `${fmtPick(h.start, s.tz)}: ${h.reason}`;
      return li;
    }),
  );
  $('hidden-wrap').hidden = !s.hidden.length;
  $('warnings').replaceChildren(
    ...s.warnings.map((w) => {
      const p = document.createElement('p');
      p.textContent = w;
      return p;
    }),
  );
}

chrome.runtime.onMessage.addListener((m: { type?: string } & Partial<ScanProgress>) => {
  if (m?.type !== 'fmt:scan-progress') return false;
  status(m.date ? `Checking ${fmtDay(m.date)} (${(m.done ?? 0) + 1} of ${m.total})` : 'Checking your calendar…');
  return false;
});

$('scan').addEventListener('click', async () => {
  const btn = $<HTMLButtonElement>('scan');
  btn.disabled = true;
  $('picks').replaceChildren();
  status('Checking your calendar…');
  const r = await toTab<ScanSummary>({ type: 'fmt:scan' });
  btn.disabled = false;
  if (r.ok) render(r.data);
  else status(r.error);
});
