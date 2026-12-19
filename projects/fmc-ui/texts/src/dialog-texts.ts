import { InjectionToken } from '@angular/core';

/**
 * Testi delle finestre (`fmc-dialog`, `fmc-confirm-dialog`, `fmc-form-dialog`, `fmc-drawer`,
 * `fmc-unsaved-changes-dialog`), con il default in inglese. Il progetto li traduce fornendo il token `FMC_DIALOG_TEXTS` con un oggetto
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
  /** «Uscire senza salvare?» di `fmc-unsaved-changes-dialog`, al cambio di pagina (U29). */
  leaveTitle: string;
  leaveMessage: string;
  leave: string;
  stay: string;
}

export const FMC_DIALOG_TEXTS_EN: FmcDialogTexts = {
  close: 'Close',
  confirm: 'Confirm',
  cancel: 'Cancel',
  discardTitle: 'Close without saving?',
  discardMessage: 'Unsaved changes will be lost.',
  discard: 'Close without saving',
  keep: 'Keep editing',
  leaveTitle: 'Leave without saving?',
  leaveMessage: 'This page has unsaved changes: if you leave, they will be lost.',
  leave: 'Leave without saving',
  stay: 'Stay on the page',
};

export const FMC_DIALOG_TEXTS = new InjectionToken<FmcDialogTexts>('FMC_DIALOG_TEXTS', {
  factory: () => FMC_DIALOG_TEXTS_EN,
});
