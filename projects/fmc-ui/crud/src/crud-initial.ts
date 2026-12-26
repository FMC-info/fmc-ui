import { fmcPeriodFromParams } from '@fmc/ui/period-memory';
import { fmcIsRangeFilter } from './crud-logic';
import { fmcYearKey } from './crud-period';
import type { FmcCrudFilter } from './crud-types';

/**
 * U42: the filters a list opens with, when they come from the address. Pure: no router. What is in
 * an address anyone can write, so only the declared filters count, with values a person could have
 * given by hand.
 */

type Params = Readonly<Record<string, unknown>>;

// A Map, so that a parameter named `constructor` is not a filter
function byKey(filters: readonly FmcCrudFilter[]): Map<string, FmcCrudFilter> {
  const map = new Map<string, FmcCrudFilter>();
  for (const filter of filters) {
    map.set(filter.key, filter);
    if (fmcIsRangeFilter(filter)) map.set(filter.keyTo!, filter);
    if (filter.type === 'period') map.set(fmcYearKey(filter), filter);
  }
  return map;
}

const present = (value: unknown) => value !== null && value !== undefined && value !== '';

/** Of a repeated parameter the last value, as the backend reads it. */
function single(value: unknown): unknown {
  return Array.isArray(value) ? [...value].reverse().find(present) : value;
}

const isText = (value: unknown): value is string | number | boolean =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

/**
 * The filters in an object of parameters (`ActivatedRoute.snapshot.queryParams`), by the keys of
 * the declared filters, both of a range and of a period; the other parameters are not looked at.
 */
export function fmcFiltersFromParams(
  params: Params | null | undefined,
  filters: readonly FmcCrudFilter[] | null | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of byKey(filters ?? []).keys()) {
    const value = params && Object.hasOwn(params, key) ? single(params[key]) : undefined;
    if (present(value) && isText(value)) out[key] = String(value);
  }
  return out;
}

function realDay(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return year > 0 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * The minute of a value, as the date field gives it: seconds are dropped, and a day alone is the
 * start of the day, or its end for the end of a range. Null when it is not one.
 */
function moment(text: string, end: boolean): string | null {
  const match = /^([^T]*)(?:T((?:[01]\d|2[0-3]):[0-5]\d)(?::[0-5]\d(?:\.\d+)?)?)?$/.exec(text);
  if (!match || !realDay(match[1])) return null;
  return `${match[1]}T${match[2] ?? (end ? '23:59' : '00:00')}`;
}

/** The value as the filter takes it, or null. */
function accepted(filter: FmcCrudFilter, key: string, value: string): string | null {
  switch (filter.type) {
    case 'date':
    case 'date-range':
      return realDay(value) ? value : null;
    case 'datetime-range':
      return moment(value, key === filter.keyTo);
    case 'select': {
      // Choices of an endpoint are not known yet: the server has the last word
      const known = filter.options
        ? filter.options.some((option) => String(option.value) === value)
        : !!filter.optionsPath;
      return known ? value : null;
    }
    default:
      return value;
  }
}

/** The values of `given` that are filters of the page, and the names of what is left out. */
export function fmcCleanFilters(
  given: Params | null | undefined,
  filters: readonly FmcCrudFilter[],
): { values: Record<string, string>; rejected: string[] } {
  const declared = byKey(filters);
  const values: Record<string, string> = {};
  const rejected: string[] = [];
  for (const [key, raw] of Object.entries(given ?? {})) {
    const value = single(raw);
    if (!present(value)) continue;
    const filter = declared.get(key);
    const taken = filter && isText(value) ? accepted(filter, key, String(value)) : null;
    if (taken === null) rejected.push(key);
    else values[key] = taken;
  }
  // A range the wrong way round is never asked, as one written by hand
  for (const { key, keyTo } of filters.filter(fmcIsRangeFilter)) {
    if (values[key] && values[keyTo!] && values[key] > values[keyTo!]) {
      delete values[key];
      delete values[keyTo!];
      rejected.push(key, keyTo!);
    }
  }
  // The two parameters of a period are one value, read by the rule of fmcPeriodFromParams
  for (const filter of filters.filter((f) => f.type === 'period')) {
    const keys = [filter.key, fmcYearKey(filter)];
    const [month, year] = keys.map((key) => single(given?.[key]));
    const period = fmcPeriodFromParams({ year, month });
    for (const key of keys) delete values[key];
    if (period) {
      values[keys[1]] = String(period.year);
      if (period.month) values[keys[0]] = String(period.month);
    } else {
      rejected.push(...keys.filter((key) => present(given?.[key]) && !rejected.includes(key)));
    }
  }
  return { values, rejected };
}

/**
 * What the filters open with. With nothing given, the defaults; otherwise what is given takes the
 * place of the defaults of all the declared filters: an address says the whole of what it counts.
 */
export function fmcOpeningFilters(
  filters: readonly FmcCrudFilter[],
  defaults: Readonly<Record<string, string>> | undefined,
  initial: Readonly<Record<string, string>>,
): Record<string, string> {
  if (!Object.keys(initial).length) return { ...defaults };
  const emptied: Record<string, string> = {};
  for (const key of byKey(filters).keys()) {
    if (defaults && key in defaults) emptied[key] = '';
  }
  return { ...defaults, ...emptied, ...initial };
}
