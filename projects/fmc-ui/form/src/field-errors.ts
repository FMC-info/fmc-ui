import type { ValidationErrors } from '@angular/forms';
import type { FmcFormTexts } from '@fmc/ui/texts';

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
 * «2026-12-09» o «2026-12-09T10:30» come data (e ora) nella lingua della pagina; «2026-12» come
 * mese e anno.
 */
export function formatIsoDate(value: string, locale: string): string {
  const [date, time] = value.split('T');
  const [y, m, d] = date.split('-').map(Number);
  if (y && m && /^\d{4}-\d{2}$/.test(value)) {
    const month = new Date(y, m - 1, 1, 12);
    return new Intl.DateTimeFormat(locale, { month: '2-digit', year: 'numeric' }).format(month);
  }
  if (!y || !m || !d) return value;
  // mezzogiorno: nessun fuso orario sposta la data al giorno prima
  const day = new Date(y, m - 1, d, 12);
  const text = new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(day);
  return time ? `${text} ${time}` : text;
}
