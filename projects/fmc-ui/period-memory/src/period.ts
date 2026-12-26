import { fmcYearAllowed, fmcYearBounds, fmcNextYear, type FmcYearLimits } from './year-limits';

/** What a period counts by. */
export type FmcPeriodMode = 'month' | 'year';

/** A mode of the period picker: `all` is no filter of period. */
export type FmcPeriodChoice = FmcPeriodMode | 'all';

/** A period as it is remembered: `month` (1-12) stays also in the `year` mode. */
export interface FmcPeriod {
  mode: FmcPeriodMode;
  year: number;
  month: number;
}

/** What the picker holds: in `all`, `year` and `month` are where «Month» and «Year» go back to. */
export interface FmcPeriodValue {
  mode: FmcPeriodChoice;
  year: number;
  month: number;
}

/** What an address says: a year alone is the whole year, with no month. */
export interface FmcPeriodAddress {
  mode: FmcPeriodMode;
  year: number;
  month?: number;
}

/** The query parameters of a period. */
export interface FmcPeriodQuery {
  year?: number;
  month?: number;
}

const isYear = (year: unknown): year is number =>
  Number.isInteger(year) && (year as number) >= 1000 && (year as number) <= 9999;

const isMonth = (month: unknown): month is number =>
  Number.isInteger(month) && (month as number) >= 1 && (month as number) <= 12;

/** A whole and possible period, or null: what a storage holds anyone can have written. */
export function fmcReadPeriod(value: unknown): FmcPeriod | null {
  const { mode, year, month } = (value ?? {}) as Partial<FmcPeriod>;
  if (mode !== 'month' && mode !== 'year') return null;
  return isYear(year) && isMonth(month) ? { mode, year, month } : null;
}

/** The value in a mode the page has: «month» before «year» when its own mode is not one. */
export function fmcFitPeriod(
  value: FmcPeriodValue,
  modes: readonly FmcPeriodChoice[],
): FmcPeriodValue {
  if (modes.includes(value.mode)) return value;
  const order: readonly FmcPeriodChoice[] = ['month', 'year', 'all'];
  return { ...value, mode: order.find((mode) => modes.includes(mode)) ?? 'month' };
}

/**
 * The allowed period nearest to `period`, for one that is only remembered or a start: the current
 * month when that is the nearest to a year too far ahead, else the last or first month of the
 * nearest year. A period inside the limits is returned as it is.
 */
export function fmcNearestPeriod<P extends FmcPeriodValue>(
  period: P,
  years: FmcYearLimits | null | undefined,
  today: string,
): P {
  if (fmcYearAllowed(years, period.year)) return period;
  const { min, max } = fmcYearBounds(years);
  const near = [
    fmcNextYear(years, period.year, -1),
    fmcNextYear(years, period.year, 1),
    period.year < min ? min : max,
  ].filter((year): year is number => year !== null && fmcYearAllowed(years, year));
  const year = near.sort((a, b) => Math.abs(a - period.year) - Math.abs(b - period.year))[0];
  if (year === undefined) return period;
  const [currentYear, currentMonth] = today.split('-').map(Number);
  const ahead = period.year > year;
  const month = ahead && year === currentYear ? currentMonth : ahead ? 12 : 1;
  return { ...period, year, month };
}

// Of a repeated parameter the last value given, as the backend reads it
function parameter(params: Readonly<Record<string, unknown>>, name: string): string {
  if (!Object.hasOwn(params, name)) return '';
  const value = params[name];
  const last = Array.isArray(value)
    ? [...value].reverse().find((v) => v !== null && v !== undefined && v !== '')
    : value;
  return typeof last === 'string' || typeof last === 'number' ? String(last) : '';
}

/**
 * The period of an address (`ActivatedRoute.snapshot.queryParams`): `year` with `month` from 1 to 12
 * is a month, `year` with `month=0` or without it the whole year. Null without a year of four
 * digits, or with a month that is none.
 */
export function fmcPeriodFromParams(
  params: Readonly<Record<string, unknown>> | null | undefined,
): FmcPeriodAddress | null {
  if (!params) return null;
  const year = parameter(params, 'year');
  const month = parameter(params, 'month');
  if (!/^\d{4}$/.test(year) || !isYear(Number(year))) return null;
  if (month === '' || month === '0') return { mode: 'year', year: Number(year) };
  if (!/^\d{1,2}$/.test(month) || !isMonth(Number(month))) return null;
  return { mode: 'month', year: Number(year), month: Number(month) };
}

/** `year` and `month` for an address or a request: no `month` for a year, nothing for `all`. */
export function fmcPeriodParams(period: FmcPeriodValue): FmcPeriodQuery {
  if (period.mode === 'all') return {};
  if (period.mode === 'year') return { year: period.year };
  return { year: period.year, month: period.month };
}
