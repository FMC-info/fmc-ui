import { pageCount } from '@fmc/ui/paginator';
import {
  fmcBadgeOf,
  fmcFormatCell,
  fmcFormatTime,
  fmcIsEmpty,
  fmcResolve,
  type FmcColumn,
  type FmcFormatContext,
  type FmcTableOptions,
  type FmcTableTexts,
} from '@fmc/ui/table';
import type { FmcDateRange, FmcOption } from '@fmc/ui/form';
import { fmcYearKey } from './crud-period';
import type { FmcCrudConfig, FmcCrudFilter } from './crud-types';

/**
 * Regole della pagina di gestione che non toccano il DOM, per provarle da sole: i parametri
 * dell'elenco, i filtri attivi, le scelte, i testi degli errori del server, le righe del dettaglio.
 */

/** Righe per pagina all'inizio e scelte del paginatore (il massimo del backend è 500). */
export const FMC_CRUD_PAGE_SIZE = 50;
export const FMC_CRUD_PAGE_SIZE_OPTIONS: readonly number[] = [25, 50, 100, 200];

/** Pausa, in millisecondi, dall'ultimo tasto di un filtro di testo prima di chiedere l'elenco. */
export const FMC_CRUD_FILTER_DEBOUNCE_MS = 350;

/** Un valore `null`, `undefined` o `''` non va in query. */
export type FmcCrudParamValue = string | number | null | undefined;
export type FmcCrudParams = Record<string, string | number>;

export interface FmcListParamsInput {
  /**
   * `fixedParams` della configurazione: vincono sui `defaults`, sui filtri propri e su quelli della
   * pagina che ospita. `page`, `page_size` e `ordering` della pagina vincono su di loro quando la
   * pagina li imposta (elenco paginato, ordinamento attivo); altrimenti passa il valore fisso.
   */
  fixed?: Readonly<Record<string, FmcCrudParamValue>>;
  /** I filtri della pagina che ospita un elenco incorporato: si sommano ai propri. */
  external?: Readonly<Record<string, FmcCrudParamValue>>;
  /** I valori dei filtri propri, già applicati (anche vuoti: un filtro svuotato non torna al suo default). */
  filters?: Readonly<Record<string, FmcCrudParamValue>>;
  /** `defaultFilters`: valgono solo per i filtri che non sono in `filters`. */
  defaults?: Readonly<Record<string, FmcCrudParamValue>>;
  paginated?: boolean;
  page?: number;
  pageSize?: number;
  /** `campo` o `-campo`; vuoto = nessun ordinamento. */
  ordering?: string;
}

function present(source: Readonly<Record<string, FmcCrudParamValue>> | undefined): FmcCrudParams {
  const out: FmcCrudParams = {};
  for (const [key, value] of Object.entries(source ?? {})) {
    if (value !== null && value !== undefined && value !== '') out[key] = value;
  }
  return out;
}

/**
 * I parametri di query dell'elenco. Dal più debole al più forte: i `defaults` (solo per i filtri
 * mai toccati), i filtri propri, i filtri della pagina che ospita, i `fixed`. Poi, **sopra tutto**,
 * `page` e `page_size` se l'elenco è paginato e `ordering` se c'è: un `fixed` con questi nomi non li
 * copre (un ordinamento fisso si dà con `defaultOrdering`). I valori vuoti sono tolti.
 */
export function fmcListParams(input: FmcListParamsInput): FmcCrudParams {
  const filters = input.filters ?? {};
  const untouched = Object.fromEntries(
    Object.entries(input.defaults ?? {}).filter(([key]) => !(key in filters)),
  );
  const params: FmcCrudParams = {
    ...present(untouched),
    ...present(filters),
    ...present(input.external),
    ...present(input.fixed),
  };
  if (input.paginated) {
    params['page'] = input.page ?? 1;
    params['page_size'] = input.pageSize ?? FMC_CRUD_PAGE_SIZE;
  }
  if (input.ordering) params['ordering'] = input.ordering;
  return params;
}

/** Due elenchi di parametri uguali? Per non rifare la richiesta di un elenco che non è cambiato. */
export function fmcSameParams(a: FmcCrudParams, b: FmcCrudParams): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

/** I filtri sono diversi da quelli di partenza? Vuoto e mancante sono la stessa cosa. */
export function fmcFiltersChanged(
  values: Readonly<Record<string, string>>,
  defaults: Readonly<Record<string, string>> = {},
): boolean {
  const keys = new Set([...Object.keys(values), ...Object.keys(defaults)]);
  return [...keys].some((key) => (values[key] ?? '') !== (defaults[key] ?? ''));
}

