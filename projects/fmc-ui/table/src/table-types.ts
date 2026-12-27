/**
 * Tipi di @fmc/ui/table: la configurazione che il progetto passa alla tabella. Niente dominio
 * del progetto (K06): i nomi delle chiavi, le etichette e gli stati li scrive chi usa la tabella.
 *
 * Le righe sono oggetti qualsiasi (`T extends object`): la tabella le legge solo con le chiavi
 * delle colonne (anche annidate, con il punto) e con `rowKey` (di default `id`).
 */

/** Colori dei badge e dei pallini: i nomi delle varianti di DaisyUI, con i token del sito. */
export type FmcBadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'primary';

export type FmcColumnType =
  | 'text'
  | 'number'
  | 'money'
  | 'date'
  | 'datetime'
  | 'datetimestack'
  | 'month'
  | 'badge'
  | 'state'
  | 'dot'
  | 'icon'
  | 'image'
  | 'link'
  | 'download'
  | 'downloads'
  | 'list';

export type FmcAlign = 'left' | 'center' | 'right';

/** A short text, an icon or both, beside a badge (`badgeNote` of a column). */
export interface FmcBadgeNote {
  text?: string;
  /** Bootstrap Icons without prefix (`info-circle`). */
  icon?: string;
  /** The whole sentence: in a bubble and in the name of the mark. A note with no text needs it. */
  tip?: string;
  /** On a line of its own under the badge. */
  below?: boolean;
  /** Colour of the text; without, `info`. */
  variant?: FmcBadgeVariant;
}

export interface FmcColumn<T extends object = object> {
  /** Campo della riga; con il punto per i campi annidati (`team.name`). */
  key: string;
  label: string;
  /** Tipo di cella; senza, `text`. */
  type?: FmcColumnType;
  /** Senza, a destra per `number` e `money`, a sinistra per gli altri. */
  align?: FmcAlign;
  /** Larghezza minima in px; senza, quella del tipo (`FMC_COLUMN_MIN_WIDTH`). */
  minWidth?: number;
  /**
   * As wide as its content: no minimum is reserved (`minWidth` still counts, if given) and no spare
   * room is taken, which goes to the columns without `fit`. Cells stay on one line, the header wraps.
   */
  fit?: boolean;
  /** With `fit` or `group`: the widest the content gets, in px; beyond it the text wraps. */
  maxWidth?: number;
  /**
   * With `maxWidth`: one line cut with «…» in place of wrapping. Where it is really cut the cell
   * takes the focus and shows in a bubble what it holds. On touch screens, which open no bubble,
   * the text wraps instead.
   */
  truncate?: boolean;
  /**
   * Neighbouring columns with the same name stand as a small table of figures: close to each other,
   * aligned right, digits of one width, a line at the two sides. It implies `fit`.
   */
  group?: string;
  /** `text`: chiave di un secondo testo, più piccolo e tenue, sotto il valore. */
  sub?: string;
  /** Testo a spaziatura fissa (codici). */
  mono?: boolean;
  bold?: boolean;
  /** Testo aggiunto dopo il valore (` h`, ` kg`). Un'unità è un nome proprio: non va in i18n (G04). */
  suffix?: string;
  /** Conserva gli a capo del valore. */
  preline?: boolean;
  /** Testo (tenue) al posto di un valore vuoto. */
  emptyLabel?: string;
  /** `state`, `dot`, `datetimestack`: codice del valore → colore. */
  states?: Record<string, FmcBadgeVariant>;
  /** `state`, `dot`: chiave da cui leggere il testo (es. `status_display`); senza, il codice. */
  labelKey?: string;
  /** `datetimestack`: chiave del codice di stato mostrato come badge sotto data e ora. */
  stateKey?: string;
  /** `badge`, `state`, `datetimestack`: a mark beside the badge of the row; `null` = none. */
  badgeNote?: (row: T) => FmcBadgeNote | null;
  /** `badge` (vero/falso): testi e colore del falso; senza, «Yes»/«No» di `FMC_TABLE_TEXTS`. */
  trueLabel?: string;
  falseLabel?: string;
  falseVariant?: FmcBadgeVariant;
  /** Testo della cella al posto di quello del tipo (tipi di testo, numeri, date). */
  format?: (value: unknown, row: T) => string;
  /** `date`, `datetime`, `datetimestack`, `month`: formato di `formatDate` al posto di quello di `FMC_TABLE_FORMATS`. */
  dateFormat?: string;
  /** `number`, `money`: cifre di `formatNumber` (es. `1.0-2`). */
  digits?: string;
  /** `money`: codice della valuta (es. `EUR`) al posto di quello di `FMC_TABLE_FORMATS`. */
  currency?: string;
  /** Aiuto dell'intestazione: un pallino «?» con il testo in un suggerimento. */
  help?: string;
  /** `link`, `download`, `downloads`: testo del collegamento; senza, il valore (o «Open»). */
  linkLabel?: string;
  /** `download`, `downloads`: icona (Bootstrap Icons, es. `file-pdf`); senza, `download`. */
  linkIcon?: string;
  /**
   * L'intestazione è un pulsante che ordina (nessuno, crescente, decrescente) con `ordering` e
   * `orderingChange` della tabella: la tabella non riordina le righe, lo fa chi le dà.
   */
  sortable?: boolean;
  /** Valore di `ordering` per questa colonna, se diverso da `key` (es. `team__name`). */
  sortKey?: string;
}

