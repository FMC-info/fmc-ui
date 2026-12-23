/**
 * Text and calendar logic of the date fields (U31): pure, no DOM. A day is always the string
 * «YYYY-MM-DD»; arithmetic goes through UTC, so no time zone can move it to the day before.
 */

export type FmcDatePart = 'day' | 'month' | 'year';

/** The numeric date of a language: in which order, and with what between the parts. */
export interface FmcDatePattern {
  order: readonly FmcDatePart[];
  separator: string;
}

/** What a written text is: a day, or why it is not one. */
export type FmcDateText =
  { kind: 'empty' | 'incomplete' | 'short-year' | 'no-such-date' } | { kind: 'valid'; iso: string };

/** The same for a date and time: also a day still without its time, or with a time there is not. */
export type FmcDateTimeText = FmcDateText | { kind: 'no-time' | 'no-such-time'; day: string };

const MIN_DAY = '0001-01-01';
const MAX_DAY = '9999-12-31';

// Marks some languages put around the separators: invisible, and not written by a person
const BIDI = /[\u200e\u200f\u061c]/g;

/** A date and time that says its zone (`…Z`, `…+02:00`): its day and hour are not the local ones. */
export const FMC_ZONED_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?\s*(Z|[+-]\d{2}(:?\d{2})?)$/i;

const pad = (n: number, length = 2) => String(n).padStart(length, '0');

