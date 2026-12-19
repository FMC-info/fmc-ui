import { InjectionToken } from '@angular/core';
import { FMC_PAGINATOR_TEXTS_EN, type FmcPaginatorTexts } from './paginator-texts';

/** I testi del paginatore sotto la tabella: gli stessi di `FMC_PAGINATOR_TEXTS`, un progetto può fornire lo stesso oggetto a tutti e due. */
export type FmcCrudPaginatorTexts = FmcPaginatorTexts;

/**
 * Testi di @fmc/ui/crud. Il default è in inglese e senza `$localize`: il progetto li traduce
 * fornendo il token `FMC_CRUD_TEXTS` con un oggetto completo (un testo nuovo del pacchetto diventa
 * un errore di compilazione finché il progetto non lo traduce). Segnaposto: `{singular}` è il nome
 * di un record (`singular` della configurazione), `{name}` il nome di quello scelto (o `{singular}`
 * se non ne ha), `{label}` l'etichetta di un filtro. Questi testi li passa la pagina CRUD ai suoi
 * pezzi (tabella, form, finestre, paginatore); i token dei singoli componenti (`FMC_TABLE_TEXTS`,
 * `FMC_META_FORM_TEXTS`, `FMC_DIALOG_TEXTS`...) valgono per chi li usa fuori dalla pagina CRUD.
 */
export interface FmcCrudTexts {
  /** Nome della barra dei filtri per i lettori di schermo. */
  filters: string;
  /** Suggerimento di un filtro di testo senza `placeholder`. */
  search: string;
  /** Voce vuota di un filtro a scelta. */
  all: string;
  /** Estremi di un filtro `datetime-range`, con `{label}`. */
  rangeFrom: string;
  rangeTo: string;
  reset: string;
  /** Il motivo per cui «Reset» è spento (UI65). */
  resetDisabled: string;
  /** Pulsante e finestra di creazione quando la configurazione non dà `newLabel`. */
  new: string;
  /** Titolo della finestra di modifica e di dettaglio, con `{singular}`. */
  editTitle: string;
  viewTitle: string;
  /** Eliminazione: titolo (`{singular}`), messaggio (`{name}`) e pulsante. */
  deleteTitle: string;
  deleteMessage: string;
  delete: string;
  /** Pulsante di un'azione di riga con conferma, quando la configurazione non dà `confirmLabel`. */
  confirm: string;
  cancel: string;
  close: string;
  /** «Chiudere senza salvare?» del form in finestra (U05). */
  discardTitle: string;
  discardMessage: string;
  discard: string;
  keep: string;
  /** Toast d'esito. */
  saved: string;
  deleted: string;
  actionDone: string;
  /** Errori quando il server non spiega il motivo. */
  loadError: string;
  deleteError: string;
  actionError: string;
  downloadError: string;
  retry: string;
  /** Tabella vuota, quando la configurazione non dà `table.emptyText`. */
  empty: string;
  /** Nome del file scaricato se il server non lo dà. */
  downloadName: string;
  paginator: FmcCrudPaginatorTexts;
}

export const FMC_CRUD_TEXTS_EN: FmcCrudTexts = {
  filters: 'Filters',
  search: 'Search…',
  all: 'All',
  rangeFrom: '{label} (from)',
  rangeTo: '{label} (to)',
  reset: 'Reset',
  resetDisabled: 'There are no filters to reset.',
  new: 'New',
  editTitle: 'Edit {singular}',
  viewTitle: 'Details of {singular}',
  deleteTitle: 'Delete {singular}?',
  deleteMessage: '{name} will be deleted. This cannot be undone.',
  delete: 'Delete',
  confirm: 'Confirm',
  cancel: 'Cancel',
  close: 'Close',
  discardTitle: 'Close without saving?',
  discardMessage: 'Unsaved changes will be lost.',
  discard: 'Close without saving',
  keep: 'Keep editing',
  saved: 'Saved.',
  deleted: 'Deleted.',
  actionDone: 'Done.',
  loadError: 'The list could not be loaded.',
  deleteError: 'The item could not be deleted.',
  actionError: 'The operation could not be completed.',
  downloadError: 'The file could not be downloaded.',
  retry: 'Try again',
  empty: 'No items to show.',
  downloadName: 'download',
  paginator: FMC_PAGINATOR_TEXTS_EN,
};

export const FMC_CRUD_TEXTS = new InjectionToken<FmcCrudTexts>('FMC_CRUD_TEXTS', {
  factory: () => FMC_CRUD_TEXTS_EN,
});
