import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Requisiti della nuova password, gli stessi dei validatori di fmc-django (stesse classi di
 * caratteri: `isupper`, `islower`, `isdigit` di Python valgono anche per le lettere accentate).
 * Il controllo del browser serve a guidare chi scrive; l'ultima parola resta al server.
 */
export interface FmcPasswordRule {
  /** `minlength`, `uppercase`, `lowercase`, `digit`, `special`: la chiave del testo nei token. */
  key: string;
  /** Testo proprio della regola: vince su quello del token (regole del progetto). */
  label?: string;
  /** Solo per `minlength`: la lunghezza, per il segnaposto `{min}` del testo. */
  min?: number;
  test: (value: string) => boolean;
}

export interface FmcPasswordRulesOptions {
  minLength?: number;
  uppercase?: boolean;
  lowercase?: boolean;
  digit?: boolean;
  special?: boolean;
}

// Gli stessi caratteri di `SpecialCharactersPasswordValidator`: trattino, spazio e simili no
const SPECIAL = /[!@#$%^&*(),.?":{}|<>]/;
// `\p{Uppercase}` e `\p{Lowercase}` sono le proprietà che Python usa per `isupper` e `islower`
const UPPERCASE = /\p{Uppercase}/u;
const LOWERCASE = /\p{Lowercase}/u;
// Le cifre decimali di ogni alfabeto: un sottoinsieme di `isdigit`, quindi mai più largo del server
const DIGIT = /\p{Nd}/u;

export function fmcPasswordRules(
  options: FmcPasswordRulesOptions = {},
): readonly FmcPasswordRule[] {
  const {
    minLength = 12,
    uppercase = true,
    lowercase = true,
    digit = true,
    special = true,
  } = options;
  const rules: FmcPasswordRule[] = [
    // Si contano i caratteri come fa Python (`len`), non le unità UTF-16
    { key: 'minlength', min: minLength, test: (value) => [...value].length >= minLength },
  ];
  if (uppercase) rules.push({ key: 'uppercase', test: (value) => UPPERCASE.test(value) });
  if (lowercase) rules.push({ key: 'lowercase', test: (value) => LOWERCASE.test(value) });
  if (digit) rules.push({ key: 'digit', test: (value) => DIGIT.test(value) });
  if (special) rules.push({ key: 'special', test: (value) => SPECIAL.test(value) });
  return rules;
}

/** Errore `passwordRules`: la lista delle chiavi mancanti. Valore vuoto o nullo: nessun errore. */
export function fmcPasswordRulesValidator(rules: readonly FmcPasswordRule[]): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value: unknown = control.value;
    // Il vuoto lo segnala `required`: due errori per lo stesso campo confondono
    if (value === null || value === undefined || value === '') return null;
    const text = String(value);
    const missing = rules.filter((rule) => !rule.test(text)).map((rule) => rule.key);
    return missing.length ? { passwordRules: missing } : null;
  };
}
