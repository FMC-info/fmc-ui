import { fmcWriteDate, fmcWriteDateTime, type FmcDatePattern } from '@fmc/ui/form';

// A whole value in ISO, as the backend writes a date or a date with its time
const ISO =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

const pad = (n: number) => String(n).padStart(2, '0');

// The log has no field types. A number with a fraction is a number; of the texts, only the shape
// Django writes for two decimal places (amounts, rates), with no leading zero: codes stay
const FRACTION = /^-?\d+\.\d+$/;
const AMOUNT = /^-?(0|[1-9]\d*)\.\d{2}$/;

/** The fixed text fmc-django writes in place of a value it hides; never translated by it. */
export const LOG_REDACTED = '[REDACTED]';

/** A sentence or a name of the log with the hidden parts said in the language of the page. */
export function logRedactedText(text: string, hidden: string): string {
  return text.split(LOG_REDACTED).join(hidden);
}

/** The decimal mark of a locale. */
export function logDecimalMark(locale: string): string {
  const parts = new Intl.NumberFormat(locale).formatToParts(1.5);
  return parts.find((part) => part.type === 'decimal')?.value ?? '.';
}

/** A decimal of the log with the mark of the page, no separator of the thousands; else as it is. */
export function logNumberText(value: number | string, mark: string): string {
  const text = String(value);
  return (typeof value === 'number' ? FRACTION : AMOUNT).test(text)
    ? text.replace('.', mark)
    : text;
}

/**
 * A text of the log as the date fields write it: a date stays that day, a time with a zone is read
 * in that of the browser. Any other text stays as it is.
 */
export function logDateText(value: string, pattern: FmcDatePattern): string {
  const match = ISO.exec(value);
  if (!match) return value;
  const [text, year, month, day, hours] = match;
  const utc = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  // 31 February rolls over into March
  if (utc.toISOString().slice(0, 10) !== `${year}-${month}-${day}`) return value;
  if (hours === undefined) return fmcWriteDate(value, pattern);
  const date = new Date(text.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  const local =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return fmcWriteDateTime(local, pattern);
}
