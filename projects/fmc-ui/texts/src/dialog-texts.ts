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
  // Suggestions of the buttons (U41): what each one does, never its name again
  /** Of the X of a window and of the drawer. */
  closeTip: string;
  confirmTip: string;
  cancelTip: string;
  discardTip: string;
  keepTip: string;
  leaveTip: string;
  stayTip: string;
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
  closeTip: 'Closes this window and goes back to the page.',
  confirmTip: 'Goes ahead with what this window asks.',
  cancelTip: 'Leaves everything as it is and closes the window.',
  discardTip: 'Closes the form and throws away what you have changed.',
  keepTip: 'Goes back to the form with your changes.',
  leaveTip: 'Changes page and throws away what you have written here.',
  stayTip: 'Keeps you here, with what you have written.',
};

export const FMC_DIALOG_TEXTS = new InjectionToken<FmcDialogTexts>('FMC_DIALOG_TEXTS', {
  factory: () => FMC_DIALOG_TEXTS_EN,
});
