import { fmcWriteDate, fmcWriteDateTime, type FmcDatePattern } from '@fmc/ui/form';

// A whole value in ISO, as the backend writes a date or a date with its time
const ISO =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

const pad = (n: number) => String(n).padStart(2, '0');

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
