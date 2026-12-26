import {
  fmcFitPeriod,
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

/** `startMode` of the current month and year: where «Reset» goes. */
export function fmcStartPeriod(
  filter: Pick<FmcCrudFilter, 'modes' | 'startMode'>,
  today: string,
): FmcPeriodValue {
  const [year, month] = today.split('-').map(Number);
  return fmcFitPeriod({ mode: filter.startMode ?? 'month', year, month }, fmcPeriodModes(filter));
}

/**
 * What a filter opens with: the period of the address; with other filters from the address, `all`
 * where the filter has it, since an address says the whole of what it counts; else the remembered
 * period; else the start.
 */
export function fmcOpeningPeriod(
  filter: Pick<FmcCrudFilter, 'key' | 'yearKey' | 'modes' | 'startMode'>,
  initial: Readonly<Record<string, string>>,
  remembered: FmcPeriod | null,
  today: string,
): FmcPeriodValue {
  const modes = fmcPeriodModes(filter);
  const base = remembered ?? fmcStartPeriod(filter, today);
  const address = fmcPeriodFromParams({
    year: initial[fmcYearKey(filter)],
    month: initial[filter.key],
  });
  if (address) return fmcFitPeriod({ ...address, month: address.month ?? base.month }, modes);
  if (Object.keys(initial).length && modes.includes('all')) return { ...base, mode: 'all' };
  return fmcFitPeriod(base, modes);
}
