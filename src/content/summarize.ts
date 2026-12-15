// Turns an engine result into the plain summary the panels show.
import type { RankResult } from '../engine';
import { localParts } from '../engine/time';
import type { ScanSummary } from '../shared/scan-types';

export function summarize(r: RankResult, userTz: string, pageTz: string, datesChecked: number, datesFailed: number): ScanSummary {
  return {
    picks: r.best.map((b) => ({
      rank: b.rank ?? 0,
      start: b.slot.start,
      end: b.slot.end,
      date: localParts(b.slot.start, pageTz).date,
      primary: b.primary,
      ...(b.secondary ? { secondary: b.secondary } : {}),
    })),
    keptCount: r.kept.length,
    hidden: r.hidden.map((h) => ({ start: h.slot.start, reason: h.reason })),
    warnings: r.warnings,
    tz: userTz,
    datesChecked,
    datesFailed,
  };
}