const iso = (year: number, month: number, day: number) =>
  `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

function parts(day: string): [number, number, number] {
  const [year, month, date] = day.split('-').map(Number);
  return [year, month, date];
}

// setUTCFullYear, unlike Date.UTC, does not read years under 100 as 19xx
function utc(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

const toDate = (day: string) => utc(...parts(day));

export function fmcDatePattern(locale: string): FmcDatePattern {
  const found = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    calendar: 'gregory',
    numberingSystem: 'latn',
    timeZone: 'UTC',
  } as Intl.DateTimeFormatOptions).formatToParts(utc(2026, 11, 22));
  const order: FmcDatePart[] = [];
  let separator = '';
  for (const { type, value } of found) {
    if (type === 'day' || type === 'month' || type === 'year') order.push(type);
    else if (type === 'literal' && order.length === 1) separator = value.replace(BIDI, '').trim();
  }
  return { order, separator: separator || '/' };
}

export function fmcDaysInMonth(year: number, month: number): number {
  return utc(year, month + 1, 0).getUTCDate();
}

/** The day of a value: an ISO date, also followed by a time; else null. */
export function fmcDayPart(value: unknown): string | null {
  const match = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})(?:$|[T ])/.exec(value) : null;
  return match ? match[1] : null;
}

/** The text a field shows for a value; '' when it is not an ISO date. */
export function fmcWriteDate(value: string | null | undefined, pattern: FmcDatePattern): string {
  const day = fmcDayPart(value);
  if (!day) return '';
  const [year, month, date] = day.split('-');
  const written = { year, month, day: date };
  return pattern.order.map((part) => written[part]).join(pattern.separator);
}

function check(year: number, month: number, day: number): FmcDateText {
  const exists =
    year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= fmcDaysInMonth(year, month);
  return exists ? { kind: 'valid', iso: iso(year, month, day) } : { kind: 'no-such-date' };
}

/**
 * Reads what a person writes: `/ . -` or spaces between the parts, one or two digits for day and
 * month, four for the year (two are refused: the century is not guessed), eight digits in a row in
 * the order of the language, or a pasted ISO date; not one with a zone.
 */
export function fmcReadDate(text: string, pattern: FmcDatePattern): FmcDateText {
  const trimmed = text.replace(BIDI, '').trim();
  if (FMC_ZONED_DATE_TIME.test(trimmed)) return { kind: 'incomplete' };
  const clean = trimmed.replace(/^(\d{4}-\d{2}-\d{2})T.*$/, '$1');
  if (!clean) return { kind: 'empty' };
  let tokens = clean.split(/[\s./-]+/).filter(Boolean);
  if (tokens.some((token) => !/^\d+$/.test(token))) return { kind: 'incomplete' };
  let order = pattern.order;
  if (tokens.length === 1) {
    const [digits] = tokens;
    // Day, month and two digits of the year
    if (digits.length === 6) return { kind: 'short-year' };
    if (digits.length !== 8) return { kind: 'incomplete' };
    let from = 0;
    tokens = order.map((part) => digits.slice(from, (from += part === 'year' ? 4 : 2)));
  }
  if (tokens.length !== 3) return { kind: 'incomplete' };
  // Four digits first can only be a year, in any language
  if (tokens[0].length === 4) order = ['year', 'month', 'day'];
  const written = { day: '', month: '', year: '' };
  order.forEach((part, index) => (written[part] = tokens[index]));
  if (written.day.length > 2 || written.month.length > 2) return { kind: 'incomplete' };
  if (written.year.length === 2) return { kind: 'short-year' };
  if (written.year.length !== 4) return { kind: 'incomplete' };
  return check(Number(written.year), Number(written.month), Number(written.day));
}

/** The month of a value («2026-03», also followed by the day); else null. */
export function fmcMonthPart(value: unknown): string | null {
  const match = typeof value === 'string' ? /^(\d{4}-\d{2})(?:$|-)/.exec(value) : null;
  return match ? match[1] : null;
}

/** The time of an ISO date and time, «HH:mm»; else null. */
export function fmcTimePart(value: unknown): string | null {
  const match =
    typeof value === 'string' ? /^\d{4}-\d{2}-\d{2}[T ](\d{2}:\d{2})/.exec(value) : null;
  return match ? match[1] : null;
}

/** «mm/yyyy», in the order and with the separator of the language. */
export function fmcWriteMonth(value: string | null | undefined, pattern: FmcDatePattern): string {
  const month = fmcMonthPart(value);
  if (!month) return '';
  const [year, number] = month.split('-');
  const written: Partial<Record<FmcDatePart, string>> = { year, month: number };
  return pattern.order
    .map((part) => written[part])
    .filter(Boolean)
    .join(pattern.separator);
}

/** The day, and the time after a space when the value has one. */
export function fmcWriteDateTime(
  value: string | null | undefined,
  pattern: FmcDatePattern,
): string {
  const day = fmcWriteDate(value, pattern);
  const time = fmcTimePart(value);
  return day && time ? `${day} ${time}` : day;
}

/**
 * Reads a month: `3/2026` in the order of the language, a year of four digits first in any, six
 * digits in a row, or a pasted ISO date (without a zone). Two digits of the year are refused, as in
 * a date.
 */
export function fmcReadMonth(text: string, pattern: FmcDatePattern): FmcDateText {
  const trimmed = text.replace(BIDI, '').trim();
  if (FMC_ZONED_DATE_TIME.test(trimmed)) return { kind: 'incomplete' };
  const clean = trimmed.replace(/^(\d{4}-\d{2})-\d{2}(T.*)?$/, '$1');
  if (!clean) return { kind: 'empty' };
  let tokens = clean.split(/[\s./-]+/).filter(Boolean);
  if (tokens.some((token) => !/^\d+$/.test(token))) return { kind: 'incomplete' };
  let order = pattern.order.filter((part) => part !== 'day');
  if (tokens.length === 1) {
    const [digits] = tokens;
    // Month and two digits of the year
    if (digits.length === 4) return { kind: 'short-year' };
    if (digits.length !== 6) return { kind: 'incomplete' };
    let from = 0;
    tokens = order.map((part) => digits.slice(from, (from += part === 'year' ? 4 : 2)));
  }
  if (tokens.length !== 2) return { kind: 'incomplete' };
  if (tokens[0].length === 4) order = ['year', 'month'];
  const year = tokens[order.indexOf('year')];
  const month = tokens[order.indexOf('month')];
  if (month.length > 2) return { kind: 'incomplete' };
  if (year.length === 2) return { kind: 'short-year' };
  if (year.length !== 4) return { kind: 'incomplete' };
  const number = Number(month);
  return Number(year) >= 1 && number >= 1 && number <= 12
    ? { kind: 'valid', iso: `${year}-${pad(number)}` }
    : { kind: 'no-such-date' };
}

// A day, a space, then hours of one or two digits and two of minutes
const DAY_AND_TIME = /^(.*\S)\s+(\d{1,2})[:.](\d{2})$/;
const ISO_DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;
// Twelve digits in a row: the eight of the day, then hours and minutes
const DIGITS = /^(\d{8})(\d{2})(\d{2})$/;

/**
 * Reads a day and its time, 24 hours in every language. A day alone, or with a half written time,
 * is `no-time`: a time is never made up. Seconds of a pasted ISO are dropped; one with a zone is
 * refused, as its hour would be taken for the local one.
 */
export function fmcReadDateTime(text: string, pattern: FmcDatePattern): FmcDateTimeText {
  const clean = text.replace(BIDI, '').trim();
  if (!clean) return { kind: 'empty' };
  if (FMC_ZONED_DATE_TIME.test(clean)) return { kind: 'incomplete' };
  const match = ISO_DATE_TIME.exec(clean) ?? DIGITS.exec(clean) ?? DAY_AND_TIME.exec(clean);
  if (match) {
    const [, written, hour, minute] = match;
    const date = fmcReadDate(written, pattern);
    if (date.kind !== 'valid') return date;
    if (Number(hour) > 23 || Number(minute) > 59) return { kind: 'no-such-time', day: date.iso };
    return { kind: 'valid', iso: `${date.iso}T${pad(Number(hour))}:${minute}` };
  }
  const date = fmcReadDate(clean, pattern);
  if (date.kind === 'valid') return { kind: 'no-time', day: date.iso };
  // The day is whole and what follows is not a time yet
  const head = /^(.*\S)\s+\S+$/.exec(clean);
  const before = head ? fmcReadDate(head[1], pattern) : null;
  return before?.kind === 'valid' ? { kind: 'no-time', day: before.iso } : date;
}

/**
 * A value outside `min` and `max`, as the error of the control. ISO texts compare as they are; a
 * limit of a date alone takes the whole day, also for a value with a time.
 */
export function fmcLimitError(
  value: string | null,
  min: string | null,
  max: string | null,
): { minDate: { min: string } } | { maxDate: { max: string } } | null {
  if (!value) return null;
  const cut = (bound: string) => (bound.includes('T') ? value : value.slice(0, 10));
  if (min && cut(min) < min) return { minDate: { min } };
  if (max && cut(max) > max) return { maxDate: { max } };
  return null;
}

/** The local day of an instant: what the person at this browser calls that day. */
export function fmcDayOf(date: Date): string {
  return iso(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function fromDate(date: Date): string {
  const year = date.getUTCFullYear();
  if (year < 1) return MIN_DAY;
  if (year > 9999) return MAX_DAY;
  return iso(year, date.getUTCMonth() + 1, date.getUTCDate());
}

export function fmcAddDays(day: string, days: number): string {
  const [year, month, date] = parts(day);
  return fromDate(utc(year, month, date + days));
}

/** The same day some months later or before, or the last one of that month (31 → 28). */
export function fmcAddMonths(day: string, months: number): string {
  const [year, month, date] = parts(day);
  const first = utc(year, month + months, 1);
  const last = fmcDaysInMonth(first.getUTCFullYear(), first.getUTCMonth() + 1);
  first.setUTCDate(Math.min(date, last));
  return fromDate(first);
}

/** The day itself, or the nearest one inside the limits. */
export function fmcClampDay(day: string, min: string | null, max: string | null): string {
  if (min && day < min) return min;
  if (max && day > max) return max;
  return day;
}

/** ISO 8601 numbering: 1 is Monday, 7 is Sunday. */
export function fmcWeekday(day: string): number {
  return toDate(day).getUTCDay() || 7;
}

// Regions whose week starts on Sunday, for a browser that does not tell (Firefox)
const SUNDAY_REGIONS = new Set(
  (
    'AG AS AU BD BR BS BT BW BZ CA CN CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO ' +
    'MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW'
  ).split(' '),
);

interface WeekInfoLocale extends Intl.Locale {
  getWeekInfo?: () => { firstDay: number };
  weekInfo?: { firstDay: number };
}

/** First day of the week of a language (1 Monday … 7 Sunday); Italian always starts on Monday. */
export function fmcFirstWeekday(locale: string): number {
  try {
    const info = new Intl.Locale(locale) as WeekInfoLocale;
    if (info.language === 'it') return 1;
    const first = (info.getWeekInfo?.() ?? info.weekInfo)?.firstDay;
    if (first) return first;
    return SUNDAY_REGIONS.has(info.maximize().region ?? '') ? 7 : 1;
  } catch {
    return 1;
  }
}

/** The weeks of a month, seven places each; null where the day belongs to a month beside. */
export function fmcMonthWeeks(
  year: number,
  month: number,
  firstWeekday: number,
): (string | null)[][] {
  const lead = (fmcWeekday(iso(year, month, 1)) - firstWeekday + 7) % 7;
  const days = fmcDaysInMonth(year, month);
  return Array.from({ length: Math.ceil((lead + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = week * 7 + column - lead + 1;
      return day >= 1 && day <= days ? iso(year, month, day) : null;
    }),
  );
}

function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    calendar: 'gregory',
    timeZone: 'UTC',
  } as Intl.DateTimeFormatOptions);
}

/** Column headers of the calendar, starting from the first day of the week. */
export function fmcWeekdayNames(
  locale: string,
  firstWeekday: number,
): { short: string; long: string }[] {
  const short = formatter(locale, { weekday: 'short' });
  const long = formatter(locale, { weekday: 'long' });
  return Array.from({ length: 7 }, (_, index) => {
    // 1 January 2024 was a Monday
    const day = utc(2024, 1, firstWeekday + index);
    return { short: short.format(day), long: long.format(day) };
  });
}

/** Month and year, capitalized («Marzo 2026»). */
export function fmcMonthTitle(locale: string, day: string): string {
  const title = formatter(locale, { month: 'long', year: 'numeric' }).format(toDate(day));
  return title.charAt(0).toLocaleUpperCase(locale) + title.slice(1);
}

/** A day in words, with its weekday, for an accessible name. */
export function fmcFullDate(locale: string, day: string): string {
  return formatter(locale, { dateStyle: 'full' }).format(toDate(day));
}
