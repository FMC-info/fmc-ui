import { InjectionToken } from '@angular/core';

/**
 * Testi di @fmc/ui/meta-form. Il default è in inglese e senza `$localize`: il progetto li traduce
 * fornendo il token `FMC_META_FORM_TEXTS` con un oggetto completo (un testo nuovo del pacchetto
 * diventa un errore di compilazione finché il progetto non lo traduce). I testi dei singoli campi
 * (obbligatorio, email, lunghezze...) sono di `FMC_FORM_TEXTS`. Segnaposto: `{size}` è il peso
 * massimo di un file, già scritto («5 MB»); `{label}` is the label of a list of rows, `{n}` the
 * number of a row and `{row}` its whole name (`rowTitle`).
 */
export interface FmcMetaFormTexts {
  /** Attesa dei metadati, per i lettori di schermo. */
  loading: string;
  /** I metadati non si sono caricati. */
  loadError: string;
  save: string;
  cancel: string;
  /** The message and the toast after a save, outside the management page. */
  saved: string;
  /** Messaggio generale quando il server ha rifiutato solo dei campi. */
  checkFields: string;
  /** Messaggio generale quando il server non dice altro. */
  saveError: string;
  /** Voce vuota di una select a cascata mentre si caricano le scelte, e quando non ce n'è nessuna. */
  loadingOptions: string;
  noOptions: string;
  /** Sotto una select a cascata le cui scelte non si sono caricate: il valore salvato resta com'è. */
  optionsLoadError: string;
  /** Finestra del `409` (`confirm_required`): titolo, testo se il server non dà `detail`, pulsanti. */
  confirmTitle: string;
  confirmMessage: string;
  confirmButton: string;
  close: string;
  /** Aiuto sotto un segreto già salvato (al massimo 40 caratteri, o va nel fumetto). */
  secretSaved: string;
  /** Limite di peso sotto il campo file. */
  fileLimit: string;
  /** Il campo degli orari non si è caricato (`@defer`). */
  hoursLoadError: string;
  /** Name of a row of a list (U33), for its title and for the general messages. */
  rowTitle: string;
  /** Button that adds a row (`addLabel` of the list replaces it), and its accessible name. */
  addRow: string;
  addRowLabel: string;
  /** Button that removes a row, and its accessible name. */
  removeRow: string;
  removeRowLabel: string;
  /** Announced after a row has been added or removed. */
  rowAdded: string;
  rowRemoved: string;
  /** Announced after a row has moved: `{row}` is its old name, `{n}` its new number. */
  rowMoved: string;
  /** Under a list that cannot be sent with a new file as it is: nothing is saved. */
  rowsWithFile: string;
  /** Under a list saved without knowing its new rows: it is not sent again. */
  rowsStale: string;
  // Suggestions of the buttons (U41): what each one does, never its name again
  saveTip: string;
  /** Of the submit button with a `submitLabel` of the host and no `submitTip`. */
  submitTip: string;
  cancelTip: string;
  /** With `{label}`, the label of the list. */
  addRowTip: string;
  /** With `{row}`, the whole name of the row. */
  removeRowTip: string;
  /** Of the two buttons of the `409` window, and of its X. */
  confirmButtonTip: string;
  confirmCancelTip: string;
  closeTip: string;
  /** Of the X of the message at the head. */
  dismissTip: string;
}

export const FMC_META_FORM_TEXTS_EN: FmcMetaFormTexts = {
  loading: 'Loading…',
  loadError: 'The form could not be loaded.',
  save: 'Save',
  cancel: 'Cancel',
  saved: 'Saved.',
  checkFields: 'Check the highlighted fields.',
  saveError: 'The form could not be saved.',
  loadingOptions: 'Loading…',
  noOptions: 'No options available',
  optionsLoadError: 'The options could not be loaded. The saved value is kept.',
  confirmTitle: 'Confirmation required',
  confirmMessage: 'Do you want to continue anyway?',
  confirmButton: 'Confirm',
  close: 'Close',
  secretSaved: 'Saved. Leave empty to keep it.',
  fileLimit: 'Maximum {size}.',
  hoursLoadError: 'The opening hours could not be loaded. Reload the page.',
  rowTitle: '{label}, row {n}',
  addRow: 'Add',
  addRowLabel: 'Add to {label}',
  removeRow: 'Remove',
  removeRowLabel: 'Remove {row}',
  rowAdded: '{row} added.',
  rowRemoved: '{row} removed.',
  rowMoved: '{row} moved to position {n}.',
  rowsWithFile: '{label} cannot be saved together with a file.',
  rowsStale: '{label}: saved. Reload the page to change these rows.',
  saveTip: 'Stores what you have written in the form.',
  submitTip: 'Sends what you have written in the form.',
  cancelTip: 'Leaves the form without storing what you have changed.',
  addRowTip: 'Puts an empty row at the end of {label}, to fill in.',
  removeRowTip: 'Takes {row} out of the form; it is deleted when you save.',
  confirmButtonTip: 'Saves anyway, despite what this window says.',
  confirmCancelTip: 'Goes back to the form without saving.',
  closeTip: 'Closes this window and goes back to the form.',
  dismissTip: 'Hides this message.',
};

export const FMC_META_FORM_TEXTS = new InjectionToken<FmcMetaFormTexts>('FMC_META_FORM_TEXTS', {
  factory: () => FMC_META_FORM_TEXTS_EN,
});
