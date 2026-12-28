import { InjectionToken } from '@angular/core';

/** Texts of `@fmc/ui/profile` (G03); a new key is a compile error until the project translates it. */
export interface FmcProfileTexts {
  /** Heading of the page. */
  title: string;
  /** Without the two-step section on the page, and with it. */
  subtitle: string;
  subtitleTwoStep: string;

  dataTitle: string;
  /** Under the data, by the login field: the page changes none of them (INV: the staff does). */
  dataHelpUsername: string;
  dataHelpEmail: string;

  changeTitle: string;
  currentPasswordLabel: string;
  newPasswordLabel: string;
  confirmPasswordLabel: string;
  changeHint: string;
  changeSubmit: string;
  changeSubmitTip: string;
  saving: string;

  currentRequired: string;
  newRequired: string;
  confirmRequired: string;
  mismatch: string;
  /** At the head while a field is in error. */
  checkFields: string;

  // The body of a 5xx is never shown: these are the only texts for it
  throttled: string;
  genericError: string;
  networkError: string;
  serverError: string;

  /** Toasts of a change that ends after the page was left. */
  changed: string;
  notChanged: string;
}

export const FMC_PROFILE_TEXTS_EN: FmcProfileTexts = {
  title: 'Profile',
  subtitle: 'Your sign-in details and your password',
  subtitleTwoStep: 'Your sign-in details, the password and two-step verification',

  dataTitle: 'Your details',
  dataHelpUsername:
    'You sign in with the username; the email, if there is one, only serves to recover the password. To change these details ask whoever manages the users.',
  dataHelpEmail:
    'You sign in with the email. To change these details ask whoever manages the users.',

  changeTitle: 'Change password',
  currentPasswordLabel: 'Current password',
  newPasswordLabel: 'New password',
  confirmPasswordLabel: 'Repeat the new password',
  changeHint: 'After the change you will have to sign in again with the new password.',
  changeSubmit: 'Change password',
  changeSubmitTip: 'Changes the password and lets you back in with the new one.',
  saving: 'Saving…',

  currentRequired: 'Enter the current password.',
  newRequired: 'Enter the new password.',
  confirmRequired: 'Repeat the new password.',
  mismatch: 'The two passwords do not match.',
  checkFields: 'Check the highlighted fields.',

  throttled: 'Too many attempts. For security, try again in a few minutes.',
  genericError: 'Something went wrong. Try again shortly.',
  networkError: 'The server cannot be reached. Check the connection and try again.',
  serverError: 'The server had a problem. Try again shortly; if it goes on, tell support.',

  changed: 'Password changed: sign in again with the new one.',
  notChanged: 'Password not changed.',
};

export const FMC_PROFILE_TEXTS = new InjectionToken<FmcProfileTexts>('FMC_PROFILE_TEXTS', {
  factory: () => FMC_PROFILE_TEXTS_EN,
});
