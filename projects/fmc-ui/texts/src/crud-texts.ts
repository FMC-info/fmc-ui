import { InjectionToken } from '@angular/core';
import { FMC_PAGINATOR_TEXTS_EN, type FmcPaginatorTexts } from './paginator-texts';

/** Same shape as `FMC_PAGINATOR_TEXTS`: a project can provide one object to both. */
export type FmcCrudPaginatorTexts = FmcPaginatorTexts;

/**
 * Testi di @fmc/ui/crud. Il default è in inglese e senza `$localize`: il progetto li traduce
 * fornendo il token `FMC_CRUD_TEXTS` con un oggetto completo (un testo nuovo del pacchetto diventa
 * un errore di compilazione finché il progetto non lo traduce). Segnaposto: `{singular}` è il nome
 * di un record (`singular` della configurazione), `{name}` il nome di quello scelto (o `{singular}`
 * se non ne ha), `{label}` l'etichetta di un filtro.
 */
// The page passes these texts to its parts; the parts' own tokens apply only outside the CRUD page
export interface FmcCrudTexts {
  /** Nome della barra dei filtri per i lettori di schermo; also the button of a collapsible bar. */
  filters: string;
  /** Suggestion of that button (U41). */
  filtersTip: string;
  /** How many filters are set, with `{count}`: said by the button and announced when it changes. */
  activeFilters: string;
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
  // Suggestions of the buttons (U41): what each one does, never its name again
  /** Of «New», when the configuration gives no `newTip`. */
  newTip: string;
  resetTip: string;
  retryTip: string;
  deleteConfirmTip: string;
  /** Of the button of a row action, when `confirm.confirmTip` is not given. */
  confirmTip: string;
  cancelTip: string;
  /** Of the X of a window. */
  closeTip: string;
  discardTip: string;
  keepTip: string;
  /** Of the X of the message at the head. */
  dismissTip: string;
  paginator: FmcCrudPaginatorTexts;
}

export const FMC_CRUD_TEXTS_EN: FmcCrudTexts = {
  filters: 'Filters',
  filtersTip: 'Shows or hides the fields that narrow the list.',
  activeFilters: 'Active filters: {count}',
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
  newTip: 'Opens an empty form to add an item to the list.',
  resetTip: 'Puts the filters back as they were when the page opened.',
  retryTip: 'Asks the server for the list again.',
  deleteConfirmTip: 'Deletes it for good: there is no way back.',
  confirmTip: 'Goes ahead with what this window asks.',
  cancelTip: 'Leaves everything as it is and closes the window.',
  closeTip: 'Closes this window and goes back to the list.',
  discardTip: 'Closes the form and throws away what you have changed.',
  keepTip: 'Goes back to the form with your changes.',
  dismissTip: 'Hides this message.',
  paginator: FMC_PAGINATOR_TEXTS_EN,
};

export const FMC_CRUD_TEXTS = new InjectionToken<FmcCrudTexts>('FMC_CRUD_TEXTS', {
  factory: () => FMC_CRUD_TEXTS_EN,
});
