/** UI51: a hint for the checklist, never a validator that stops the form; the backend decides. */
export interface FmcPasswordRule {
  /** `minlength`, `uppercase`, `lowercase`, `digit` or `special`: the key of the text in the tokens. */
  key: string;
  /** Own text of the rule; wins over the token's. */
  label?: string;
  /** `minlength` only: fills the `{min}` placeholder. */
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

// Same characters as the Python `SpecialCharactersPasswordValidator`: hyphen and space are not special
const SPECIAL = /[!@#$%^&*(),.?":{}|<>]/;
// The classes below match what Python uses for isupper, islower and isdigit, never wider than the server
const UPPERCASE = /\p{Uppercase}/u;
const LOWERCASE = /\p{Lowercase}/u;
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
    // Counted like Python `len`, not in UTF-16 units
    { key: 'minlength', min: minLength, test: (value) => [...value].length >= minLength },
  ];
  if (uppercase) rules.push({ key: 'uppercase', test: (value) => UPPERCASE.test(value) });
  if (lowercase) rules.push({ key: 'lowercase', test: (value) => LOWERCASE.test(value) });
  if (digit) rules.push({ key: 'digit', test: (value) => DIGIT.test(value) });
  if (special) rules.push({ key: 'special', test: (value) => SPECIAL.test(value) });
  return rules;
}
