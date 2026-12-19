import { formatCurrency, formatDate, formatNumber, getCurrencySymbol } from '@angular/common';
import type { FmcTableTexts } from '@fmc/ui/texts';
import type { FmcTableFormats } from './table-format';
import type { FmcBadgeVariant, FmcColumn } from './table-types';

/**
 * Funzioni pure sui valori delle celle: leggere un campo, scrivere un valore nel formato della
 * colonna, scegliere colore ed etichetta di un badge. Nessun DOM e nessun `inject()`: si provano
 * con un `locale` registrato (`registerLocaleData`) e basta.
 */

/** Legge un campo di una riga; con il punto per i campi annidati (`team.name`). */
export function fmcResolve(row: object, key: string): unknown {
  let current: unknown = row;
  for (const part of key.split('.')) {
    if (current === null || current === undefined) return current;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function fmcIsEmpty(value: unknown): boolean {
  return (
    value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)
  );
}

/** Un numero da un valore dell'API (le cifre decimali di DRF arrivano come stringa); `null` se non lo è. */
export function fmcToNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function safeDate(value: unknown, format: string, locale: string): string {
  if (fmcIsEmpty(value)) return '';
  try {
    return formatDate(value as string | number | Date, format, locale);
  } catch {
    // Una data illeggibile non deve rompere la tabella: la cella resta vuota
    return '';
  }
}

export interface FmcFormatContext {
  locale: string;
  formats: FmcTableFormats;
}

/**
 * Il testo di una cella dei tipi `text`, `number`, `money`, `date`, `datetime`, `datetimestack`
 * (la sola data) e `month`. Con `column.format` il testo lo dà la colonna. Un valore vuoto o
 * illeggibile dà `''`: l'eventuale `emptyLabel` lo mette il template.
 */
export function fmcFormatCell<T extends object>(
  column: FmcColumn<T>,
  row: T,
  context: FmcFormatContext,
): string {
  const value = fmcResolve(row, column.key);
  if (column.format) return column.format(value, row);
  const { locale, formats } = context;
  switch (column.type ?? 'text') {
    case 'number': {
      const n = fmcToNumber(value);
      return n === null ? '' : formatNumber(n, locale, column.digits ?? formats.digits);
    }
    case 'money': {
      const n = fmcToNumber(value);
      if (n === null) return '';
      const code = column.currency ?? formats.currency;
      return formatCurrency(
        n,
        locale,
        getCurrencySymbol(code, 'narrow', locale),
        code,
        column.digits,
      );
    }
    case 'date':
    case 'datetimestack':
      return safeDate(value, column.dateFormat ?? formats.date, locale);
    case 'datetime':
      return safeDate(value, column.dateFormat ?? formats.datetime, locale);
    case 'month':
      return safeDate(value, column.dateFormat ?? formats.month, locale);
    default:
      return fmcIsEmpty(value) ? '' : String(value);
  }
}

/** L'ora sotto la data di una colonna `datetimestack`. */
export function fmcFormatTime<T extends object>(
  column: FmcColumn<T>,
  row: T,
  context: FmcFormatContext,
): string {
  return safeDate(fmcResolve(row, column.key), context.formats.time, context.locale);
}

export interface FmcBadge {
  label: string;
  variant: FmcBadgeVariant;
}

/**
 * Etichetta e colore di un badge. `state`, `dot` e il badge sotto `datetimestack` leggono il
 * codice (`stateKey` o `key`) e lo cercano in `states`; il badge `badge` è vero/falso.
 */
export function fmcBadgeOf<T extends object>(
  column: FmcColumn<T>,
  row: T,
  texts: Pick<FmcTableTexts, 'yes' | 'no'>,
): FmcBadge {
  if (column.type === 'badge') {
    const on = !!fmcResolve(row, column.key);
    return on
      ? { label: column.trueLabel ?? texts.yes, variant: 'success' }
      : { label: column.falseLabel ?? texts.no, variant: column.falseVariant ?? 'neutral' };
  }
  const code = String(fmcResolve(row, column.stateKey ?? column.key) ?? '');
  const label = column.labelKey ? fmcResolve(row, column.labelKey) : code;
  return {
    label: fmcIsEmpty(label) ? '' : String(label),
    variant: column.states?.[code] ?? 'neutral',
  };
}

/** Classi di Bootstrap Icons da un nome (`pencil` o `bi-pencil`); solo caratteri di un nome di classe. */
export function fmcIconClass(value: unknown): string {
  const name = String(value ?? '')
    .trim()
    .replace(/^bi-/, '');
  return /^[a-z0-9-]+$/.test(name) ? `bi bi-${name}` : 'bi bi-dash';
}

/** Testo di un documento di una colonna `download`/`downloads`. */
export function fmcDocLabel(doc: unknown, fallback: string): string {
  if (doc && typeof doc === 'object') {
    const { title, filename, id } = doc as Record<string, unknown>;
    const text = title || filename || id;
    if (text) return String(text);
  }
  return typeof doc === 'string' && doc ? doc : fallback;
}
