import type { FmcServerPasswordRule } from '@fmc/ui/auth-session';

/** UI51: a hint for the checklist, never a validator that stops the form; the backend decides. */
export interface FmcPasswordRule {
  /** `minlength`, `uppercase`, `lowercase`, `digit`, `special` (token texts), or a server or project key. */
  key: string;
  /** Own text of the rule; wins over the token's. */
  label?: string;
  /** `minlength` only: fills the `{min}` placeholder. */
  min?: number;
  test: (value: string) => boolean;
  /** Only the server can judge it: listed with no met or unmet state, and `test` always passes. */
  unchecked?: boolean;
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

/** Rules written by the project; without `[rules]` the checklist shows the ones of the server. */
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

/** `password_rules` for the checklist: the rules the browser can tick first, then the others. */
export function serverPasswordRules(entries: unknown): readonly FmcPasswordRule[] {
  if (!Array.isArray(entries)) return [];
  const rules = entries.flatMap((entry) => serverRule(entry) ?? []);
  return [...rules.filter((r) => !r.unchecked), ...rules.filter((r) => r.unchecked)];
}

function serverRule(entry: Partial<FmcServerPasswordRule> | null): FmcPasswordRule | null {
  const key = entry?.rule;
  if (typeof key !== 'string') return null;
  // D23: the text of the server, so that the page cannot state a rule other than the real one
  const label = typeof entry?.text === 'string' && entry.text.trim() ? entry.text : undefined;
  const value = typeof entry?.value === 'number' ? entry.value : undefined;
  const test = browserTest(key, value);
  if (test) return { key, label, min: key === 'minlength' ? value : undefined, test };
  return label ? { key, label, test: () => true, unchecked: true } : null;
}

/** `null` for a rule the browser cannot judge as the server does. */
function browserTest(rule: string, value: number | undefined): FmcPasswordRule['test'] | null {
  const atLeast = (pattern: RegExp) => (password: string) =>
    [...password].filter((char) => pattern.test(char)).length >= (value ?? 1);
  switch (rule) {
    case 'minlength':
      return value === undefined ? null : (password) => [...password].length >= value;
    case 'uppercase':
      return atLeast(UPPERCASE);
    case 'lowercase':
      return atLeast(LOWERCASE);
    case 'digit':
      return atLeast(DIGIT);
    case 'special':
      return (password) => SPECIAL.test(password);
    default:
      return null;
  }
}
