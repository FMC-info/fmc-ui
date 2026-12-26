import { InjectionToken } from '@angular/core';

/** Texts of `@fmc/ui/users` (G03); `{name}` is the user's name and `{detail}` the server's refusal message. */
export interface FmcUsersTexts {
  /** Page title when the configuration gives none. */
  title: string;
  newLabel: string;
  /** Record name in the edit dialog title. */
  singular: string;
  /** Screen-reader text while the login field is being read. */
  waiting: string;

  emailColumn: string;
  noEmail: string;
  statusColumn: string;
  active: string;
  disabled: string;
  staffColumn: string;
  superuserColumn: string;
  lastLoginColumn: string;
  never: string;

  searchPlaceholder: string;
  statusAny: string;
  emailAny: string;
  emailWithout: string;
  emailWith: string;

  // Accessible names of the icon-only row buttons
  actionDisable: string;
  actionEnable: string;
  actionResetPassword: string;
  actionMfaReset: string;

  // UI65: reasons why an action is disabled
  reasonSuperuser: string;
  reasonSelfDisable: string;
  reasonSelfDelete: string;
  /** Points to the user's own password change. */
  reasonSelfReset: string;
  reasonSelfMfa: string;

  disableTitle: string;
  disableMessage: string;
  disableConfirm: string;
  disableDone: string;
  enableTitle: string;
  enableMessage: string;
  enableConfirm: string;
  enableDone: string;

  deleteTitle: string;
  deleteMessage: string;
  deleteConfirm: string;
  deleteDone: string;
  /** The user left traces: same dialog, offers to disable instead; with `{name}` and `{detail}`. */
  tracesTitle: string;
  tracesMessage: string;
  /** Same refusal for an already disabled user: nothing else to offer. */
  tracesDisabledMessage: string;

  resetTitle: string;
  resetMessage: string;
  resetConfirm: string;
  /** The user has an email and can recover alone: reset is the last resort (AU13). */
  resetLastResortTitle: string;
  resetLastResortMessage: string;
  resetLastResortConfirm: string;

  mfaResetTitle: string;
  mfaResetMessage: string;
  mfaResetConfirm: string;
  mfaResetDone: string;

  /** Delete, reset and a new email ask the password of who acts (fmc-django 0.7.3): label of the field. */
  ownPasswordLabel: string;
  /** Under the field when it is empty; a wrong password shows the server's message. */
  ownPasswordRequired: string;

  cancel: string;
  /** Shown when the server gives no reason. */
  genericError: string;

  passwordTitle: string;
  /** With `{name}`. */
  passwordIntro: string;
  passwordIntroNoName: string;
  passwordWarning: string;
  copy: string;
  copied: string;
  /** The password stays readable and selectable. */
  copyFailed: string;
  /** In a toast, when the page was left before the temporary password came back. */
  passwordLost: string;
  close: string;

  // Suggestions of the buttons (U41): what each one does, never its name again
  newTip: string;
  actionDisableTip: string;
  actionEnableTip: string;
  actionResetPasswordTip: string;
  actionMfaResetTip: string;
  disableConfirmTip: string;
  enableConfirmTip: string;
  deleteConfirmTip: string;
  resetConfirmTip: string;
  mfaResetConfirmTip: string;
  cancelTip: string;
  /** Of the X of a window and of «Close». */
  closeTip: string;
  copyTip: string;
}

