import { InjectionToken } from '@angular/core';

/**
 * Testi delle finestre (`fmc-dialog`, `fmc-confirm-dialog`, `fmc-form-dialog`, `fmc-drawer`), con
 * il default in inglese. Il progetto li traduce fornendo il token `FMC_DIALOG_TEXTS` con un oggetto
 * completo; un input passato alla finestra (`closeLabel`, `confirmLabel`...) vince sul token.
 */
export interface FmcDialogTexts {
  /** Nome della X che chiude una finestra. */
  close: string;
  /** Pulsanti di una finestra di conferma. */
  confirm: string;
  cancel: string;
  /** «Chiudere senza salvare?» del form in finestra: titolo, messaggio e i due pulsanti. */
  discardTitle: string;
  discardMessage: string;
  discard: string;
  keep: string;
}

export const FMC_DIALOG_TEXTS_EN: FmcDialogTexts = {
  close: 'Close',
  confirm: 'Confirm',
  cancel: 'Cancel',
  discardTitle: 'Close without saving?',
  discardMessage: 'Unsaved changes will be lost.',
  discard: 'Close without saving',
  keep: 'Keep editing',
};

export const FMC_DIALOG_TEXTS = new InjectionToken<FmcDialogTexts>('FMC_DIALOG_TEXTS', {
  factory: () => FMC_DIALOG_TEXTS_EN,
});
