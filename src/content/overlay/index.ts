// Plain in-page panel in a closed Shadow DOM, so page CSS can't touch it and it can't touch the page.
// Unstyled on purpose: the design system pass replaces these inline styles with tokens.
import type { RankResult } from '../../engine';
import { fmtDay, fmtPick, type ScanProgress, type ScanSummary } from '../../shared/scan-types';

export type DayState =
  | { kind: 'none' }
  | { kind: 'message'; text: string }
  | { kind: 'result'; result: RankResult; tz: string; outOfRange: number };

export type ScanState =
  | { kind: 'idle' }
  | { kind: 'scanning'; progress: ScanProgress }
  | { kind: 'done'; summary: ScanSummary }
  | { kind: 'error'; text: string };

export interface PanelHandlers {
  onScan: () => void;
  onGoTo: (date: string) => void;
}

export function createPanel(h: PanelHandlers) {
  const host = document.createElement('div');
  host.setAttribute('data-find-my-time', '');
  host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'closed' });
  const box = document.createElement('div');
  box.style.cssText = 'font:13px/1.4 system-ui,sans-serif;background:#fff;color:#111;border:1px solid #999;border-radius:6px;padding:10px 12px;width:320px;max-height:70vh;overflow:auto;box-shadow:0 2px 8px rgba(0,0,0,.2)';
  root.append(box);
  let collapsed = false;
  let day: DayState = { kind: 'none' };
  let scan: ScanState = { kind: 'idle' };

  const el = (tag: string, text?: string, css?: string) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (css) e.style.cssText = css;
    return e;
  };

  function scanBlock(): HTMLElement[] {
    const out: HTMLElement[] = [];
    const btn = el('button', 'Find my best 3 · next 2 weeks', 'margin-top:6px;font:inherit;padding:4px 8px;cursor:pointer') as HTMLButtonElement;
    btn.disabled = scan.kind === 'scanning';
    btn.addEventListener('click', h.onScan);
    out.push(btn);
    if (scan.kind === 'scanning') {
      const p = scan.progress;
      out.push(el('div', p.date ? `Checking ${fmtDay(p.date)} (${p.done + 1} of ${p.total})` : 'Checking your calendar…', 'margin-top:6px;color:#444'));
    } else if (scan.kind === 'error') {
      out.push(el('div', scan.text, 'margin-top:6px;color:#9a6700'));
    } else if (scan.kind === 'done') {
      const s = scan.summary;
      if (!s.picks.length) out.push(el('div', 'No good options in the next 2 weeks.', 'margin-top:6px'));
      else out.push(el('div', 'Your best 3, next 2 weeks', 'margin-top:8px;font-weight:600'));
      for (const p of s.picks) {
        out.push(el('div', `${p.rank}. ${fmtPick(p.start, s.tz)}`, 'margin-top:4px'));
        out.push(el('div', p.primary + (p.secondary ? ` · ${p.secondary}` : ''), 'color:#444;margin-left:14px'));
        const go = el('button', 'Go to this time', 'margin-left:14px;font:inherit;font-size:12px;cursor:pointer');
        go.addEventListener('click', () => h.onGoTo(p.date));
        out.push(go);
      }
      out.push(el('div', `${s.datesChecked} days checked · ${s.keptCount} times fit · ${s.hidden.length} hidden${s.datesFailed ? ` · ${s.datesFailed} days couldn't be read` : ''}`, 'margin-top:6px;color:#444'));
      for (const w of s.warnings) out.push(el('div', w, 'margin-top:6px;color:#9a6700'));
    }
    return out;
  }

  function dayBlock(): HTMLElement[] {
    if (day.kind === 'none') return [];
    if (day.kind === 'message') return [el('div', day.text, 'margin-top:8px')];
    const { result, tz } = day;
    const out: HTMLElement[] = [el('div', 'This day', 'margin-top:10px;font-weight:600;border-top:1px solid #ddd;padding-top:6px')];
    if (result.best.length) {
      for (const b of result.best) {
        out.push(el('div', `${b.rank}. ${fmtPick(b.slot.start, tz)}`, 'margin-top:4px'));
        out.push(el('div', b.primary + (b.secondary ? ` · ${b.secondary}` : ''), 'color:#444;margin-left:14px'));
      }
    } else out.push(el('div', 'No good options on this day.', 'margin-top:4px'));
    out.push(el('div', `${result.kept.length} fit · ${result.hidden.length} hidden${day.outOfRange ? ` · ${day.outOfRange} beyond the 14 days checked` : ''}`, 'margin-top:6px;color:#444'));
    if (result.hidden.length) {
      const det = el('details', undefined, 'margin-top:4px');
      det.append(el('summary', 'Why some times are hidden'));
      for (const x of result.hidden) det.append(el('div', `${fmtPick(x.slot.start, tz)}: ${x.reason}`, 'color:#444'));
      out.push(det);
    }
    for (const w of result.warnings) out.push(el('div', w, 'margin-top:6px;color:#9a6700'));
    return out;
  }

  function draw() {
    if (!host.isConnected) document.documentElement.append(host);
    const head = el('div', 'Find My Time', 'font-weight:600;cursor:pointer');
    head.addEventListener('click', () => {
      collapsed = !collapsed;
      draw();
    });
    const children: HTMLElement[] = [head];
    if (!collapsed) {
      children.push(...scanBlock(), ...dayBlock());
      children.push(el('div', 'Suggestions only. You pick and book.', 'margin-top:8px;color:#666;font-size:12px'));
    }
    box.replaceChildren(...children);
  }

  return {
    setDay(s: DayState) {
      day = s;
      draw();
    },
    setScan(s: ScanState) {
      scan = s;
      draw();
    },
  };
}
