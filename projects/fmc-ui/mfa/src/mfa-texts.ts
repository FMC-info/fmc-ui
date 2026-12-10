/**
 * Testi dei componenti della doppia chiave, con il default in italiano. Il progetto passa le
 * traduzioni con l'input `texts` (un oggetto parziale, unito a questi). `{n}` lo sostituisce il
 * componente.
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

export const FMC_MFA_TEXTS: FmcMfaTexts = {
  verifyTitle: 'Verifica in due passaggi',
  verifyIntro: 'Conferma che sei tu per completare l’accesso.',
  appCodeLabel: 'Codice dell’app',
  appCodeHelp: 'Il codice di 6 cifre che mostra l’app di autenticazione: si invia da solo.',
  codeRequired: 'Scrivi il codice.',
  verifySubmit: 'Verifica',
  usePasskey: 'Usa la passkey',
  useBackupCode: 'Usa un codice di riserva',
  useAppCode: 'Usa il codice dell’app',
  backupCodeLabel: 'Codice di riserva',
  backupCodeHelp: 'Uno dei codici che hai salvato; ognuno vale una volta.',
  passkeyUnsupported: 'Questo browser non supporta le passkey.',
  passkeyCancelled: 'Passkey non usata. Riprova o scegli un altro metodo.',
  backToLogin: 'Torna all’accesso',
  setupTitle: 'Attiva la verifica in due passaggi',
  setupIntro: 'Per il tuo account serve un secondo passaggio all’accesso. Scegli come farlo.',
  chooseApp: 'App di autenticazione',
  chooseAppHelp: 'Un codice che cambia ogni 30 secondi, da un’app sul telefono.',
  choosePasskey: 'Passkey',
  choosePasskeyHelp:
    'L’impronta, il volto o il PIN di questo dispositivo, o una chiave di sicurezza.',
  appStep1: 'Inquadra il codice QR con l’app, oppure inserisci a mano la chiave.',
  appStep2: 'Scrivi il codice che l’app mostra per confermare.',
  qrLabel: 'Codice QR da inquadrare con l’app di autenticazione',
  secretLabel: 'Chiave da inserire a mano',
  confirmApp: 'Conferma',
  passkeyNameLabel: 'Nome della passkey',
  passkeyNameHelp: 'Per riconoscerla nell’elenco, per esempio «Portatile».',
  createPasskey: 'Crea la passkey',
  back: 'Indietro',
  backupTitle: 'Codici di riserva',
  backupIntro:
    'Salvali in un posto sicuro: servono se perdi il telefono o la passkey. Ognuno vale una volta e non li vedrai più.',
  backupCopy: 'Copia i codici',
  backupCopied: 'Codici copiati.',
  backupDownload: 'Scarica i codici (.txt)',
  backupFileName: 'codici-di-riserva.txt',
  backupDone: 'Ho salvato i codici',
  manageTitle: 'Verifica in due passaggi',
  requiredNotice:
    'Per il tuo account la verifica è obbligatoria: deve restare attivo almeno un metodo.',
  appSection: 'App di autenticazione',
  appActive: 'Attiva.',
  appInactive: 'Non attiva.',
  setUpApp: 'Configura l’app',
  remove: 'Rimuovi',
  passkeysSection: 'Passkey',
  passkeysEmpty: 'Nessuna passkey.',
  addPasskey: 'Aggiungi una passkey',
  passkeyCreated: 'Creata il',
  passkeyLastUsed: 'Ultimo uso',
  passkeyNeverUsed: 'Mai usata',
  backupSection: 'Codici di riserva',
  backupLeft: 'Codici rimasti: {n}.',
  backupNone: 'Nessun codice: si creano con il primo metodo.',
  newBackupCodes: 'Crea codici nuovi',
  removeTitle: 'Rimuovere il metodo?',
  removeMessage: 'Non potrai più usarlo per accedere.',
  cancel: 'Annulla',
  close: 'Chiudi',
  loading: 'Caricamento…',
  genericError: 'Qualcosa non è andato. Riprova.',
  saved: 'Metodo attivato.',
  removed: 'Metodo rimosso.',
};

export function fmcMfaTexts(partial: Partial<FmcMfaTexts> | null | undefined): FmcMfaTexts {
  return { ...FMC_MFA_TEXTS, ...(partial ?? {}) };
}
