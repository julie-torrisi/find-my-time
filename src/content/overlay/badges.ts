// VerdictBadge layer: one closed Shadow DOM host drawn over the booking page.
// Badges sit beside each time button (never over its text) and never forward clicks to the page.
import tokens from '../../../design/find-my-time-tokens.css?raw';
import css from './badges.css?raw';
import type { VerdictState } from '../../engine/types';

export interface BadgeSpec {
  el: HTMLElement; // the page's time button
  start: number;
  state: VerdictState;
  rank?: number; // 1–3 for best
  reason?: string;
}

const LABEL: Record<VerdictState, string> = { best: 'Best', fits: 'Fits', tight: 'Tight', hidden: 'Hidden' };
const GAP = 8; // = --fmt-space-2, used for placement math only
const TIP_DELAY = 150; // spec: tooltip appears after 150ms

export function createBadgeLayer() {
  const host = document.createElement('div');
  host.setAttribute('data-find-my-time', '');
  host.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = tokens.replace(/:root/g, ':host') + css;
  const layer = document.createElement('div');
  layer.className = 'layer';
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  tip.id = 'fmt-tip';
  root.append(style, layer, tip);

  let items: { spec: BadgeSpec; node: HTMLButtonElement }[] = [];
  let tipTimer: ReturnType<typeof setTimeout> | undefined;

  function place() {
    const vw = document.documentElement.clientWidth;
    for (const { spec, node } of items) {
      const r = spec.el.getBoundingClientRect();
      if (!r.width || !spec.el.isConnected) {
        node.style.display = 'none';
        continue;
      }
      node.style.display = '';
      const w = node.offsetWidth;
      // After the button when there's room; otherwise inside its right end, clear of the centered text.
      const outside = r.right + GAP + w <= vw - GAP;
      const left = outside ? r.right + GAP : r.right - GAP - w;
      node.style.left = `${left + scrollX}px`;
      node.style.top = `${r.top + scrollY + (r.height - node.offsetHeight) / 2}px`;
    }
  }

  function showTip(node: HTMLElement, text?: string) {
    clearTimeout(tipTimer);
    if (!text) return;
    tipTimer = setTimeout(() => {
      tip.textContent = text;
      const b = node.getBoundingClientRect();
      tip.style.left = `${b.left + scrollX}px`;
      tip.style.top = `${b.bottom + scrollY + 4}px`;
      tip.classList.add('show');
    }, TIP_DELAY);
  }
  function hideTip() {
    clearTimeout(tipTimer);
    tip.classList.remove('show');
  }

  let raf = 0;
  const schedule = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(place);
  };
  addEventListener('scroll', schedule, { capture: true, passive: true });
  addEventListener('resize', schedule, { passive: true });

  return {
    render(specs: BadgeSpec[]) {
      if (!host.isConnected) document.documentElement.append(host);
      hideTip();
      const keyOf = (s: BadgeSpec) => `${s.start}|${s.state}|${s.rank ?? ''}`;
      const known = new Map(items.map((i) => [keyOf(i.spec), i.node]));
      items = specs.map((spec, i) => {
        let node = known.get(keyOf(spec));
        if (!node) {
          node = document.createElement('button');
          node.type = 'button';
          node.className = 'badge';
          node.dataset.v = spec.state;
          node.style.setProperty('--i', String(Math.min(i, 5)));
          const mark = document.createElement('span');
          mark.setAttribute('aria-hidden', 'true');
          if (spec.state === 'best') {
            mark.className = 'num';
            mark.textContent = String(spec.rank ?? '');
          } else mark.className = 'dot';
          const label = document.createElement('span');
          label.textContent = spec.state === 'best' ? `${LABEL.best} ${spec.rank ?? ''}`.trim() : LABEL[spec.state];
          node.append(mark, label);
          node.addEventListener('click', (e) => e.stopPropagation());
        }
        const n = node;
        n.onmouseenter = n.onfocus = () => showTip(n, spec.reason);
        n.onmouseleave = n.onblur = hideTip;
        n.setAttribute('aria-label', `${spec.state === 'best' ? `Best ${spec.rank}` : LABEL[spec.state]}${spec.reason ? `: ${spec.reason}` : ''}`);
        return { spec, node: n };
      });
      layer.replaceChildren(...items.map((i) => i.node));
      place();
    },
    pulse(start: number) {
      const it = items.find((i) => i.spec.start === start);
      if (!it) return false;
      it.spec.el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      it.node.classList.remove('pulse');
      void it.node.offsetWidth; // restart the animation
      it.node.classList.add('pulse');
      setTimeout(schedule, 400);
      return true;
    },
    clear() {
      items = [];
      layer.replaceChildren();
      hideTip();
    },
  };
}
