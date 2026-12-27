import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  contentChildren,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  isDevMode,
  LOCALE_ID,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { FMC_TABLE_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import {
  FmcBadge,
  fmcBadgeOf,
  fmcDocLabel,
  fmcFormatCell,
  fmcFormatTime,
  fmcIconClass,
  fmcIsEmpty,
  fmcResolve,
} from './cell-values';
import { FmcCell, FmcCellContext, FmcLeadingCell, FmcRowDetail } from './table-templates';
import {
  FMC_ACTION_WIDTH,
  FmcActionState,
  fmcActionState,
  fmcIsRowToggleClick,
  fmcNextOrdering,
  fmcSortState,
  fmcTableMinWidth,
  type FmcSortState,
} from './table-logic';
import { FMC_TABLE_FORMATS, fmcTableFormat } from './table-format';
import type {
  FmcActionVariant,
  FmcAlign,
  FmcBadgeNote,
  FmcBadgeVariant,
  FmcColumn,
  FmcDownloadEvent,
  FmcRowAction,
  FmcRowActionEvent,
  FmcRowPredicate,
  FmcTableOptions,
} from './table-types';

/**
 * Scheletro della tabella guidato da una configurazione (U03, UI65): il progetto passa le
 * colonne, le righe e le opzioni, e per le eccezioni proietta modelli (`fmcCell`, `fmcRowDetail`,
 * `fmcLeadingCell`) invece di toccare lo scheletro (K01, K02).
 *
 *   <fmc-data-table
 *     [columns]="columns" [rows]="rows()" [options]="options" [loading]="loading()"
 *     (edit)="openForm($event)" (remove)="confirmDelete($event)" />
 *
 * Righe e colonne: i campi si leggono con la chiave della colonna (con il punto per i campi
 * annidati); date, mesi e importi si scrivono con le funzioni di Angular nella lingua della
 * pagina (`LOCALE_ID`), con i formati di `FMC_TABLE_FORMATS`. La tabella non salva e non cancella
 * niente: emette `(edit)`, `(remove)`, `(view)`, `(copyRow)`, `(rowAction)`, `(download)` con la riga.
 *
 * Accessibilità: il contenitore che scorre è una regione con nome (il nome sta solo lì, non anche
 * sulla tabella) e `tabindex="0"` quando c'è davvero da scorrere (si scorre da tastiera, WCAG 2.1.1),
 * `-1` altrimenti; l'espansione ha sempre un pulsante con `aria-expanded` (il clic sulla riga
 * è una comodità in più, mai l'unica strada); un'azione disabilitata dice il motivo in un
 * suggerimento sul contenitore (`tabindex="0"`) e in un testo `sr-only` collegato con
 * `aria-describedby`, oppure come testo visibile accanto (`reasonDisplay: 'text'`): mai solo `title`
 * (UI65). La barra di scorrimento orizzontale è una sola, gemella e incollata in fondo allo schermo.
 *
 * Wide tables: a column takes `fit` (with `maxWidth` and `truncate`) or a `group` of figures, the
 * options `stickyActions` and `compactSelection` (table-types.ts). Without them nothing changes.
 *
 * Lo stile sta in `@fmc/ui/styles/table.css`; il progetto fa leggere a Tailwind il codice del
 * pacchetto (`@source` di `fmc-ui-table.mjs`) perché le classi di DaisyUI sono scritte lì.
 * Solo da sinistra a destra (niente RTL).
 */

// Nomi per intero: Tailwind li genera solo se li trova scritti così nel codice del pacchetto
const ALIGN_CLASS: Record<FmcAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const SELF_CLASS: Record<FmcAlign, string> = {
  left: 'self-start',
  center: 'self-center',
  right: 'self-end',
};

const BADGE_CLASS: Record<FmcBadgeVariant, string> = {
  success: 'fmc-badge-success',
  warning: 'fmc-badge-warning',
  error: 'fmc-badge-error',
  info: 'fmc-badge-info',
  neutral: 'fmc-badge-neutral',
  primary: 'fmc-badge-primary',
};

const DOT_CLASS: Record<FmcBadgeVariant, string> = {
  success: 'fmc-dot-success',
  warning: 'fmc-dot-warning',
  error: 'fmc-dot-error',
  info: 'fmc-dot-info',
  neutral: 'fmc-dot-neutral',
  primary: 'fmc-dot-primary',
};

const NOTE_CLASS: Record<FmcBadgeVariant, string> = {
  success: 'fmc-badge-note-success',
  warning: 'fmc-badge-note-warning',
  error: 'fmc-badge-note-error',
  info: 'fmc-badge-note-info',
  neutral: 'fmc-badge-note-neutral',
  primary: 'fmc-badge-note-primary',
};

const ACTION_CLASS: Record<FmcActionVariant, string> = {
  default: 'fmc-row-action-default',
  primary: 'fmc-row-action-primary',
  success: 'fmc-row-action-success',
  warning: 'fmc-row-action-warning',
  error: 'fmc-row-action-error',
  info: 'fmc-row-action-info',
};

type BuiltinKind = 'view' | 'copy' | 'edit' | 'delete';

// Once per action of the page, however many tables and rows show it
const untippedActions = new Set<string>();

/** U41: a button the project configured without a suggestion is told to who is developing. */
function warnUntipped(action: { key: string; tip?: unknown }): void {
  if (action.tip || !isDevMode() || untippedActions.has(action.key)) return;
  untippedActions.add(action.key);
  console.warn(
    `fmc-data-table: the row action "${action.key}" has no \`tip\`, so its button has no suggestion.`,
  );
}

/** Un pulsante della colonna delle azioni, di quelli propri della tabella o di `rowActions`. */
interface ActionItem<T extends object> {
  key: string;
  label: string;
  tip: (row: T) => string | null;
  icon: string;
  variant: FmcActionVariant;
  builtin: BuiltinKind | null;
  action: FmcRowAction<T> | null;
  /** Solo i pulsanti propri: per quali righe esiste. */
  allowed: FmcRowPredicate<T> | null;
}

// Un id per tabella: i testi nascosti (aiuti, motivi) di due tabelle nella stessa pagina non collidono
let nextTableId = 0;

const sameTexts = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>) =>
  a.size === b.size && [...a].every(([key, text]) => b.get(key) === text);

