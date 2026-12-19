import { InjectionToken } from '@angular/core';

/**
 * Testi dei componenti della doppia chiave, con il default in inglese. Il progetto li traduce
 * fornendo il token `FMC_MFA_TEXTS_TOKEN` con un oggetto completo, oppure con l'input `texts` dei
 * componenti (un oggetto parziale, unito al token e vincente). `{n}` lo sostituisce il componente.
 */
export interface FmcMfaTexts {
  verifyTitle: string;
  verifyIntro: string;
  appCodeLabel: string;
  appCodeHelp: string;
  codeRequired: string;
  verifySubmit: string;
  usePasskey: string;
  useBackupCode: string;
  useAppCode: string;
  backupCodeLabel: string;
  backupCodeHelp: string;
  passkeyUnsupported: string;
  passkeyCancelled: string;
  backToLogin: string;
  setupTitle: string;
  setupIntro: string;
  chooseApp: string;
  chooseAppHelp: string;
  choosePasskey: string;
  choosePasskeyHelp: string;
  appStep1: string;
  appStep2: string;
  qrLabel: string;
  secretLabel: string;
  confirmApp: string;
  passkeyNameLabel: string;
  passkeyNameHelp: string;
  createPasskey: string;
  back: string;
  backupTitle: string;
  backupIntro: string;
  backupCopy: string;
  backupCopied: string;
  backupDownload: string;
  backupFileName: string;
  backupDone: string;
  manageTitle: string;
  requiredNotice: string;
  /** Nessun metodo acceso sul sito: la pagina lo dice invece di restare vuota. */
  unavailable: string;
  appSection: string;
  appActive: string;
  appInactive: string;
  setUpApp: string;
  remove: string;
  passkeysSection: string;
  passkeysEmpty: string;
  addPasskey: string;
  passkeyCreated: string;
  passkeyLastUsed: string;
  passkeyNeverUsed: string;
  backupSection: string;
  backupLeft: string;
  backupNone: string;
  newBackupCodes: string;
  removeTitle: string;
  removeMessage: string;
  cancel: string;
  close: string;
  loading: string;
  genericError: string;
  saved: string;
  removed: string;
}

export const FMC_MFA_TEXTS_EN: FmcMfaTexts = {
  verifyTitle: 'Two-step verification',
  verifyIntro: 'Confirm it’s you to finish signing in.',
  appCodeLabel: 'App code',
  appCodeHelp: 'The 6-digit code shown by your authenticator app: it is sent automatically.',
  codeRequired: 'Enter the code.',
  verifySubmit: 'Verify',
  usePasskey: 'Use a passkey',
  useBackupCode: 'Use a backup code',
  useAppCode: 'Use the app code',
  backupCodeLabel: 'Backup code',
  backupCodeHelp: 'One of the codes you saved; each one works once.',
  passkeyUnsupported: 'This browser does not support passkeys.',
  passkeyCancelled: 'Passkey not used. Try again or choose another method.',
  backToLogin: 'Back to sign in',
  setupTitle: 'Turn on two-step verification',
  setupIntro: 'Your account needs a second step when signing in. Choose how.',
  chooseApp: 'Authenticator app',
  chooseAppHelp: 'A code that changes every 30 seconds, from an app on your phone.',
  choosePasskey: 'Passkey',
  choosePasskeyHelp: 'The fingerprint, face or PIN of this device, or a security key.',
  appStep1: 'Scan the QR code with the app, or enter the key by hand.',
  appStep2: 'Enter the code shown by the app to confirm.',
  qrLabel: 'QR code to scan with the authenticator app',
  secretLabel: 'Key to enter by hand',
  confirmApp: 'Confirm',
  passkeyNameLabel: 'Passkey name',
  passkeyNameHelp: 'To recognise it in the list, for example “Laptop”.',
  createPasskey: 'Create the passkey',
  back: 'Back',
  backupTitle: 'Backup codes',
  backupIntro:
    'Keep them somewhere safe: you need them if you lose your phone or passkey. Each one works once and you will not see them again.',
  backupCopy: 'Copy the codes',
  backupCopied: 'Codes copied.',
  backupDownload: 'Download the codes (.txt)',
  backupFileName: 'backup-codes.txt',
  backupDone: 'I have saved the codes',
  manageTitle: 'Two-step verification',
  requiredNotice:
    'Verification is required for your account: at least one method must stay active.',
  unavailable:
    'Two-step verification is not available on this site yet. Contact the administrator to turn it on.',
  appSection: 'Authenticator app',
  appActive: 'Active.',
  appInactive: 'Not active.',
  setUpApp: 'Set up the app',
  remove: 'Remove',
  passkeysSection: 'Passkeys',
  passkeysEmpty: 'No passkeys.',
  addPasskey: 'Add a passkey',
  passkeyCreated: 'Created on',
  passkeyLastUsed: 'Last used',
  passkeyNeverUsed: 'Never used',
  backupSection: 'Backup codes',
  backupLeft: 'Codes left: {n}.',
  backupNone: 'No codes: they are created with the first method.',
  newBackupCodes: 'Create new codes',
  removeTitle: 'Remove the method?',
  removeMessage: 'You will no longer be able to use it to sign in.',
  cancel: 'Cancel',
  close: 'Close',
  loading: 'Loading…',
  genericError: 'Something went wrong. Try again.',
  saved: 'Method turned on.',
  removed: 'Method removed.',
};

/**
 * Il default in inglese, come oggetto: così lo esportava il pacchetto prima del token, e così
 * resta per chi lo importa. Il token per tradurre è `FMC_MFA_TEXTS_TOKEN`.
 */
export const FMC_MFA_TEXTS: FmcMfaTexts = FMC_MFA_TEXTS_EN;

export const FMC_MFA_TEXTS_TOKEN = new InjectionToken<FmcMfaTexts>('FMC_MFA_TEXTS_TOKEN', {
  factory: () => FMC_MFA_TEXTS_EN,
});
