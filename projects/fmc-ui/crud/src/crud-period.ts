import {
  fmcFitPeriod,
  fmcNearestPeriod,
  fmcPeriodFromParams,
  type FmcPeriod,
  type FmcPeriodChoice,
  type FmcPeriodValue,
} from '@fmc/ui/period-memory';
import type { FmcCrudFilter } from './crud-types';

/**
 * The `period` filter as two query parameters. Pure: the page holds the value of the picker, these
 * say what it asks for and what it opens with.
 */

const DEFAULT_MODES: readonly FmcPeriodChoice[] = ['month', 'year'];

/** The parameter of the year; that of the month is `key`. */
export const fmcYearKey = (filter: Pick<FmcCrudFilter, 'yearKey'>): string =>
  filter.yearKey ?? 'year';

export const fmcPeriodModes = (filter: Pick<FmcCrudFilter, 'modes'>): readonly FmcPeriodChoice[] =>
  filter.modes ?? DEFAULT_MODES;

/** What the filter asks for: a month, a year alone, or nothing with `all`. */
export function fmcPeriodFilterValues(
  filter: Pick<FmcCrudFilter, 'key' | 'yearKey'>,
  period: FmcPeriodValue,
): Record<string, string> {
  return {
    [filter.key]: period.mode === 'month' ? String(period.month) : '',
    [fmcYearKey(filter)]: period.mode === 'all' ? '' : String(period.year),
  };
}

/**
 * `startMode` of the current month and year, or of the nearest that `years` allow: where «Reset»
 * goes.
 */
export function fmcStartPeriod(
  filter: Pick<FmcCrudFilter, 'modes' | 'startMode' | 'years'>,
  today: string,
): FmcPeriodValue {
  const [year, month] = today.split('-').map(Number);
  const start = fmcFitPeriod(
    { mode: filter.startMode ?? 'month', year, month },
    fmcPeriodModes(filter),
  );
  return fmcNearestPeriod(start, filter.years, today);
}

/**
 * What a filter opens with: the period of the address, also outside `years`; with other filters
 * from the address, `all` where the filter has it, since an address says the whole of what it
 * counts; else the remembered period, or the nearest that `years` allow; else the start.
 */
export function fmcOpeningPeriod(
  filter: Pick<FmcCrudFilter, 'key' | 'yearKey' | 'modes' | 'startMode' | 'years'>,
  initial: Readonly<Record<string, string>>,
  remembered: FmcPeriod | null,
  today: string,
): FmcPeriodValue {
  const modes = fmcPeriodModes(filter);
  const address = fmcPeriodFromParams({
    year: initial[fmcYearKey(filter)],
    month: initial[filter.key],
  });
  if (address) {
    const month = address.month ?? (remembered ?? fmcStartPeriod(filter, today)).month;
    return fmcFitPeriod({ ...address, month }, modes);
  }
  const base = remembered
    ? fmcNearestPeriod(remembered, filter.years, today)
    : fmcStartPeriod(filter, today);
  if (Object.keys(initial).length && modes.includes('all')) return { ...base, mode: 'all' };
  return fmcFitPeriod(base, modes);
}
