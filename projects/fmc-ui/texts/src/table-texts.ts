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
  // Suggestions of the buttons (U41): what each one does, never its name again
  viewTip: string;
  copyTip: string;
  editTip: string;
  deleteTip: string;
  expandTip: string;
  /** Of the sort button of a header, with `{label}`. */
  sortTip: string;
  /** Of the buttons of the `download` and `downloads` columns. */
  downloadTip: string;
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
  viewTip: 'Opens this item to read all its data.',
  copyTip: 'Starts a new item from the data of this one.',
  editTip: 'Opens this item to change its data.',
  deleteTip: 'Removes this item from the list for good.',
  expandTip: 'Opens or closes the rest of the information of this row.',
  sortTip: 'Orders the rows by {label}; press again to reverse the order or to remove it.',
  downloadTip: 'Saves this file on your device.',
};

export const FMC_TABLE_TEXTS = new InjectionToken<FmcTableTexts>('FMC_TABLE_TEXTS', {
  factory: () => FMC_TABLE_TEXTS_EN,
});