/** A range filter with its two ends; without `keyTo` there is only a start. */
export function fmcIsRangeFilter(filter: Pick<FmcCrudFilter, 'type' | 'keyTo'>): boolean {
  return (filter.type === 'date-range' || filter.type === 'datetime-range') && !!filter.keyTo;
}

/** How many filters of the bar have a value; a range and a period count once. */
export function fmcActiveFilters(
  filters: readonly Pick<FmcCrudFilter, 'key' | 'keyTo' | 'yearKey' | 'type'>[],
  values: Readonly<Record<string, string>>,
): number {
  return filters.filter(
    (filter) =>
      !!values[filter.key] ||
      (fmcIsRangeFilter(filter) && !!values[filter.keyTo!]) ||
      (filter.type === 'period' && !!values[fmcYearKey(filter)]),
  ).length;
}

/** The values of the range filters as their fields take them, by `key`; null with no end. */
export function fmcRangeValues(
  filters: readonly FmcCrudFilter[],
  values: Readonly<Record<string, string>>,
): Record<string, FmcDateRange | null> {
  return Object.fromEntries(
    filters.filter(fmcIsRangeFilter).map((filter) => {
      const from = values[filter.key] || null;
      const to = values[filter.keyTo!] || null;
      return [filter.key, from || to ? { from, to } : null];
    }),
  );
}

/**
 * The filters to ask the list with: `values`, but a range or a date in `wrong` keeps what was last
 * asked, so that a wrong one never reaches the server, also when another filter changes.
 */
export function fmcKeepApplied(
  values: Readonly<Record<string, string>>,
  applied: Readonly<Record<string, string>>,
  wrong: readonly Pick<FmcCrudFilter, 'key' | 'keyTo'>[],
): Record<string, string> {
  const next = { ...values };
  for (const { key, keyTo } of wrong) {
    for (const name of keyTo ? [key, keyTo] : [key]) {
      if (name in applied) next[name] = applied[name];
      else delete next[name];
    }
  }
  return next;
}

/** Le scelte del paginatore, con quella in uso anche se la configurazione non la elenca, in ordine. */
export function fmcPageSizes(options: readonly number[] | undefined, current: number): number[] {
  const sizes = new Set([...(options ?? FMC_CRUD_PAGE_SIZE_OPTIONS), current]);
  return [...sizes].sort((a, b) => a - b);
}

/** Il paginatore compare solo se c'è più di una pagina alla misura più piccola (su elenchi piccoli niente). */
export function fmcShowPager(paginated: boolean, count: number, sizes: readonly number[]): boolean {
  return paginated && sizes.length > 0 && count > Math.min(...sizes);
}

/** L'ultima pagina possibile per `count` righe. */
export function fmcLastPage(count: number, pageSize: number): number {
  return pageCount(count, pageSize);
}

/** Le scelte di un filtro, con i valori in stringa come quelli dei parametri di query. */
export function fmcFilterOptions(
  filter: Pick<FmcCrudFilter, 'options'>,
  loaded: readonly FmcOption[] | undefined,
): FmcOption<string>[] {
  return (filter.options ?? loaded ?? []).map((option) => ({
    ...option,
    value: String(option.value),
  }));
}

/** Una scelta da un record dell'endpoint di un filtro: `optionMap`, o `id` per valore e testo. */
export function fmcFilterChoice(filter: Pick<FmcCrudFilter, 'optionMap'>, row: unknown): FmcOption {
  if (filter.optionMap) return filter.optionMap(row);
  const id = (row as { id?: string | number } | null)?.id ?? '';
  return { value: id, label: String(id) };
}

/**
 * Le opzioni della tabella di una pagina: `table` della configurazione, con il nome accessibile
 * (il titolo) e ciò che la pagina decide da `canView`, `canCopy`, `canEdit`, `canDelete` e
 * `rowActions`. Modifica ed elimina ci sono se la configurazione non le spegne; dettaglio e copia no.
 */
export function fmcTableOptions<T extends object>(
  config: Pick<
    FmcCrudConfig<T>,
    'title' | 'table' | 'canView' | 'canCopy' | 'canEdit' | 'canDelete' | 'rowActions'
  >,
  emptyText: string,
): FmcTableOptions<T> {
  return {
    ...config.table,
    label: config.table?.label ?? config.title,
    emptyText: config.table?.emptyText ?? emptyText,
    canView: config.canView ?? false,
    canCopy: config.canCopy ?? false,
    canEdit: config.canEdit ?? true,
    canDelete: config.canDelete ?? true,
    rowActions: config.rowActions,
  };
}