// The text is in the box itself or in a block inside it (a bold value)
const isCut = (box: Element) =>
  [box, ...box.children].some((element) => element.scrollWidth > element.clientWidth);

// What the box shows, a line for each part: a badge, the `sub` under a value, a template of the page.
// The comments of the template engine are not shown
const shownText = (box: Element) =>
  [...box.childNodes]
    .filter((node) => node.nodeType !== Node.COMMENT_NODE)
    .map((node) => node.textContent?.trim())
    .filter(Boolean)
    .join('\n');

@Component({
  selector: 'fmc-data-table',
  imports: [NgTemplateOutlet, FmcTip],
  templateUrl: './data-table.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fmc-data-table' },
})
export class FmcDataTable<T extends object = object> {
  readonly columns = input.required<readonly FmcColumn<T>[]>();
  readonly rows = input.required<readonly T[]>();
  readonly options = input<FmcTableOptions<T>>({});
  /** Senza righe mostra l'attesa; con le righe le lascia dove sono e segna la regione come occupata. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** Ordinamento in corso (`campo` o `-campo`), per le colonne `sortable`; vuoto = nessuno. */
  readonly ordering = input('');

  /** Il nuovo ordinamento dopo un clic su un'intestazione `sortable` (vuoto = nessuno). */
  readonly orderingChange = output<string>();
  readonly view = output<T>();
  /** Non si chiama `copy`: collide con l'evento nativo del DOM. */
  readonly copyRow = output<T>();
  readonly edit = output<T>();
  readonly remove = output<T>();
  readonly rowAction = output<FmcRowActionEvent<T>>();
  readonly download = output<FmcDownloadEvent<T>>();
  /** Le righe scelte (con `selectable`), a ogni cambio. */
  readonly selectionChange = output<T[]>();

  private readonly cells = contentChildren(FmcCell);
  private readonly detail = contentChild(FmcRowDetail);
  protected readonly leading = contentChild(FmcLeadingCell);

  protected readonly texts = inject(FMC_TABLE_TEXTS);
  private readonly formats = inject(FMC_TABLE_FORMATS);
  private readonly locale = inject(LOCALE_ID);
  protected readonly uid = `fmc-table-${nextTableId++}`;

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly proxy = viewChild<ElementRef<HTMLElement>>('proxy');
  /** Larghezza vera della tabella: la barra gemella deve scorrere esattamente quanto lei. */
  protected readonly scrollWidth = signal(0);
  /** Vero solo se c'è davvero qualcosa da scorrere: una barra su una tabella che ci sta tutta è rumore. */
  protected readonly overflowing = signal(false);

