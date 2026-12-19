import { InjectionToken } from '@angular/core';

/** An input passed to a dialog (`closeLabel`, `confirmLabel`...) wins over this token. */
export interface FmcDialogTexts {
  close: string;
  confirm: string;
  cancel: string;
  discardTitle: string;
  discardMessage: string;
  discard: string;
  keep: string;
  // U29: texts of `fmc-unsaved-changes-dialog`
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