/**
 * Il nome di un record nelle conferme: `deleteName`, poi `table.rowName`, poi il testo della
 * prima colonna di testo; vuoto se non c'è niente da dire.
 */
export function fmcRecordName<T extends object>(
  config: Pick<FmcCrudConfig<T>, 'columns' | 'deleteName' | 'table'>,
  row: T,
): string {
  const given = config.deleteName ?? config.table?.rowName;
  if (given) return given(row);
  const column = config.columns.find((c) => c.type === undefined || c.type === 'text');
  const value = column ? fmcResolve(row, column.key) : undefined;
  return fmcIsEmpty(value) ? '' : String(value);
}

/**
 * Il testo che il server dà per un errore di richiesta: `detail` di un `400` (anche il
 * `ProtectedError` con i record collegati), `403` o `409`. `null` se non c'è, e si usa il testo
 * del pacchetto.
 */
export function fmcErrorDetail(err: unknown): string | null {
  const { status, error } = (err ?? {}) as { status?: number; error?: unknown };
  if (status !== 400 && status !== 403 && status !== 409) return null;
  const detail = (error as { detail?: unknown } | null)?.detail;
  return typeof detail === 'string' && detail.trim() ? detail : null;
}

/**
 * Il testo di un elenco che non si carica. Un `400` che nomina un parametro (un filtro con un
 * valore che il backend non converte) dice quale filtro, con la sua etichetta, invece di lasciare
 * l'elenco vuoto senza spiegazioni; altrimenti `fallback`.
 */
export function fmcListErrorText(
  err: unknown,
  filters: readonly Pick<FmcCrudFilter, 'key' | 'keyTo' | 'yearKey' | 'type' | 'label'>[],
  fallback: string,
): string {
  const { status, error } = (err ?? {}) as { status?: number; error?: unknown };
  if (status !== 400 || !error || typeof error !== 'object' || Array.isArray(error)) {
    return fallback;
  }
  const parts: string[] = [];
  for (const [key, value] of Object.entries(error as Record<string, unknown>)) {
    const messages = (Array.isArray(value) ? value : [value]).filter(
      (m): m is string => typeof m === 'string' && !!m.trim(),
    );
    if (!messages.length) continue;
    if (key === 'detail' || key === 'non_field_errors') {
      parts.push(messages.join(' '));
      continue;
    }
    const label =
      filters.find(
        (f) => f.key === key || f.keyTo === key || (f.type === 'period' && fmcYearKey(f) === key),
      )?.label ?? key;
    parts.push(`${label}: ${messages.join(' ')}`);
  }
  return parts.join(' ') || fallback;
}

/** Una riga del dettaglio in sola lettura: l'etichetta della colonna e il suo testo. */
export interface FmcDetailRow {
  label: string;
  value: string;
}

const DETAIL_SKIPPED = new Set(['image', 'icon', 'download', 'downloads']);

/**
 * Il dettaglio di una riga: una coppia etichetta e testo per ogni colonna, come la tabella la
 * scrive. Immagini, icone e file non si ripetono; un valore vuoto è `emptyLabel` o «—».
 */
export function fmcDetailRows<T extends object>(
  columns: readonly FmcColumn<T>[],
  row: T,
  context: FmcFormatContext,
  texts: Pick<FmcTableTexts, 'yes' | 'no'>,
): FmcDetailRow[] {
  const out: FmcDetailRow[] = [];
  for (const column of columns) {
    const type = column.type ?? 'text';
    if (DETAIL_SKIPPED.has(type)) continue;
    const raw = fmcResolve(row, column.key);
    let value: string;
    if (type === 'badge' || type === 'state' || type === 'dot') {
      value = fmcBadgeOf(column, row, texts).label;
    } else if (type === 'list') {
      value = Array.isArray(raw) ? raw.map(String).join(', ') : '';
    } else {
      value = fmcFormatCell(column, row, context);
      if (type === 'datetimestack' && value) {
        value = `${value} ${fmcFormatTime(column, row, context)}`.trim();
      }
      if (value && column.suffix) value += column.suffix;
    }
    out.push({ label: column.label, value: value || (column.emptyLabel ?? '—') });
  }
  return out;
}
