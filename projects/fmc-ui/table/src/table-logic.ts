import type { FmcColumn, FmcColumnType, FmcRowAction } from './table-types';

/**
 * Regole della tabella che non toccano il DOM, per provarle da sole: larghezze minime, stato di
 * un'azione di riga, clic che apre la riga.
 */

/**
 * Quanto spazio vuole ogni tipo di colonna per restare leggibile, in px. È la regola che tiene
 * in piedi lo scorrimento laterale: la tabella si adatta alla finestra ma non oltre il punto in
 * cui i campi si accartocciano o escono dal riquadro; sotto quel punto scorre. Il minimo lo
 * fanno le colonne che ci sono davvero: un numero uguale per tutte sarebbe troppo per due
 * colonne e troppo poco per sette.
 */
export const FMC_COLUMN_MIN_WIDTH: Readonly<Record<FmcColumnType, number>> = {
  dot: 70,
  icon: 70,
  image: 76,
  download: 90,
  downloads: 110,
  badge: 100,
  state: 120,
  number: 110,
  money: 110,
  date: 110,
  month: 110,
  datetime: 150,
  datetimestack: 130,
  link: 140,
  text: 170,
  list: 170,
};

/** Per un tipo che non è nell'elenco (un valore che arriva da fuori). */
export const FMC_COLUMN_DEFAULT_MIN_WIDTH = 150;

/** Larghezza di ogni pulsante di azione (40 px compresi gli spazi) e delle colonne di servizio. */
export const FMC_ACTION_WIDTH = 40;
export const FMC_EXPANDER_WIDTH = 44;
export const FMC_SELECT_WIDTH = 44;
/** With `compactSelection`. */
export const FMC_COMPACT_SELECT_WIDTH = 32;
export const FMC_LEADING_WIDTH = 64;

export interface FmcTableExtras {
  /** Quanti pulsanti può avere una riga (la colonna delle azioni, 16 px di respiro compresi). */
  actions?: number;
  expander?: boolean;
  selectable?: boolean;
  compactSelection?: boolean;
  leading?: boolean;
}

/**
 * Larghezza sotto la quale la tabella smette di stringersi e il contenitore scorre. Senza,
 * `width: 100%` la fa accartocciare all'infinito e la barra di scorrimento non compare mai.
 */
export function fmcTableMinWidth(
  columns: readonly Pick<FmcColumn, 'type' | 'minWidth' | 'fit' | 'group'>[],
  extras: FmcTableExtras = {},
): number {
  let total = 0;
  for (const column of columns) {
    // A column as wide as its content reserves nothing: the content itself keeps it open
    const own =
      column.fit || column.group
        ? 0
        : (FMC_COLUMN_MIN_WIDTH[column.type ?? 'text'] ?? FMC_COLUMN_DEFAULT_MIN_WIDTH);
    total += column.minWidth ?? own;
  }
  if (extras.actions) total += extras.actions * FMC_ACTION_WIDTH + 16;
  if (extras.expander) total += FMC_EXPANDER_WIDTH;
  if (extras.selectable) {
    total += extras.compactSelection ? FMC_COMPACT_SELECT_WIDTH : FMC_SELECT_WIDTH;
  }
  if (extras.leading) total += FMC_LEADING_WIDTH;
  return total;
}

export interface FmcActionState {
  /** Falso: l'azione non si disegna per quella riga. */
  visible: boolean;
  /** Vero: si disegna spenta, con `reason`. */
  disabled: boolean;
  /** Il motivo per cui è spenta; sempre presente quando `disabled`. */
  reason: string | null;
}

/**
 * Stato di un'azione per una riga. Disabilitata e senza motivo non esiste (UI65): è disabilitata
 * solo se `disabledReason` dà un testo; una stringa vuota o fatta di spazi vale come nessun motivo.
 */
export function fmcActionState<T extends object>(
  action: Pick<FmcRowAction<T>, 'visible' | 'disabledReason'>,
  row: T,
): FmcActionState {
  if (action.visible && !action.visible(row)) {
    return { visible: false, disabled: false, reason: null };
  }
  const raw = action.disabledReason?.(row);
  const reason = typeof raw === 'string' && raw.trim() ? raw : null;
  return { visible: true, disabled: reason !== null, reason };
}

export type FmcSortState = 'ascending' | 'descending' | 'none';

/** Il valore di `ordering` di una colonna: `sortKey`, altrimenti `key`. */
export function fmcSortKey(column: Pick<FmcColumn, 'key' | 'sortKey'>): string {
  return column.sortKey ?? column.key;
}

/** In che verso è ordinata la colonna, secondo `ordering` (`campo` crescente, `-campo` decrescente). */
export function fmcSortState(
  ordering: string,
  column: Pick<FmcColumn, 'key' | 'sortKey'>,
): FmcSortState {
  const key = fmcSortKey(column);
  if (ordering === key) return 'ascending';
  if (ordering === `-${key}`) return 'descending';
  return 'none';
}

/**
 * Il `ordering` dopo un clic sull'intestazione: nessuno → crescente → decrescente → nessuno. Una
 * colonna diversa da quella ordinata riparte sempre dal crescente.
 */
export function fmcNextOrdering(
  ordering: string,
  column: Pick<FmcColumn, 'key' | 'sortKey'>,
): string {
  const key = fmcSortKey(column);
  switch (fmcSortState(ordering, column)) {
    case 'ascending':
      return `-${key}`;
    case 'descending':
      return '';
    default:
      return key;
  }
}

// Tutto ciò che in una riga ha un gesto proprio: un clic lì non apre la riga. Le celle delle
// azioni e della selezione sono escluse per intero (anche lo spazio attorno ai pulsanti)
const OWN_CLICK_SELECTOR = [
  'a[href]',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[contenteditable=""]',
  '[contenteditable="true"]',
  '[data-fmc-no-toggle]',
  '.fmc-table-actions',
  '.fmc-table-select',
].join(',');

/**
 * Un clic su una riga la apre o la chiude solo se non cade su qualcosa che ha un gesto proprio:
 * un link, un pulsante, un campo, la cella delle azioni o della selezione. `boundary` è la riga:
 * un elemento cliccabile fuori da lei (la tabella dentro un link) non conta.
 */
export function fmcIsRowToggleClick(
  target: EventTarget | null,
  boundary?: Element | null,
): boolean {
  const node = target as Node | null;
  const element = node instanceof Element ? node : (node?.parentElement ?? null);
  if (!element) return false;
  const own = element.closest(OWN_CLICK_SELECTOR);
  if (!own) return true;
  return !!boundary && !boundary.contains(own);
}
