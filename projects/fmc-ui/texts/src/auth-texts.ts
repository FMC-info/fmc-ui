import { InjectionToken } from '@angular/core';

/**
 * Testi dei componenti di `@fmc/ui/auth` (cambio obbligato della password, campo di accesso), con il
 * default in inglese. Il progetto multilingua fornisce il token con tutti i testi tradotti (tipo
 * completo: un testo nuovo del pacchetto è un errore di compilazione finché il progetto non lo
 * traduce). Il file importa solo `@angular/core`, così `@fmc/ui/texts` resta leggero.
 * `{min}` è la lunghezza minima della password: la sostituisce il componente.
 */
export interface FmcAuthTexts {
  // Requisiti della password (elenco spuntato mentre si scrive)
  /** Nome accessibile dell'elenco dei requisiti. */
  rulesLabel: string;
  /** `{min}` diventa la lunghezza minima. */
  ruleMinLength: string;
  ruleUppercase: string;
  ruleLowercase: string;
  ruleDigit: string;
  ruleSpecial: string;
  /** Stato a voce, letto dopo il requisito (solo lettori di schermo). */
  ruleMet: string;
  ruleUnmet: string;

  // Pagina del cambio obbligato
  changeTitle: string;
  changeIntro: string;
  currentPasswordLabel: string;
  newPasswordLabel: string;
  confirmPasswordLabel: string;
  changeSubmit: string;
  signOut: string;
  /** Messaggio al posto del form a cambio riuscito: la sessione è chiusa, si accede di nuovo. */
  changed: string;

  // Errori controllati prima dell'invio, sotto il campo
  currentRequired: string;
  newRequired: string;
  confirmRequired: string;
  /** La nuova password non rispetta tutti i requisiti dell'elenco. */
  rulesNotMet: string;
  /** La conferma è diversa dalla nuova password. */
  mismatch: string;
  /** La nuova password è uguale a quella attuale. */
  sameAsCurrent: string;

  // Errori della richiesta, nel riquadro in cima (mai il corpo di un 5xx)
  genericError: string;
  networkError: string;

  // Campo di accesso (email o nome utente) e recupero della password
  loginEmailLabel: string;
  loginUsernameLabel: string;
  recoveryEmailIntro: string;
  recoveryUsernameIntro: string;
  recoveryEmailSent: string;
  /** Sempre lo stesso testo: non dice se l'utente esiste né se ha un'email, rimanda all'amministratore. */
  recoveryUsernameSent: string;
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
  rulesNotMet: 'The password does not meet all the requirements.',
  mismatch: 'The two passwords are different.',
  sameAsCurrent: 'The new password must be different from the current one.',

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
};

export const FMC_AUTH_TEXTS = new InjectionToken<FmcAuthTexts>('FMC_AUTH_TEXTS', {
  factory: () => FMC_AUTH_TEXTS_EN,
});
