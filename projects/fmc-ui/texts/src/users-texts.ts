import { InjectionToken } from '@angular/core';

/**
 * Testi di `@fmc/ui/users` (il pannello degli utenti per lo staff e la finestra della password
 * provvisoria), con il default in inglese. Il progetto multilingua fornisce il token con tutti i
 * testi tradotti (tipo completo: un testo nuovo del pacchetto è un errore di compilazione finché il
 * progetto non lo traduce). Il file importa solo `@angular/core`, così `@fmc/ui/texts` resta
 * leggero. Segnaposto: `{name}` è il nome dell'utente (`userName` della configurazione) e `{detail}`
 * il messaggio che il server dà per un rifiuto.
 */
export interface FmcUsersTexts {
  // Pagina
  /** Titolo della pagina, se la configurazione non ne dà uno. */
  title: string;
  /** Pulsante e finestra di creazione. */
  newLabel: string;
  /** Il nome di un record nel titolo della finestra di modifica («Edit user»). */
  singular: string;
  /** Attesa del campo di accesso (letto dal server), solo per i lettori di schermo. */
  waiting: string;

  // Colonne
  emailColumn: string;
  /** Cella dell'email quando l'utente non ne ha una. */
  noEmail: string;
  statusColumn: string;
  active: string;
  disabled: string;
  staffColumn: string;
  superuserColumn: string;
  lastLoginColumn: string;
  /** Cella dell'ultimo accesso quando l'utente non è mai entrato. */
  never: string;

  // Filtri
  searchPlaceholder: string;
  /** Voce vuota del filtro per stato. */
  statusAny: string;
  /** Voce vuota del filtro per email, e le due scelte. */
  emailAny: string;
  emailWithout: string;
  emailWith: string;

  // Azioni di riga (nome dei pulsanti di sola icona)
  actionDisable: string;
  actionEnable: string;
  actionResetPassword: string;
  actionMfaReset: string;

  // Motivi per cui un'azione è spenta (UI65)
  /** Solo un superuser tocca un superuser. */
  reasonSuperuser: string;
  reasonSelfDisable: string;
  reasonSelfDelete: string;
  /** Su sé stessi non si reimposta la password: rimanda al cambio della propria. */
  reasonSelfReset: string;
  reasonSelfMfa: string;

  // Disattiva e riattiva
  disableTitle: string;
  disableMessage: string;
  disableConfirm: string;
  disableDone: string;
  enableTitle: string;
  enableMessage: string;
  enableConfirm: string;
  enableDone: string;

  // Elimina
  deleteTitle: string;
  deleteMessage: string;
  deleteConfirm: string;
  deleteDone: string;
  /** L'utente ha lasciato tracce: la stessa finestra propone di disattivarlo. Con `{name}` e `{detail}`. */
  tracesTitle: string;
  tracesMessage: string;
  /** Lo stesso rifiuto per un utente già disattivato: non c'è altro da proporre. */
  tracesDisabledMessage: string;

  // Reimposta la password
  resetTitle: string;
  resetMessage: string;
  resetConfirm: string;
  /** Il server rifiuta perché l'utente ha l'email e può recuperare la password da solo: ultima risorsa. */
  resetLastResortTitle: string;
  resetLastResortMessage: string;
  resetLastResortConfirm: string;

  // Sblocca la doppia chiave
  mfaResetTitle: string;
  mfaResetMessage: string;
  mfaResetConfirm: string;
  mfaResetDone: string;

  // Finestre di conferma
  cancel: string;
  /** Errore quando il server non spiega il motivo. */
  genericError: string;

  // Finestra della password provvisoria
  passwordTitle: string;
  /** Con `{name}`. */
  passwordIntro: string;
  /** Senza il nome dell'utente. */
  passwordIntroNoName: string;
  /** Dice che la password non si vedrà più. */
  passwordWarning: string;
  copy: string;
  copied: string;
  /** La copia non è riuscita: la password resta leggibile e selezionabile. */
  copyFailed: string;
  /** Pulsante e X della finestra della password. */
  close: string;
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
  resetLastResortTitle: 'Reset the password anyway?',
  resetLastResortMessage:
    '{detail} Reset it only as a last resort: {name} has an email and can recover the password alone.',
  resetLastResortConfirm: 'Reset anyway',

  mfaResetTitle: 'Unlock two-step verification for {name}?',
  mfaResetMessage: '{name} will be able to set up two-step verification again.',
  mfaResetConfirm: 'Unlock',
  mfaResetDone: 'Two-step verification unlocked.',

  cancel: 'Cancel',
  genericError: 'The operation could not be completed.',

  passwordTitle: 'Temporary password',
  passwordIntro: 'Give this password to {name}. It must be changed at the first sign-in.',
  passwordIntroNoName: 'Give this password to the user. It must be changed at the first sign-in.',
  passwordWarning: 'It will not be shown again. Copy it now.',
  copy: 'Copy',
  copied: 'Copied to the clipboard.',
  copyFailed: 'The password could not be copied. Select it and copy it by hand.',
  close: 'Close',
};

export const FMC_USERS_TEXTS = new InjectionToken<FmcUsersTexts>('FMC_USERS_TEXTS', {
  factory: () => FMC_USERS_TEXTS_EN,
});
