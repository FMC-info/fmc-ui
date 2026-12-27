// Eccezione A11: le righe delle liste a scelta (`optionMap`) sono oggetti di cui la pagina non sa
// niente, e un tipo fisso farebbe fallire la funzione scritta nella configurazione del progetto.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { FmcOption } from '@fmc/ui/form';
import type {
  FmcFieldDependency,
  FmcFormCell,
  FmcFormOwnPassword,
  FmcRecordNameOf,
  FmcSavedAway,
} from '@fmc/ui/meta-form';
import type { FmcPeriodChoice, FmcYearLimits } from '@fmc/ui/period-memory';
import type {
  FmcColumn,
  FmcDownloadEvent,
  FmcRowAction,
  FmcRowPredicate,
  FmcTableOptions,
} from '@fmc/ui/table';

/**
 * Tipi di @fmc/ui/crud: la configurazione della pagina di gestione. Niente dominio del progetto
 * (K06): endpoint, nomi dei campi, etichette e permessi li scrive chi usa la pagina, in un file
 * `<dominio>.config.ts` di poche righe (U02).
 */

/**
 * `search`: free search of the list (U27), like `text` but with no visible label. `date-range` and
 * `datetime-range`: two ends, of days or of days with their time, sent as `key` and `keyTo`.
 * `period`: the period picker, a month and a year sent as `key` and `yearKey`.
 */
export type FmcCrudFilterType =
  'text' | 'search' | 'select' | 'date' | 'date-range' | 'datetime-range' | 'period';

/** Un filtro della barra: diventa un parametro di query con il valore scritto o scelto. */
export interface FmcCrudFilter {
  /** Nome del parametro di query (`search`, `status`); per gli intervalli l'inizio. */
  key: string;
  label: string;
  /** Senza, `text`: ricerca per testo, che parte dopo una breve pausa dall'ultimo tasto. */
  type?: FmcCrudFilterType;
  /** `text`: suggerimento nel campo (es. la sintassi dei caratteri jolly); senza, quello di `FMC_CRUD_TEXTS`. */
  placeholder?: string;
  /** `select`: le scelte scritte nella configurazione. */
  options?: readonly FmcOption[];
  /** `select`: oppure le scelte da un endpoint (una chiave esterna), tutte le pagine. */
  optionsPath?: string;
  /** `select` con `optionsPath`: come un record dell'endpoint diventa una scelta; senza, `id` per valore e testo. */
  optionMap?: (row: any) => FmcOption;
  /** `select`: testo della voce vuota («nessun filtro»); senza, quello di `FMC_CRUD_TEXTS`. */
  emptyLabel?: string;
  /** `date-range` e `datetime-range`: il parametro dell'estremo finale (`date_to`). */
  keyTo?: string;
  /** `period`: the parameter of the year (default `year`); `key` is that of the month. */
  yearKey?: string;
  /** `period`: the modes of the picker; default `month` and `year`. */
  modes?: readonly FmcPeriodChoice[];
  /** `period`: the mode while nothing is remembered, and of «Reset»; default `month`. */
  startMode?: FmcPeriodChoice;
  /** `period`: the years that can be chosen. */
  years?: FmcYearLimits;
  /** Columns out of twelve on the wide grid; with one filter giving it, the bar is a grid. */
  span?: number;
  /** Empty columns left before the filter, on the wide grid only; it also turns the grid on. */
  offset?: number;
}

/** La finestra di conferma di un'azione di riga. `{name}` nel messaggio è il nome del record. */
export interface FmcCrudConfirm {
  title: string;
  message: string;
  /** Testo del pulsante; senza, quello di `FMC_CRUD_TEXTS`. */
  confirmLabel?: string;
  /** Suggestion of that button (U41): what confirming does; without, a generic one. */
  confirmTip?: string;
  /** Pulsante in rosso e focus su «Annulla». */
  danger?: boolean;
}

/**
 * Azione per riga. Con `action` la esegue la pagina: POST a `<path><id>/<action>/`, toast e
 * ricarica; senza, la pagina emette solo `(rowAction)` e se ne occupa chi la ospita.
 */
export interface FmcCrudRowAction<T extends object = object> extends FmcRowAction<T> {
  /** Il segmento dopo l'id, senza barre (`mfa-reset`). */
  action?: string;
  /** Senza, il POST parte subito; con, dopo la conferma. */
  confirm?: FmcCrudConfirm;
  /** Testo del toast di esito; senza, quello di `FMC_CRUD_TEXTS`. */
  doneMessage?: string;
}