  private readonly selected = signal<ReadonlySet<unknown>>(new Set());
  private readonly expanded = signal<ReadonlySet<unknown>>(new Set());

  protected readonly customCells = computed(
    () => new Map(this.cells().map((cell) => [cell.key(), cell.template])),
  );
  protected readonly tableLabel = computed(() => this.options().label ?? this.texts.table);
  protected readonly cards = computed(() => this.options().mobile === 'cards');
  protected readonly selectable = computed(() => !!this.options().selectable);
  protected readonly expandable = computed(() => !!this.options().expandable && !!this.detail());

  protected readonly actionItems = computed<ActionItem<T>[]>(() => {
    const options = this.options();
    const texts = this.texts;
    const items: ActionItem<T>[] = (options.rowActions ?? []).map((action) => {
      warnUntipped(action);
      const tip = action.tip;
      return {
        key: action.key,
        label: action.label,
        tip: typeof tip === 'function' ? tip : () => tip ?? null,
        icon: action.icon,
        variant: action.variant ?? 'default',
        builtin: null,
        action,
        allowed: null,
      };
    });
    type Own = [BuiltinKind, string, string, string, FmcActionVariant, FmcRowPredicate<T>?];
    const own: Own[] = [
      ['view', texts.view, texts.viewTip, 'eye', 'default', options.canView],
      ['copy', texts.copy, texts.copyTip, 'files', 'default', options.canCopy],
      ['edit', texts.edit, texts.editTip, 'pencil', 'default', options.canEdit],
      ['delete', texts.delete, texts.deleteTip, 'trash', 'error', options.canDelete],
    ];
    for (const [kind, label, tip, icon, variant, allowed] of own) {
      if (allowed === undefined || allowed === false) continue;
      items.push({
        key: kind,
        label,
        tip: () => tip,
        icon,
        variant,
        builtin: kind,
        action: null,
        allowed,
      });
    }
    return items;
  });
  protected readonly hasActions = computed(() => this.actionItems().length > 0);

  protected readonly colspan = computed(
    () =>
      this.columns().length +
      (this.leading() ? 1 : 0) +
      (this.selectable() ? 1 : 0) +
      (this.expandable() ? 1 : 0) +
      (this.hasActions() ? 1 : 0),
  );

  protected readonly minWidth = computed(() =>
    fmcTableMinWidth(this.columns(), {
      actions: this.actionItems().length,
      expander: this.expandable(),
      selectable: this.selectable(),
      compactSelection: this.compactSelection(),
      leading: !!this.leading(),
    }),
  );
  protected readonly compactSelection = computed(
    () => this.selectable() && !!this.options().compactSelection,
  );
  protected readonly stickyActions = computed(
    () => !!this.options().stickyActions && this.hasActions(),
  );
  // As drawn: on touch the buttons stand further apart, on a phone they wrap
  private readonly actionsWidth = signal(0);
  /** The room the fixed column takes at the right of the scrolling region. */
  protected readonly fixedWidth = computed(() => {
    if (!this.stickyActions()) return null;
    return this.actionsWidth() || this.actionItems().length * FMC_ACTION_WIDTH + 16;
  });
  /** Classes of the columns as wide as their content and of the groups of figures. */
  private readonly columnClasses = computed(() => {
    const columns = this.columns();
    return new Map(
      columns.map((column, i) => {
        const { fit, group } = column;
        const classes = [
          fit || group ? 'fmc-col-fit' : '',
          group ? 'fmc-col-group' : '',
          group && columns[i - 1]?.group !== group ? 'fmc-col-group-start' : '',
          group && columns[i + 1]?.group !== group ? 'fmc-col-group-end' : '',
        ];
        return [column, classes.filter(Boolean).join(' ')];
      }),
    );
  });
  /** The cells of a `truncate` column whose text is really cut: `<row>:<key>` and what they show. */
  protected readonly cut = signal<ReadonlyMap<string, string>>(new Map(), { equal: sameTexts });

  // --- Selezione -----------------------------------------------------------------------------

