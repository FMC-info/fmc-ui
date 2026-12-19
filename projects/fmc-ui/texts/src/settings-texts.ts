import { InjectionToken } from '@angular/core';

/** Testi di `fmc-app-settings` (le Impostazioni dello staff). */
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
  showPassword: string;
  hidePassword: string;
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
  showPassword: 'Show password',
  hidePassword: 'Hide password',
};

/**
 * Il default in inglese, come oggetto: così lo esportava il pacchetto prima del token, e così
 * resta per chi lo importa. Il token per tradurre è `FMC_APP_SETTINGS_TEXTS_TOKEN`.
 */
export const FMC_APP_SETTINGS_TEXTS: FmcAppSettingsTexts = FMC_APP_SETTINGS_TEXTS_EN;

/**
 * Il progetto traduce le Impostazioni fornendo questo token con un oggetto completo; l'input
 * `texts` (parziale) del componente vince sul token, voce per voce.
 */
export const FMC_APP_SETTINGS_TEXTS_TOKEN = new InjectionToken<FmcAppSettingsTexts>(
  'FMC_APP_SETTINGS_TEXTS_TOKEN',
  { factory: () => FMC_APP_SETTINGS_TEXTS_EN },
);
