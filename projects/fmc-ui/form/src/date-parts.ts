/**
 * Mesi e anni per le select di fmc-date-field («solo anno», «solo mese») e per il pannello dei
 * mesi («anno e mese»). Funzioni pure: provate senza DOM.
 */

/** Anni prima e dopo quest'anno quando i metadati non danno minimo e massimo. */
export const FMC_DATE_YEARS_AROUND = 10;

/** How many years before and after this one can be chosen. */
export interface FmcYearSpan {
  before: number;
  after: number;
}

/** I dodici mesi nella lingua della pagina, con l'iniziale maiuscola («Gennaio», «January»). */
export function monthNames(locale: string, width: 'long' | 'short' = 'long'): string[] {
  const format = new Intl.DateTimeFormat(locale, { month: width });
  return Array.from({ length: 12 }, (_, i) => {
    const name = format.format(new Date(2026, i, 1, 12));
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  });
}

/** L'anno all'inizio di un valore («2026», «2026-03», «2026-03-15» o il numero 2026). */
export function yearOf(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null;
  const year = Number(String(value).slice(0, 4));
  return Number.isInteger(year) && year > 0 ? year : null;
}

/**
 * Anni da scegliere, dal più recente: da `min` a `max` dei metadati, altrimenti quest'anno ±10 o
 * gli anni di `span` (un lato mancante si prende da quest'anno).
 */
export function yearRange(
  min: string | number | null | undefined,
  max: string | number | null | undefined,
  now: Date = new Date(),
  span: FmcYearSpan = { before: FMC_DATE_YEARS_AROUND, after: FMC_DATE_YEARS_AROUND },
): number[] {
  const current = now.getFullYear();
  const from = yearOf(min) ?? current - span.before;
  const to = yearOf(max) ?? current + span.after;
  const years: number[] = [];
  for (let y = to; y >= from; y--) years.push(y);
  return years;
}

/** A limit as a month: «2026-03» or a whole date; a year alone takes its first or last month. */
function monthLimit(value: string | number | null | undefined, end: '01' | '12'): string | null {
  const year = yearOf(value);
  if (year == null) return null;
  const month = /^\d{4}-(\d{2})/.exec(String(value))?.[1] ?? end;
  return `${String(year).padStart(4, '0')}-${month}`;
}

/**
 * First and last month that can be chosen (U35): `min` and `max` win over the years around this
 * one. A limit beyond those years moves the other side with it, so the range is never empty.
 */
export function fmcMonthRange(
  min: string | number | null | undefined,
  max: string | number | null | undefined,
  span: FmcYearSpan,
  current: number,
): { min: string; max: string } {
  const from = monthLimit(min, '01');
  const to = monthLimit(max, '12');
  const first = Math.min(current, yearOf(to) ?? current) - span.before;
  const last = Math.max(current, yearOf(from) ?? current) + span.after;
  return { min: from ?? `${first}-01`, max: to ?? `${last}-12` };
}
