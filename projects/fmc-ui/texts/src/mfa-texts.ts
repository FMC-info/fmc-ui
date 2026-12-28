import { InjectionToken } from '@angular/core';

/**
 * Testi dei componenti della doppia chiave, con il default in inglese. Il progetto passa le
 * traduzioni con l'input `texts` (un oggetto parziale, unito a questi). `{n}` lo sostituisce il
 * componente.
 */
// G03: the project can also translate with a full object in `FMC_MFA_TEXTS_TOKEN`; `texts` wins over it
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
  /** On a method switched off of which the user still has something: it can only be removed. */
  methodOff: string;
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
  /** Accessible name of the «Remove» of a passkey, with `{name}`. */
  removeNamed: string;
  /** Accessible name of the «Remove» of the authenticator app. */
  removeAppNamed: string;
  // Suggestions of the buttons (U41): what each one does, never its name again
  verifySubmitTip: string;
  usePasskeyTip: string;
  useBackupCodeTip: string;
  useAppCodeTip: string;
  backToLoginTip: string;
  chooseAppTip: string;
  choosePasskeyTip: string;
  confirmAppTip: string;
  createPasskeyTip: string;
  backTip: string;
  backupCopyTip: string;
  backupDownloadTip: string;
  backupDoneTip: string;
  setUpAppTip: string;
  removeAppTip: string;
  removePasskeyTip: string;
  addPasskeyTip: string;
  newBackupCodesTip: string;
  /** Of the window that asks before a removal: its two buttons and its X. */
  cancelTip: string;
  removeConfirmTip: string;
  closeTip: string;
  /** Of the X of the message at the head. */
  dismissTip: string;
  // The window that asks the password before a change of the signed-in user (fmc-django 0.9.0)
  ownPasswordLabel: string;
  /** Under the field when it is empty; a wrong password shows the server's message. */
  ownPasswordRequired: string;
  /** Before a method is added. */
  addMessage: string;
  continueLabel: string;
  continueTip: string;
  /** Before the backup codes are made again. */
  newCodesMessage: string;
  /** Of «Cancel» and the X of that window, when nothing is being removed. */
  discardTip: string;
  // Toasts of a request that ends after the page was left
  codesNotShown: string;
  /** New codes refused: nothing changed. */
  codesNotMade: string;
  removeFailed: string;
  /** A removal with no answer, or a failed server. */
  removeUnknown: string;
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
  methodOff:
    'Switched off for your account: it is not asked at sign-in. You can only remove what is saved here; it works again if the method is switched back on.',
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
  removeNamed: 'Remove {name}',
  removeAppNamed: 'Remove the authenticator app',
  verifySubmitTip: 'Checks the code and, if it is right, signs you in.',
  usePasskeyTip: 'Asks this device for your fingerprint, face or PIN to sign in.',
  useBackupCodeTip: 'Signs in with one of the codes you saved, when the other way is not at hand.',
  useAppCodeTip: 'Goes back to the code of your authenticator app.',
  backToLoginTip: 'Leaves this step and returns to the sign-in page.',
  chooseAppTip: 'Shows a QR code to link your authenticator app.',
  choosePasskeyTip: 'Starts the setup that uses this device or a security key.',
  confirmAppTip: 'Checks the code and turns the app on as your second step.',
  createPasskeyTip: 'Opens the request of your browser to save the passkey.',
  backTip: 'Returns to the step before, leaving this one.',
  backupCopyTip: 'Puts all the codes on the clipboard, to paste them somewhere safe.',
  backupDownloadTip: 'Saves the codes in a text file on your device.',
  backupDoneTip: 'Hides the codes: they cannot be shown again.',
  setUpAppTip: 'Starts linking an authenticator app to your account.',
  removeAppTip: 'Stops using the app as a second step, after a confirmation.',
  removePasskeyTip: 'Stops this passkey from signing you in, after a confirmation.',
  addPasskeyTip: 'Saves a new passkey on this device or a security key.',
  newBackupCodesTip: 'Makes new codes; the old ones stop working.',
  cancelTip: 'Keeps the method and closes the window.',
  removeConfirmTip: 'Takes the method off your account at once.',
  closeTip: 'Closes this window and keeps the method.',
  dismissTip: 'Hides this message.',
  ownPasswordLabel: 'Your password, to confirm',
  ownPasswordRequired: 'Enter your password.',
  addMessage: 'Confirm with your password to add a new way of signing in.',
  continueLabel: 'Continue',
  continueTip: 'Checks your password and goes on with the setup.',
  newCodesMessage: 'The old codes stop working at once.',
  discardTip: 'Closes this window without changing anything.',
  codesNotShown:
    'The new backup codes were never shown, and any old ones may no longer work: create new codes again.',
  codesNotMade: 'No new backup codes were created: the old ones still work.',
  removeFailed: 'The method was not removed.',
  removeUnknown:
    'It is not known whether the method was removed: check your two-step verification.',
};

/** English default as an object, kept for importers; to translate, provide `FMC_MFA_TEXTS_TOKEN`. */
export const FMC_MFA_TEXTS: FmcMfaTexts = FMC_MFA_TEXTS_EN;

export const FMC_MFA_TEXTS_TOKEN = new InjectionToken<FmcMfaTexts>('FMC_MFA_TEXTS_TOKEN', {
  factory: () => FMC_MFA_TEXTS_EN,
});
