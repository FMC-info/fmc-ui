import { fmcNextYear, fmcYearAllowed, type FmcYearLimits } from '@fmc/ui/form';
import type { FmcPeriodValue } from '@fmc/ui/period-memory';

/** The same period for who reads a list: the month of a year does not count. */
export function samePeriod(a: FmcPeriodValue, b: FmcPeriodValue): boolean {
  if (a.mode !== b.mode) return false;
  if (a.mode === 'all') return true;
  return a.year === b.year && (a.mode === 'year' || a.month === b.month);
}

/**
 * The month or year before (`-1`) or after (`1`), inside the limits, or null. From a year outside
 * them (an address) the arrows only lead towards them.
 */
export function fmcStepPeriod(
  value: FmcPeriodValue,
  step: -1 | 1,
  years: FmcYearLimits | null | undefined,
): FmcPeriodValue | null {
  if (value.mode === 'all') return null;
  if (value.mode === 'year') {
    const year = fmcNextYear(years, value.year, step);
    return year === null ? null : { ...value, year };
  }
  const month = value.month + step;
  const year = month < 1 ? value.year - 1 : month > 12 ? value.year + 1 : value.year;
  if (fmcYearAllowed(years, year)) return { ...value, year, month: ((month + 11) % 12) + 1 };
  const next = fmcNextYear(years, value.year, step);
  return next === null ? null : { ...value, year: next, month: step > 0 ? 1 : 12 };
}
