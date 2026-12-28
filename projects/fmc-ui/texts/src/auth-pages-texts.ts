import { InjectionToken } from '@angular/core';

/** Texts of `@fmc/ui/auth-pages` (G03); a new key is a compile error until the project translates it. */
export interface FmcAuthPagesTexts {
  /** Heading of the sign-in card and title of the browser tab. */
  loginTitle: string;
  recoveryTitle: string;
  /** Title of the tab only: the heading of the forced change is in `FMC_AUTH_TEXTS`. */
  forcedChangeTitle: string;

  /** Label and placeholder of the password of the sign-in. */
  passwordLabel: string;
  loginSubmit: string;
  loginSubmitting: string;
  forgotPassword: string;
  recoverPassword: string;
  /** After a change of password, above the sign-in form. */
  passwordChanged: string;
  usernameRequired: string;
  emailRequired: string;
  passwordRequired: string;

  recoverySubmit: string;
  recoverySubmitting: string;
  backToLogin: string;

  // The body of a 5xx is never shown: these are the only texts for it
  checkFields: string;
  throttled: string;
  genericError: string;
  networkError: string;
  serverError: string;
  signOutFailed: string;
  /** Said while the login field is being read from the backend. */
  loading: string;
  /** In place of the form when that read fails, with the button to read again. */
  loginFieldFailed: string;
  retry: string;
  retryTip: string;

  // AU09: intro, privacy link, «and», cookie link, full stop
  legalIntro: string;
  legalAnd: string;
  privacyPolicy: string;
  cookiePolicy: string;

  /** The page of the link of the reset email: heading and title of the browser tab. */
  resetTitle: string;
  resetIntro: string;
  resetNewLabel: string;
  resetConfirmLabel: string;
  resetNewRequired: string;
  resetConfirmRequired: string;
  resetMismatch: string;
  resetSubmit: string;
  resetSubmitting: string;
  /** In place of the form with a link that is missing, used or expired. */
  resetInvalidLink: string;
  resetInvalidHint: string;
  resetAskAgain: string;

  // Suggestions of the buttons (U41)
  loginSubmitTip: string;
  recoverySubmitTip: string;
  resetSubmitTip: string;
}

export const FMC_AUTH_PAGES_TEXTS_EN: FmcAuthPagesTexts = {
  loginTitle: 'Log in',
  recoveryTitle: 'Password recovery',
  forcedChangeTitle: 'Password change',

  passwordLabel: 'Password',
  loginSubmit: 'Log in',
  loginSubmitting: 'Signing in…',
  forgotPassword: 'Forgot your password?',
  recoverPassword: 'Recover password',
  passwordChanged: 'Password changed: sign in with the new one.',
  usernameRequired: 'Enter your username.',
  emailRequired: 'Enter your email.',
  passwordRequired: 'Enter your password.',

  recoverySubmit: 'Send',
  recoverySubmitting: 'Sending…',
  backToLogin: '← Back to sign in',

  checkFields: 'Check the highlighted fields.',
  throttled: 'Too many attempts. For security, try again in a few minutes.',
  genericError: 'Something went wrong. Try again shortly.',
  networkError: 'The server cannot be reached. Check the connection and try again.',
  serverError: 'The server had a problem. Try again shortly; if it goes on, tell support.',
  signOutFailed: 'Sign out not completed, try again',
  loading: 'Loading…',
  loginFieldFailed: 'The form could not be loaded. Check the connection and try again.',
  retry: 'Try again',
  retryTip: 'Loads the form once more.',

  legalIntro: 'By signing in you accept the',
  legalAnd: 'and the',
  privacyPolicy: 'Privacy Policy',
  cookiePolicy: 'Cookie Policy',

  resetTitle: 'New password',
  resetIntro: 'Choose a new password for your account.',
  resetNewLabel: 'New password',
  resetConfirmLabel: 'Repeat the new password',
  resetNewRequired: 'Enter the new password.',
  resetConfirmRequired: 'Repeat the new password.',
  resetMismatch: 'The two passwords do not match.',
  resetSubmit: 'Set the new password',
  resetSubmitting: 'Saving…',
  resetInvalidLink: 'The link is not valid or has expired.',
  resetInvalidHint: 'This can happen if it has already been used or if the page has been reloaded.',
  resetAskAgain: 'Ask for a new one',

  loginSubmitTip: 'Checks the credentials and opens the application.',
  recoverySubmitTip: 'Asks for the link to choose a new password.',
  resetSubmitTip: 'Saves the chosen password in place of the old one.',
};

export const FMC_AUTH_PAGES_TEXTS = new InjectionToken<FmcAuthPagesTexts>('FMC_AUTH_PAGES_TEXTS', {
  factory: () => FMC_AUTH_PAGES_TEXTS_EN,
});