/** Il form di creazione e modifica, generato dai metadati `OPTIONS` (`fmc-meta-form`). */
export interface FmcCrudFormOptions {
  cells?: Readonly<Record<string, FmcFormCell>>;
  dependencies?: readonly FmcFieldDependency[];
  groupNotes?: Readonly<Record<string, string>>;
  lockedFields?: readonly string[];
  /** Extra locked fields for the open record (`null` on create or copy), added to `lockedFields`. */
  lockedFieldsFor?: (record: Readonly<Record<string, unknown>> | null) => readonly string[];
  /** Password of who acts, asked in the form only for the edits its rule names (AU13). */
  ownPassword?: FmcFormOwnPassword;
  /** Told a save that ends after the page is left, when `(saved)` cannot (`FmcSavedAway`). */
  savedAway?: FmcSavedAway;
  /**
   * The record in the message of a save that ends after the page is left, from the values of the
   * form; without, the name of the row edited, or the first text of a new one.
   */
  recordName?: FmcRecordNameOf;
  /** Larghezza della finestra (CSS); senza, `min(960px, 96vw)`. */
  width?: string;
}

/** Le opzioni della tabella che la pagina decide da sé, da `canView`, `canCopy`, `canEdit`, `canDelete` e `rowActions`. */
export type FmcCrudTableOptions<T extends object = object> = Omit<
  FmcTableOptions<T>,
  'canView' | 'canCopy' | 'canEdit' | 'canDelete' | 'rowActions'
>;

export interface FmcCrudConfig<T extends object = object> {
  title: string;
  /** Heading of the title: 2 where the page around already has its `h1` (two lists). Default 1. */
  titleLevel?: 1 | 2;
  subtitle?: string;
  /** Risorsa come in `FmcCrudApi` (`clients/`, senza barra iniziale e con quella finale). */
  path: string;
  /** Il nome di un record, per i titoli («Modifica {singular}»). */
  singular: string;
  /**
   * Testo intero del pulsante e della finestra di creazione («Nuovo cliente»): «Nuovo» più il nome
   * sbaglierebbe il genere. Senza, quello di `FMC_CRUD_TEXTS`.
   */
  newLabel?: string;
  /** Suggestion of that button (U41): what it does, not its name; without, a generic one. */
  newTip?: string;
  columns: readonly FmcColumn<T>[];
  filters?: readonly FmcCrudFilter[];
  /**
   * Default `false`: the filter bar is closed behind a button with the number of filters set,
   * «Reset» beside it; it opens by itself when `initialFilters` has a filter.
   * Any `initialFilters`, also one the project writes rather than reads from the address.
   */
  collapsibleFilters?: boolean;

  /** Default `true`. */
  canCreate?: boolean;
  /** Default `true`; una funzione decide riga per riga. */
  canEdit?: FmcRowPredicate<T>;
  /** Default `true`. */
  canDelete?: FmcRowPredicate<T>;
  /** Default `false`: il dettaglio in sola lettura delle colonne, in una finestra. */
  canView?: FmcRowPredicate<T>;
  /** Default `false`: apre il form di creazione precompilato con la riga. */
  canCopy?: FmcRowPredicate<T>;
  /** Il form lo fa chi ospita la pagina: `createRequested`, `editRequested` e `copyRequested` al posto della finestra. */
  externalForm?: boolean;
  /** The host deletes: the button emits `removeRequested`, with no dialog or request. */
  externalDelete?: boolean;
  /** Told a deletion that ends after the page is left, when `(removed)` cannot. */
  removedAway?: (row: T) => void;

  /** Elenco paginato (`page`, `page_size`) con il paginatore sotto la tabella. */
  paginated?: boolean;
  /** Righe per pagina all'inizio; default 50. */
  pageSize?: number;
  /** Le scelte del paginatore; default 25, 50, 100, 200. */
  pageSizeOptions?: readonly number[];
  /** Ordinamento all'inizio (`campo` o `-campo`), per le colonne `sortable`. */
  defaultOrdering?: string;

  form?: FmcCrudFormOptions;
  table?: FmcCrudTableOptions<T>;
  rowActions?: readonly FmcCrudRowAction<T>[];
  /**
   * Da dove si scarica il file di una colonna `download`/`downloads` (D50): il percorso relativo
   * come in `FmcCrudApi`, o `null` per non fare niente. Senza, `<path><id>/download/`.
   */
  downloadPath?: (event: FmcDownloadEvent<T>) => string | null;

  /**
   * Parametri sempre inviati (es. un tipo fisso per una rotta); vincono su `defaultFilters`, sui
   * filtri dell'elenco e su `externalFilters`. `page`, `page_size` e `ordering` della pagina
   * vincono su un valore qui quando la pagina li imposta (elenco paginato, ordinamento attivo);
   * altrimenti passa il valore fisso. `defaultOrdering` è l'ordinamento di partenza, non fisso.
   */
  fixedParams?: Readonly<Record<string, string | number>>;
  /** Valori con cui partono i filtri, anche dopo «Reset». */
  defaultFilters?: Readonly<Record<string, string>>;
  /**
   * Elenco dentro un'altra pagina: niente intestazione né filtri propri. I filtri li dà la pagina
   * con `externalFilters`, e vale per più elenchi affiancati, ognuno con la sua paginazione (UI66).
   */
  embedded?: boolean;
  /** Il nome di un record nelle conferme; senza, `table.rowName` e poi la prima colonna di testo. */
  deleteName?: (row: T) => string;
}
