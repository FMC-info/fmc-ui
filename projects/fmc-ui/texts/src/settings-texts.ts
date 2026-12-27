import { InjectionToken } from '@angular/core';

export interface FmcAppSettingsTexts {
  loading: string;
  loadError: string;
  mailTitle: string;
  host: string;
  port: string;
  username: string;
  password: string;
  passwordSet: string;
  passwordNotSet: string;
  useTls: string;
  useSsl: string;
  fromEmail: string;
  simulateSend: string;
  simulateSendHelp: string;
  notifyTitle: string;
  recipients: string;
  recipientsHelp: string;
  save: string;
  saving: string;
  cancel: string;
  saved: string;
  saveError: string;
  /** Message at the head when the server refused only fields. */
  checkFields: string;
  showPassword: string;
  hidePassword: string;
  // Suggestions of the buttons (U41): what each one does, never its name again
  saveTip: string;
  cancelTip: string;
  showPasswordTip: string;
  hidePasswordTip: string;
}

export const FMC_APP_SETTINGS_TEXTS_EN: FmcAppSettingsTexts = {
  loading: 'Loading settings…',
  loadError: 'The settings could not be loaded.',
  mailTitle: 'Outgoing mail',
  host: 'SMTP server',
  port: 'Port',
  username: 'Username',
  password: 'Password',
  // Al massimo 40 caratteri: più lunghi andrebbero nel fumetto e lo stato non si vedrebbe
  passwordSet: 'Saved. Leave empty to keep it.',
  passwordNotSet: 'Not saved. Leave empty for no password.',
  useTls: 'Use TLS',
  useSsl: 'Use SSL',
  fromEmail: 'Sender address',
  simulateSend: 'Simulate sending',
  simulateSendHelp: 'Emails are really sent, but only to the sender, not to the recipients.',
  notifyTitle: 'Contact notifications',
  recipients: 'Recipients',
  recipientsHelp: 'One email address per line.',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  saved: 'Settings saved.',
  saveError: 'The settings could not be saved.',
  checkFields: 'Check the highlighted fields.',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  saveTip: 'Stores these settings; the site uses them from now on.',
  cancelTip: 'Puts the fields back to the stored values.',
  showPasswordTip: 'Lets you read the characters you have typed.',
  hidePasswordTip: 'Covers the characters again, so nobody can read them.',
};

/** English default as an object, kept for importers; to translate, provide `FMC_APP_SETTINGS_TEXTS_TOKEN`. */
export const FMC_APP_SETTINGS_TEXTS: FmcAppSettingsTexts = FMC_APP_SETTINGS_TEXTS_EN;

export const FMC_APP_SETTINGS_TEXTS_TOKEN = new InjectionToken<FmcAppSettingsTexts>(
  'FMC_APP_SETTINGS_TEXTS_TOKEN',
  { factory: () => FMC_APP_SETTINGS_TEXTS_EN },
);
