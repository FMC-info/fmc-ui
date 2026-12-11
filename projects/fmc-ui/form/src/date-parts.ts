/**
 * Mesi e anni per i modi a select di fmc-date-field («solo anno», «anno e mese», «solo mese»).
 * Funzioni pure: provate senza DOM.
 */

/** Anni prima e dopo quest'anno quando i metadati non danno minimo e massimo. */
export const FMC_DATE_YEARS_AROUND = 10;

/** I dodici mesi nella lingua della pagina, con l'iniziale maiuscola («Gennaio», «January»). */
export function monthNames(locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, { month: 'long' });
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
 * Anni da scegliere, dal più recente: da `min` a `max` dei metadati, altrimenti quest'anno ±10
 * (un lato mancante si prende da quest'anno).
 */
export function yearRange(
  min: string | number | null | undefined,
  max: string | number | null | undefined,
  now: Date = new Date(),
): number[] {
  const current = now.getFullYear();
  const from = yearOf(min) ?? current - FMC_DATE_YEARS_AROUND;
  const to = yearOf(max) ?? current + FMC_DATE_YEARS_AROUND;
  const years: number[] = [];
  for (let y = to; y >= from; y--) years.push(y);
  return years;
}