export const FMC_USERS_TEXTS_EN: FmcUsersTexts = {
  title: 'Users',
  newLabel: 'New user',
  singular: 'user',
  waiting: 'Loading the users page…',

  emailColumn: 'Email',
  noEmail: 'No email',
  statusColumn: 'Status',
  active: 'Active',
  disabled: 'Disabled',
  staffColumn: 'Staff',
  superuserColumn: 'Superuser',
  lastLoginColumn: 'Last sign-in',
  never: 'Never',

  searchPlaceholder: 'Search users…',
  statusAny: 'Any status',
  emailAny: 'With or without email',
  emailWithout: 'Without email',
  emailWith: 'With email',

  actionDisable: 'Disable',
  actionEnable: 'Enable',
  actionResetPassword: 'Reset password',
  actionMfaReset: 'Unlock two-step verification',

  reasonSuperuser: 'Only a superuser can change a superuser.',
  reasonSelfDisable: 'You cannot disable your own account.',
  reasonSelfDelete: 'You cannot delete your own account.',
  reasonSelfReset: 'To change your own password, use the password change in your profile.',
  reasonSelfMfa: 'You cannot unlock your own two-step verification.',

  disableTitle: 'Disable {name}?',
  disableMessage: '{name} will no longer be able to sign in. You can enable the account again.',
  disableConfirm: 'Disable',
  disableDone: 'User disabled.',
  enableTitle: 'Enable {name}?',
  enableMessage: '{name} will be able to sign in again.',
  enableConfirm: 'Enable',
  enableDone: 'User enabled.',

  deleteTitle: 'Delete {name}?',
  deleteMessage: '{name} will be deleted. This cannot be undone.',
  deleteConfirm: 'Delete',
  deleteDone: 'User deleted.',
  tracesTitle: '{name} cannot be deleted',
  tracesMessage: '{detail} Disable {name} instead: the account will no longer be able to sign in.',
  tracesDisabledMessage: '{detail} {name} is already disabled, so there is nothing else to do.',

  resetTitle: 'Reset the password of {name}?',
  resetMessage:
    'The current password will stop working and every open session of {name} will be closed. A temporary password will be shown once.',
  resetConfirm: 'Reset password',
  resetLastResortTitle: 'Reset the password of {name}?',
  resetLastResortMessage:
    'Only as a last resort: {name} has an email and can recover the password alone. The current password will stop working, every open session will be closed and a temporary password will be shown once.',
  resetLastResortConfirm: 'Reset anyway',

  mfaResetTitle: 'Unlock two-step verification for {name}?',
  mfaResetMessage: '{name} will be able to set up two-step verification again.',
  mfaResetConfirm: 'Unlock',
  mfaResetDone: 'Two-step verification unlocked.',

  ownPasswordLabel: 'Your password, to confirm',
  ownPasswordRequired: 'Enter your password.',

  cancel: 'Cancel',
  genericError: 'The operation could not be completed.',

  passwordTitle: 'Temporary password',
  passwordIntro: 'Give this password to {name}. It must be changed at the first sign-in.',
  passwordIntroNoName: 'Give this password to the user. It must be changed at the first sign-in.',
  passwordWarning: 'It will not be shown again. Copy it now.',
  copy: 'Copy',
  copied: 'Copied to the clipboard.',
  copyFailed: 'The password could not be copied. Select it and copy it by hand.',
  passwordLost:
    'The temporary password could not be shown because the page was left: reset the password again.',
  close: 'Close',
  newTip: 'Opens an empty form to create an account.',
  actionDisableTip: 'Stops this account from signing in, after a confirmation.',
  actionEnableTip: 'Lets this account sign in again, after a confirmation.',
  actionResetPasswordTip: 'Gives this account a temporary password, after a confirmation.',
  actionMfaResetTip: 'Lets the person set up the second step again, after a confirmation.',
  disableConfirmTip: 'Closes the access of this account from now on.',
  enableConfirmTip: 'Opens the access of this account again.',
  deleteConfirmTip: 'Deletes the account for good: there is no way back.',
  resetConfirmTip: 'Replaces the password and shows the temporary one, once.',
  mfaResetConfirmTip: 'Removes the second step of this account now.',
  cancelTip: 'Leaves the account as it is and closes the window.',
  closeTip: 'Closes this window and goes back to the list.',
  copyTip: 'Puts the password on the clipboard, to paste it where you need.',
};

export const FMC_USERS_TEXTS = new InjectionToken<FmcUsersTexts>('FMC_USERS_TEXTS', {
  factory: () => FMC_USERS_TEXTS_EN,
});
