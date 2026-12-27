import { InjectionToken } from '@angular/core';

/** Texts of `@fmc/ui/auth` (G03); a new key is a compile error until the project translates it. */
export interface FmcAuthTexts {
  rulesLabel: string;
  /** `{min}` becomes the minimum length. */
  ruleMinLength: string;
  ruleUppercase: string;
  ruleLowercase: string;
  ruleDigit: string;
  ruleSpecial: string;
  ruleMet: string;
  ruleUnmet: string;
  /** Said after a requirement only the server can judge. */
  ruleUnchecked: string;
  /** Written under the list when it has a requirement only the server can judge. */
  uncheckedNote: string;

  changeTitle: string;
  changeIntro: string;
  currentPasswordLabel: string;
  newPasswordLabel: string;
  confirmPasswordLabel: string;
  changeSubmit: string;
  signOut: string;
  changed: string;

  currentRequired: string;
  newRequired: string;
  confirmRequired: string;
  mismatch: string;
  sameAsCurrent: string;
  /** At the head of the forced change while a field is in error. */
  checkFields: string;

  // The body of a 5xx is never shown: these are the only texts for it
  genericError: string;
  networkError: string;

  loginEmailLabel: string;
  loginUsernameLabel: string;
  recoveryEmailIntro: string;
  recoveryUsernameIntro: string;
  recoveryEmailSent: string;
  /** Never says whether the user exists or has an email. */
  recoveryUsernameSent: string;

  // Suggestions of the buttons of the forced change (U41)
  changeSubmitTip: string;
  signOutTip: string;
}

export const FMC_AUTH_TEXTS_EN: FmcAuthTexts = {
  rulesLabel: 'Password requirements',
  ruleMinLength: 'At least {min} characters',
  ruleUppercase: 'An uppercase letter',
  ruleLowercase: 'A lowercase letter',
  ruleDigit: 'A number',
  ruleSpecial: 'A special character (e.g. !?#$)',
  ruleMet: ': met',
  ruleUnmet: ': not met',
  ruleUnchecked: ': checked when you save',
  uncheckedNote: 'Requirements marked “i” are checked when you save.',

  changeTitle: 'Choose a new password',
  changeIntro: 'Your password was set by an administrator. Choose your own to continue.',
  currentPasswordLabel: 'Current password',
  newPasswordLabel: 'New password',
  confirmPasswordLabel: 'Confirm the new password',
  changeSubmit: 'Change password',
  signOut: 'Sign out',
  changed: 'Password changed. Sign in again with the new one.',

  currentRequired: 'Enter your current password.',
  newRequired: 'Enter a new password.',
  confirmRequired: 'Repeat the new password.',
  mismatch: 'The two passwords are different.',
  sameAsCurrent: 'The new password must be different from the current one.',
  checkFields: 'Check the highlighted fields.',

  genericError: 'Something went wrong. Try again.',
  networkError: 'The server cannot be reached. Check the connection and try again.',

  loginEmailLabel: 'Email',
  loginUsernameLabel: 'Username',
  recoveryEmailIntro: 'Enter your email: we will send you a link to choose a new password.',
  recoveryUsernameIntro:
    'Enter your username: if an email address is on file, we will send a link to choose a new password.',
  recoveryEmailSent: 'If the address is registered, you will receive an email shortly.',
  recoveryUsernameSent:
    'Request received. If you do not get an email, ask your administrator to reset your password.',
  changeSubmitTip: 'Saves your new password; then you sign in again with it.',
  signOutTip: 'Ends your session without changing the password.',
};

export const FMC_AUTH_TEXTS = new InjectionToken<FmcAuthTexts>('FMC_AUTH_TEXTS', {
  factory: () => FMC_AUTH_TEXTS_EN,
});
