import type { ValidationErrors } from '@angular/forms';
import type { FmcFormTexts } from '@fmc/ui/texts';
import { fmcDatePattern, fmcWriteDateTime, fmcWriteMonth } from './date-text';

/** What `error` of a field takes: one message, several, or none. */
export type FmcFieldError = string | readonly string[] | null | undefined;

/** No empty messages: null for none, the text for one, the list for more. */
export function fmcFieldError(error: FmcFieldError): string | readonly string[] | null {
  const list = (typeof error === 'string' ? [error] : (error ?? [])).filter(Boolean);
  if (list.length > 1) return list;
  return list[0] ?? null;
}

/** Come scrive il campo i valori nei messaggi: numeri e date nella lingua della pagina. */
export interface FmcErrorContext {
  /** Testo dell'obbligatorio proprio del campo (select, casella, file hanno il loro). */
  required: string;
  /** Testo del valore scritto a metà proprio del campo (numero, data, ora). */
  incomplete: string;
  formatNumber: (value: number) => string;
  formatDate: (value: string) => string;
}

/**
 * Le chiavi che il pacchetto conosce, in ordine: il primo errore presente è quello mostrato.
 * Un valore scritto a metà viene prima dell'obbligatorio (il campo non è vuoto: è incompleto).
 * Le chiavi del progetto (es. i requisiti della password) e quelle sconosciute non danno niente:
 * mai un messaggio generico che non dice cosa correggere.
 */
const ORDER = [
  'incomplete',
  'required',
  'email',
  'minlength',
  'maxlength',
  'min',
  'max',
  'minDate',
  'maxDate',
] as const;

type Key = (typeof ORDER)[number];

function message(
  key: Key,
  detail: Record<string, unknown>,
  texts: FmcFormTexts,
  ctx: FmcErrorContext,
): string {
  const num = (name: string) => ctx.formatNumber(Number(detail[name]));
  const date = (name: string) => ctx.formatDate(String(detail[name]));
  switch (key) {
    case 'incomplete':
      return ctx.incomplete;
    case 'required':
      return ctx.required;
    case 'email':
      return texts.email;
    case 'minlength':
      return texts.minlength.replace('{min}', num('requiredLength'));
    case 'maxlength':
      return texts.maxlength.replace('{max}', num('requiredLength'));
    case 'min':
      return texts.min.replace('{min}', num('min'));
    case 'max':
      return texts.max.replace('{max}', num('max'));
    case 'minDate':
      return texts.minDate.replace('{min}', date('min'));
    case 'maxDate':
      return texts.maxDate.replace('{max}', date('max'));
  }
}

/** Messaggio per gli errori di un controllo, o null se nessuna chiave è del pacchetto. */
export function fmcErrorMessage(
  errors: ValidationErrors | null | undefined,
  texts: FmcFormTexts,
  ctx: FmcErrorContext,
): string | null {
  if (!errors) return null;
  const key = ORDER.find((k) => k in errors);
  if (!key) return null;
  const detail = errors[key];
  return message(key, typeof detail === 'object' && detail ? detail : {}, texts, ctx);
}

/**
 * «2026-12-09» o «2026-12-09T10:30» come data (e ora), «2026-12» come mese e anno: scritti come li
 * scrive il campo, con l'anno di quattro cifre che il campo pretende.
 */
export function formatIsoDate(value: string, locale: string): string {
  const pattern = fmcDatePattern(locale);
  return fmcWriteDateTime(value, pattern) || fmcWriteMonth(value, pattern) || value;
}