  private readonly eligibleRows = computed(() => this.rows().filter((row) => this.canSelect(row)));
  protected readonly allSelected = computed(() => {
    const eligible = this.eligibleRows();
    const chosen = this.selected();
    return eligible.length > 0 && eligible.every((row) => chosen.has(this.keyOf(row)));
  });
  protected readonly someSelected = computed(() => {
    const chosen = this.selected();
    return !this.allSelected() && this.eligibleRows().some((row) => chosen.has(this.keyOf(row)));
  });

  constructor() {
    // Righe tolte o cambiate (nuova pagina, filtro): la selezione e le righe aperte seguono i dati
    effect(() => {
      const present = new Set(this.rows().map((row) => this.keyOf(row)));
      untracked(() => {
        const chosen = this.selected();
        const kept = [...chosen].filter((key) => present.has(key));
        if (kept.length !== chosen.size) {
          this.selected.set(new Set(kept));
          this.emitSelection();
        }
        const open = this.expanded();
        const stillOpen = [...open].filter((key) => present.has(key));
        if (stillOpen.length !== open.size) this.expanded.set(new Set(stillOpen));
      });
    });

    // Only a text really cut gets the bubble and a Tab stop (A03: it runs in the browser only). The
    // bubble says what the cell shows, whatever drew it
    afterRenderEffect({
      read: () => {
        this.rows();
        this.columns();
        this.scrollWidth();
        this.actionItems();
        this.measureActions();
        const boxes = this.scroller()?.nativeElement.querySelectorAll('.fmc-cell-clip') ?? [];
        const cut = [...boxes]
          .filter(isCut)
          .map((box): [string, string] => [box.getAttribute('data-fmc-cell')!, shownText(box)]);
        this.cut.set(new Map(cut));
      },
    });

    // La larghezza si misura dopo il disegno e a ogni cambio di dimensioni: le colonne dipendono
    // dai dati e dalla finestra, e una misura sola resterebbe vecchia al primo filtro (A03: solo
    // nel browser, e solo se c'è ResizeObserver)
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const host = this.scroller()?.nativeElement;
      if (!host) return;
      const measure = () => {
        this.scrollWidth.set(host.scrollWidth);
        this.overflowing.set(host.scrollWidth > host.clientWidth + 1);
        this.measureActions();
      };
      // Una misura c'è sempre; senza ResizeObserver non si aggiorna più
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(host);
      if (host.firstElementChild) observer.observe(host.firstElementChild);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /**
   * Porta il focus sulla regione della tabella, per chi ospita la tabella e deve rimettere il
   * focus dopo che il pulsante usato è sparito (riga eliminata, elenco ricaricato).
   */
  focus(): void {
    this.scroller()?.nativeElement.focus();
  }

  /** Toglie la scelta di tutte le righe (dopo un'operazione di gruppo riuscita). */
  clearSelection(): void {
    if (!this.selected().size) return;
    this.selected.set(new Set());
    this.emitSelection();
  }

  private measureActions(): void {
    const header = this.scroller()?.nativeElement.querySelector<HTMLElement>(
      'thead .fmc-table-actions',
    );
    this.actionsWidth.set(header?.offsetWidth ?? 0);
  }

  // A cell can change with the same rows: it is read again as its bubble is about to open
  protected readCut(id: string | null, box: EventTarget | null): void {
    if (!id) return;
    const cut = new Map(this.cut());
    if (isCut(box as Element)) cut.set(id, shownText(box as Element));
    else cut.delete(id);
    this.cut.set(cut);
  }

  // --- Barra di scorrimento gemella ------------------------------------------------------------

  protected syncFromTable(): void {
    this.mirror(this.scroller(), this.proxy());
  }

  protected syncFromProxy(): void {
    this.mirror(this.proxy(), this.scroller());
  }

  // Il confronto prima di assegnare: scrivere `scrollLeft` fa scattare l'evento sull'altra, che
  // riscriverebbe sulla prima. Con i valori già uguali il rimbalzo si ferma qui
  private mirror(from?: ElementRef<HTMLElement>, to?: ElementRef<HTMLElement>): void {
    const source = from?.nativeElement;
    const target = to?.nativeElement;
    if (source && target && source.scrollLeft !== target.scrollLeft) {
      target.scrollLeft = source.scrollLeft;
    }
  }

  // --- Righe ---------------------------------------------------------------------------------

  /** Chi identifica la riga: il suo campo `rowKey` (di default `id`), altrimenti la riga stessa. */
  protected keyOf(row: T): unknown {
    return fmcResolve(row, this.options().rowKey ?? 'id') ?? row;
  }

  protected rowClasses(row: T, odd: boolean): string {
    const classes = ['fmc-table-row'];
    if (odd) classes.push('fmc-row-striped');
    if (this.canExpand(row)) classes.push('fmc-row-expandable');
    if (this.isExpanded(row)) classes.push('fmc-row-expanded');
    if (this.isSelected(row)) classes.push('fmc-row-selected');
    const extra = this.options().rowClass?.(row);
    if (extra) classes.push(extra);
    return classes.join(' ');
  }

  protected rowText(template: string, row: T, index: number): string {
    const name = this.options().rowName?.(row);
    return fmcTableFormat(template, { name: name || String(index + 1) });
  }

  protected rowClicked(event: Event, row: T): void {
    if (!this.canExpand(row)) return;
    if (!fmcIsRowToggleClick(event.target, event.currentTarget as Element)) return;
    this.toggleExpand(row);
  }

  // --- Espansione ----------------------------------------------------------------------------

  protected detailTemplate(): TemplateRef<unknown> | null {
    return this.detail()?.template ?? null;
  }

  protected canExpand(row: T): boolean {
    if (!this.expandable()) return false;
    const when = this.options().expandableWhen;
    return !when || when(row);
  }

  protected isExpanded(row: T): boolean {
    return this.canExpand(row) && this.expanded().has(this.keyOf(row));
  }

  protected toggleExpand(row: T): void {
    if (!this.canExpand(row)) return;
    const key = this.keyOf(row);
    const current = this.expanded();
    const next = new Set(this.options().expandMode === 'multiple' ? current : []);
    if (current.has(key)) next.delete(key);
    else next.add(key);
    this.expanded.set(next);
  }

  protected detailId(index: number): string {
    return `${this.uid}-detail-${index}`;
  }

  // --- Selezione (righe) ---------------------------------------------------------------------

  protected canSelect(row: T): boolean {
    const allowed = this.options().selectableRow;
    return !allowed || allowed(row);
  }

  protected isSelected(row: T): boolean {
    return this.selectable() && this.selected().has(this.keyOf(row));
  }

  protected toggleSelect(row: T): void {
    if (!this.canSelect(row)) return;
    const key = this.keyOf(row);
    const next = new Set(this.selected());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.selected.set(next);
    this.emitSelection();
  }

  protected toggleAll(): void {
    this.selected.set(
      this.allSelected() ? new Set() : new Set(this.eligibleRows().map((row) => this.keyOf(row))),
    );
    this.emitSelection();
  }

  private emitSelection(): void {
    const chosen = this.selected();
    this.selectionChange.emit(this.rows().filter((row) => chosen.has(this.keyOf(row))));
  }

  // --- Azioni --------------------------------------------------------------------------------

  protected actionState(item: ActionItem<T>, row: T): FmcActionState {
    if (item.action) return fmcActionState(item.action, row);
    const allowed = item.allowed;
    const { editDisabledReason, deleteDisabledReason } = this.options();
    return fmcActionState(
      {
        visible: typeof allowed === 'function' ? allowed : () => !!allowed,
        disabledReason:
          item.builtin === 'edit'
            ? editDisabledReason
            : item.builtin === 'delete'
              ? deleteDisabledReason
              : undefined,
      },
      row,
    );
  }

  protected actionClass(variant: FmcActionVariant): string {
    return ACTION_CLASS[variant];
  }

  protected reasonId(index: number, item: ActionItem<T>): string {
    return `${this.uid}-reason-${index}-${item.key}`;
  }

  protected activate(item: ActionItem<T>, row: T): void {
    switch (item.builtin) {
      case 'view':
        this.view.emit(row);
        break;
      case 'copy':
        this.copyRow.emit(row);
        break;
      case 'edit':
        this.edit.emit(row);
        break;
      case 'delete':
        this.remove.emit(row);
        break;
      default:
        if (item.action) this.rowAction.emit({ action: item.action, row });
    }
  }

  // --- Celle ---------------------------------------------------------------------------------

  protected alignOf(column: FmcColumn<T>): FmcAlign {
    const figures = column.type === 'number' || column.type === 'money' || !!column.group;
    return column.align ?? (figures ? 'right' : 'left');
  }

  protected headerClass(column: FmcColumn<T>): string {
    const own = this.columnClasses().get(column);
    return `${ALIGN_CLASS[this.alignOf(column)]}${own ? ` ${own}` : ''}`;
  }

  /** `maxWidth` of a column as wide as its content. */
  protected capOf(column: FmcColumn<T>): number | null {
    return ((column.fit || column.group) && column.maxWidth) || null;
  }

  protected cellClass(column: FmcColumn<T>): string {
    const type = column.type ?? 'text';
    const nowrap =
      type === 'date' ||
      type === 'datetime' ||
      type === 'datetimestack' ||
      type === 'month' ||
      type === 'number' ||
      type === 'money';
    return `${this.headerClass(column)}${nowrap ? ' whitespace-nowrap' : ''}`;
  }

  protected selfClass(column: FmcColumn<T>): string {
    return SELF_CLASS[this.alignOf(column)];
  }

  protected textClass(column: FmcColumn<T>): string {
    return [column.mono ? 'fmc-cell-mono' : '', column.preline ? 'whitespace-pre-line' : '']
      .filter(Boolean)
      .join(' ');
  }

  protected customCell(key: string): TemplateRef<FmcCellContext> | null {
    return this.customCells().get(key) ?? null;
  }

  protected valueOf(row: T, column: FmcColumn<T>): unknown {
    return fmcResolve(row, column.key);
  }

  /** Un altro campo della riga (`sub`, `stateKey`). */
  protected valueOfKey(row: T, key: string): unknown {
    return fmcResolve(row, key);
  }

  protected isEmpty(row: T, column: FmcColumn<T>): boolean {
    return fmcIsEmpty(fmcResolve(row, column.key));
  }

  protected isEmptyKey(row: T, key: string): boolean {
    return fmcIsEmpty(fmcResolve(row, key));
  }

  protected text(column: FmcColumn<T>, row: T): string {
    return fmcFormatCell(column, row, { locale: this.locale, formats: this.formats });
  }

  protected time(column: FmcColumn<T>, row: T): string {
    return fmcFormatTime(column, row, { locale: this.locale, formats: this.formats });
  }

  protected badge(column: FmcColumn<T>, row: T): FmcBadge {
    return fmcBadgeOf(column, row, this.texts);
  }

  protected badgeClass(variant: FmcBadgeVariant): string {
    return BADGE_CLASS[variant];
  }

  protected noteClass(variant: FmcBadgeVariant = 'info'): string {
    return NOTE_CLASS[variant];
  }

  // Only with a sentence, when the mark is focusable and needs a name
  protected noteName(note: FmcBadgeNote): string | null {
    if (!note.tip) return null;
    return note.text ? `${note.text}: ${note.tip}` : note.tip;
  }

  protected dotClass(variant: FmcBadgeVariant): string {
    return DOT_CLASS[variant];
  }

  protected iconClass(value: unknown): string {
    return fmcIconClass(value);
  }

  protected docLabel(doc: unknown, column: FmcColumn<T>): string {
    return fmcDocLabel(doc, column.linkLabel ?? this.texts.open);
  }

  /** Gli elementi di una colonna `downloads` o `list`: il valore se è un elenco, altrimenti niente. */
  protected docs(row: T, column: FmcColumn<T>): readonly unknown[] {
    const value = fmcResolve(row, column.key);
    return Array.isArray(value) ? value : [];
  }

  protected imageUrl(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }

  protected helpLabel(column: FmcColumn<T>): string {
    return fmcTableFormat(this.texts.helpFor, { label: column.label });
  }

  // --- Ordinamento ---------------------------------------------------------------------------

  /** `aria-sort` della colonna: solo se si può ordinare (le altre non lo dichiarano). */
  protected sortState(column: FmcColumn<T>): FmcSortState | null {
    return column.sortable ? fmcSortState(this.ordering(), column) : null;
  }

  protected sortIcon(column: FmcColumn<T>): string {
    const state = fmcSortState(this.ordering(), column);
    return state === 'ascending'
      ? 'bi-arrow-up'
      : state === 'descending'
        ? 'bi-arrow-down'
        : 'bi-arrow-down-up';
  }

  protected sortLabel(column: FmcColumn<T>): string {
    return fmcTableFormat(this.texts.sortBy, { label: column.label });
  }

  protected sortTip(column: FmcColumn<T>): string {
    return fmcTableFormat(this.texts.sortTip, { label: column.label });
  }

  protected sortBy(column: FmcColumn<T>): void {
    this.orderingChange.emit(fmcNextOrdering(this.ordering(), column));
  }
}
