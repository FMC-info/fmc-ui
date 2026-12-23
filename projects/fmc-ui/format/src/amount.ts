/**
 * Amounts as a person writes and reads them (U36): pure, no DOM. The separators come from the
 * language through `Intl`; towards the API an amount stays a number with the decimal point.
 */
export interface FmcAmountOptions {
  /** Language of the page (`LOCALE_ID`). */
  locale: string;
  /** Decimals of the amount, default 2. */
  decimals?: number;
}

/** What a written text is: a number, or why it is not one. */
export type FmcAmountText =
  | { kind: 'empty' | 'invalid' | 'too-many-decimals' | 'too-large' }
  | { kind: 'valid'; value: number };

// A number holds 15 significant digits: beyond them, what is shown would be made up
const MAX_DIGITS = 15;
const DEFAULT_DECIMALS = 2;
// Spaces (no-break ones too) and the invisible marks of right-to-left languages
const BLANKS = /[\s\u200e\u200f\u061c]/g;
// A minus and a euro sign before the digits, in either order; the euro sign also after them
const FRAME = /^([-\u2212])?(€)?([-\u2212])?(.*?)(€)?$/;
// The decimal string of the API: «-1234.50»
const API_DECIMAL = /^-?(\d+)(?:\.(\d+))?$/;
const DIGITS = /^\d*$/;

interface Separators {
  decimal: string;
  /** '' when the language groups with spaces, which are taken away before reading. */
  group: string;
  /** How a grouped whole part looks in the language (3 and 3, or 3 and 2 in India). */
  grouped: RegExp;
}

const formatters = new Map<string, Intl.NumberFormat>();
const separatorsOf = new Map<string, Separators>();

function formatter(locale: string, decimals: number): Intl.NumberFormat {
  const places = Math.min(20, Math.max(0, Math.trunc(decimals) || 0));
  const key = `${locale}|${places}`;
  let found = formatters.get(key);
  if (!found) {
    // 'always': Italian and Spanish would not group four digits (1234,50)
    found = new Intl.NumberFormat(locale, {
      minimumFractionDigits: places,
      maximumFractionDigits: places,
      numberingSystem: 'latn',
      useGrouping: 'always',
    } as unknown as Intl.NumberFormatOptions);
    formatters.set(key, found);
  }
  return found;
}

function separators(locale: string): Separators {
  let found = separatorsOf.get(locale);
  if (!found) {
    const parts = formatter(locale, 1).formatToParts(1234567890.1);
    const sizes = parts.filter((p) => p.type === 'integer').map((p) => p.value.length);
    const primary = sizes.at(-1) ?? 3;
    const secondary = sizes.at(-2) ?? primary;
    const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.';
    const group = (parts.find((p) => p.type === 'group')?.value ?? '').replace(BLANKS, '');
    const g = group.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const grouped = new RegExp(
      `^[1-9]\\d{0,${secondary - 1}}(?:${g}\\d{${secondary}})*${g}\\d{${primary}}$`,
    );
    found = { decimal, group, grouped };
    separatorsOf.set(locale, found);
  }
  return found;
}

/** Digits that say something: no leading zeros of the whole part, no trailing ones after it. */
function significant(whole: string, fraction: string): number {
  return whole.replace(/^0+/, '').length + fraction.replace(/0+$/, '').length;
}

/**
 * Reads an amount written by a person. The thousands separator is optional but, when present, in
 * its place; the other mark («.» in Italian, «,» in English) is read as the decimal one when it is
 * single and not followed by three digits («1234.5»). Spaces, a leading minus and a euro sign at
 * either end are accepted. Decimals beyond `decimals` are an error, never rounded away.
 */
export function fmcParseAmount(
  text: string | null | undefined,
  { locale, decimals = DEFAULT_DECIMALS }: FmcAmountOptions,
): FmcAmountText {
  let written = (text ?? '').replace(BLANKS, '');
  if (!written) return { kind: 'empty' };
  const { decimal, group, grouped } = separators(locale);
  // Swiss German groups with an apostrophe, of one shape or the other with the browser
  if (group === "'" || group === '’') written = written.replace(/['’]/g, group);
  const [, sign, euro, otherSign, body, lastEuro] = FRAME.exec(written)!;
  if ((sign && otherSign) || (euro && lastEuro)) return { kind: 'invalid' };
  let pieces = body.split(decimal);
  if (pieces.length === 1) {
    const other = body.split(decimal === ',' ? '.' : ',');
    if (other.length === 2 && other[1].length !== 3) pieces = other;
  }
  if (pieces.length > 2) return { kind: 'invalid' };
  const [first, fraction = ''] = pieces;
  const whole = group && grouped.test(first) ? first.replaceAll(group, '') : first;
  if (!DIGITS.test(whole) || !DIGITS.test(fraction) || !(whole + fraction)) {
    return { kind: 'invalid' };
  }
  if (fraction.length > decimals) return { kind: 'too-many-decimals' };
  if (significant(whole, fraction) > MAX_DIGITS) return { kind: 'too-large' };
  const value = Number(`${whole || '0'}.${fraction || '0'}`);
  return { kind: 'valid', value: (sign || otherSign) && value ? -value : value };
}

/**
 * Writes an amount in the language: always `decimals` decimals (rounded for display, as `Intl`
 * does) and the thousands separator from four digits on. `value` is a number or the decimal string
 * of the API («1234.50»). Nothing for what is not a number; what has more digits than a number
 * holds is returned as it is, so no digit is made up.
 */
export function fmcFormatAmount(
  value: number | string | null | undefined,
  { locale, decimals = DEFAULT_DECIMALS }: FmcAmountOptions,
): string {
  if (typeof value === 'string') {
    const text = value.trim();
    const match = API_DECIMAL.exec(text);
    if (!match) return '';
    if (significant(match[1], match[2] ?? '') > MAX_DIGITS) return text;
    return formatter(locale, decimals).format(Number(text) || 0);
  }
  if (value == null || !Number.isFinite(value)) return '';
  if (Math.abs(value) >= 10 ** MAX_DIGITS) return String(value);
  // `|| 0`: no «-0,00»
  return formatter(locale, decimals).format(value || 0);
}
