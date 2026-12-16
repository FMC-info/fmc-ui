import { InjectionToken } from '@angular/core';

/**
 * Testi di @fmc/ui/table. Il default è in inglese e senza `$localize`: il progetto li traduce
 * fornendo il token `FMC_TABLE_TEXTS` con un oggetto completo (un testo nuovo del pacchetto
 * diventa un errore di compilazione finché il progetto non lo traduce). Segnaposto: `{name}`
 * (nome della riga, o il suo numero) e `{label}` (etichetta di una colonna).
 */
export interface FmcTableTexts {
  /** Nome della tabella quando le opzioni non danno `label`. */
  table: string;
  /** Intestazioni solo per i lettori di schermo delle colonne di servizio. */
  actions: string;
  details: string;
  /** Pulsante che apre e chiude il dettaglio di una riga. */
  expand: string;
  selectAll: string;
  selectRow: string;
  view: string;
  copy: string;
  edit: string;
  delete: string;
  /** Pallino «?» dell'intestazione. */
  helpFor: string;
  /** Pulsante di ordinamento di un'intestazione (`sortable`). */
  sortBy: string;
  /** Colonne `badge` (vero/falso). */
  yes: string;
  no: string;
  /** Testo di un collegamento di download senza `linkLabel`. */
  open: string;
  empty: string;
  loading: string;
}

export const FMC_TABLE_TEXTS_EN: FmcTableTexts = {
  table: 'Table',
  actions: 'Actions',
  details: 'Details',
  expand: 'Show or hide details of row {name}',
  selectAll: 'Select all rows',
  selectRow: 'Select row {name}',
  view: 'View',
  copy: 'Copy',
  edit: 'Edit',
  delete: 'Delete',
  helpFor: 'More information: {label}',
  sortBy: 'Sort by {label}',
  yes: 'Yes',
  no: 'No',
  open: 'Open',
  empty: 'No items to show.',
  loading: 'Loading…',
};

export const FMC_TABLE_TEXTS = new InjectionToken<FmcTableTexts>('FMC_TABLE_TEXTS', {
  factory: () => FMC_TABLE_TEXTS_EN,
});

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