/** Un documento di una colonna `downloads` (o il valore di una `download`). */
export interface FmcDownloadDoc {
  id?: string | number;
  title?: string;
  filename?: string;
}

export type FmcActionVariant = 'default' | 'primary' | 'success' | 'warning' | 'error' | 'info';

/**
 * Azione per riga oltre a vedi/copia/modifica/elimina. Un'azione disabilitata dice sempre il
 * motivo (UI65): `disabledReason` restituisce il testo, e con il testo l'azione è disabilitata.
 */
export interface FmcRowAction<T extends object = object> {
  key: string;
  /** Nome del pulsante di sola icona (`aria-label`). */
  label: string;
  /**
   * Suggestion of the button (U41): a sentence that says what it does, not its name again. Without
   * it the button has no bubble and, in development, the table says so once in the console.
   */
  tip?: string | ((row: T) => string | null);
  /** Icona di Bootstrap Icons senza prefisso (`shield-x`). */
  icon: string;
  variant?: FmcActionVariant;
  /** Falso: l'azione non si disegna per quella riga. */
  visible?: (row: T) => boolean;
  /** Il motivo per cui la riga non può fare l'azione; `null` (o vuoto): si può. */
  disabledReason?: (row: T) => string | null;
  /** Dove si legge il motivo: nel suggerimento (default, per le icone) o come testo accanto. */
  reasonDisplay?: 'tooltip' | 'text';
}

export type FmcRowPredicate<T extends object = object> = boolean | ((row: T) => boolean);

export interface FmcTableOptions<T extends object = object> {
  /** Nome accessibile della tabella e della regione che scorre (di solito il titolo della pagina). */
  label?: string;
  /** Campo che identifica la riga (selezione, righe aperte); di default `id`. */
  rowKey?: string;
  /** Nome di una riga per i lettori di schermo (selezione, espansione); senza, il numero. */
  rowName?: (row: T) => string;
  /** Righe che si aprono mostrando il dettaglio (`fmcRowDetail`). */
  expandable?: boolean;
  /** Solo le righe per cui è vero (es. solo se il messaggio è lungo). */
  expandableWhen?: (row: T) => boolean;
  /** `single`: aprendone una si chiude l'altra (default). */
  expandMode?: 'single' | 'multiple';
  selectable?: boolean;
  /** With `selectable`: a narrower column of the boxes, closer to the first one. */
  compactSelection?: boolean;
  /** Righe che non si possono scegliere: niente casella e fuori da «seleziona tutte». */
  selectableRow?: (row: T) => boolean;
  /** Classi in più per una riga (es. `line-through` per un annullato). */
  rowClass?: (row: T) => string | null;
  /** `scroll` (default): la tabella scorre di lato. `cards`: sul telefono ogni riga è una scheda. */
  mobile?: 'scroll' | 'cards';
  canView?: FmcRowPredicate<T>;
  canCopy?: FmcRowPredicate<T>;
  canEdit?: FmcRowPredicate<T>;
  canDelete?: FmcRowPredicate<T>;
  /** Why the row cannot be edited or deleted (UI65): the button stays, disabled, with the reason. */
  editDisabledReason?: (row: T) => string | null;
  deleteDisabledReason?: (row: T) => string | null;
  rowActions?: readonly FmcRowAction<T>[];
  /**
   * The column of the actions stays in view at the right while the table scrolls sideways. Under
   * 640 px its buttons wrap in a narrow box. With `mobile: 'cards'` the cards have no sideways
   * scroll, and nothing is fixed there.
   */
  stickyActions?: boolean;
  /** Testo della tabella vuota, al posto di quello di `FMC_TABLE_TEXTS`. */
  emptyText?: string;
  /** Nome (solo per i lettori di schermo) dell'intestazione della cella iniziale `fmcLeadingCell`. */
  leadingLabel?: string;
}

/** Il clic su una colonna `download`/`downloads`: la riga, la colonna e il documento scelto. */
export interface FmcDownloadEvent<T extends object = object> {
  row: T;
  column: FmcColumn<T>;
  /** Il valore della cella (`download`) o il documento scelto (`downloads`). */
  doc: unknown;
}

export interface FmcRowActionEvent<T extends object = object> {
  action: FmcRowAction<T>;
  row: T;
}
