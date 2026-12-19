import { InjectionToken } from '@angular/core';

/** Mette i valori al posto dei segnaposto `{chiave}` di un testo. */
export function fmcTableFormat(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/**
 * Formati di date e importi, nella lingua della pagina (`LOCALE_ID`): il progetto che vuole altri
 * formati fornisce il token; una colonna può sempre usare i suoi (`dateFormat`, `digits`,
 * `currency`). I formati sono quelli di `formatDate` di Angular.
 */
// Formats, not texts: they stay here and not in `@fmc/ui/texts`
export interface FmcTableFormats {
  date: string;
  datetime: string;
  /** L'ora sotto la data nelle colonne `datetimestack`. */
  time: string;
  month: string;
  /** Codice ISO della valuta delle colonne `money`. */
  currency: string;
  /** Cifre delle colonne `number` quando la colonna non ne dà (`money` usa quelle della valuta). */
  digits: string;
}

export const FMC_TABLE_FORMATS_DEFAULT: FmcTableFormats = {
  date: 'dd/MM/yyyy',
  datetime: 'dd/MM/yyyy HH:mm',
  time: 'HH:mm',
  month: 'MMM yyyy',
  currency: 'EUR',
  digits: '1.0-2',
};

export const FMC_TABLE_FORMATS = new InjectionToken<FmcTableFormats>('FMC_TABLE_FORMATS', {
  factory: () => FMC_TABLE_FORMATS_DEFAULT,
});
