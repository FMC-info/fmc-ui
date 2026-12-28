import { NgTemplateOutlet } from '@angular/common';
import type { HttpContext } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  contentChildren,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  isDevMode,
  linkedSignal,
  LOCALE_ID,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { FmcConfirmDialog, FmcDialog, FmcFormDialog } from '@fmc/ui/dialog';
import {
  FmcMessage,
  FmcMessageState,
  FmcToastService,
  type FmcMessageContent,
} from '@fmc/ui/feedback';
import { downloadBlob } from '@fmc/ui/files';
import {
  FmcDateField,
  FmcDateRangeField,
  FmcSelectField,
  FmcTextField,
  type FmcDateRange,
  type FmcOption,
} from '@fmc/ui/form';
import { FmcCrudApi, fmcPathSegment, type FmcId } from '@fmc/ui/http';
import { FmcConflicts, FmcFormRows, FmcFormSection, FmcMetaForm } from '@fmc/ui/meta-form';
import { FmcPaginator, type FmcPageChange } from '@fmc/ui/paginator';
import { FmcPeriodPicker } from '@fmc/ui/period';
import {
  fmcFitPeriod,
  fmcPeriodFromParams,
  FmcPeriodMemory,
  type FmcPeriodValue,
} from '@fmc/ui/period-memory';
import { FmcRecordStamp, fmcStampKeys } from '@fmc/ui/record';
import {
  FMC_TABLE_FORMATS,
  FmcCell,
  FmcDataTable,
  FmcRowDetail,
  fmcResolve,
  fmcTableFormat,
  type FmcDownloadEvent,
  type FmcRowActionEvent,
} from '@fmc/ui/table';
import { FMC_CRUD_TEXTS, FMC_PERIOD_TEXTS, FMC_TABLE_TEXTS, FMC_TODAY } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import {
  catchError,
  distinctUntilChanged,
  map,
  Observable,
  of,
  Subscription,
  switchMap,
  tap,
} from 'rxjs';
import {
  FMC_CRUD_FILTER_DEBOUNCE_MS,
  FMC_CRUD_PAGE_SIZE,
  fmcActiveFilters,
  fmcDetailRows,
  fmcErrorDetail,
  fmcFilterChoice,
  fmcFilterOptions,
  fmcFiltersChanged,
  fmcIsRangeFilter,
  fmcKeepApplied,
  fmcLastPage,
  fmcListErrorText,
  fmcListParams,
  fmcPageSizes,
  fmcRangeValues,
  fmcRecordName,
  fmcSameParams,
  fmcShowPager,
  fmcTableOptions,
  type FmcCrudParams,
  type FmcCrudParamValue,
} from './crud-logic';
import { fmcCleanFilters, fmcOpeningFilters } from './crud-initial';
import {
  fmcOpeningPeriod,
  fmcPeriodFilterValues,
  fmcPeriodModes,
  fmcStartPeriod,
  fmcYearKey,
} from './crud-period';
import type { FmcCrudConfig, FmcCrudFilter, FmcCrudRowAction } from './crud-types';

/** Righe per richiesta quando si caricano le scelte di un filtro: si scorrono tutte le pagine. */
const OPTIONS_PAGE_SIZE = 200;
const FORM_WIDTH = 'min(960px, 96vw)';
const TOAST_LIFE = 4000;
/** Columns of a filter with no `span` when the bar is a grid: four in a row. */
const FILTER_SPAN = 3;
/** The period picker is as wide as two filters. */
const PERIOD_SPAN = 6;

type Pending<T extends object> =
  { kind: 'delete'; row: T } | { kind: 'action'; row: T; action: FmcCrudRowAction<T> };

interface Request {
  path: string;
  params: FmcCrudParams;
  tick: number;
}

let nextId = 0;

/**
 * Pagina di gestione guidata da una configurazione (U02): una tabella da gestire è un oggetto
 * `FmcCrudConfig` e questo componente. Il progetto lo monta con la sua funzione `crud(CONFIG)`
 * nelle rotte; il pacchetto non conosce le rotte.
 *
 *   <fmc-crud-page [config]="CLIENTS" (createRequested)="…" />
 *
 * - **Elenco**: `FmcCrudApi.list` con i parametri di `fmcListParams`. Una richiesta nuova annulla
 *   la precedente (A18, `switchMap`): una risposta lenta non sovrascrive quella più recente. Cambiare
 *   un filtro, l'ordinamento, le righe per pagina o `externalFilters` riporta alla pagina 1, e lo fa
 *   un segnale collegato alla loro chiave, non un `set` da ricordare. Un filtro di testo parte
 *   350 ms dopo l'ultimo tasto; i filtri a scelta e di data subito. «Reset» è spento, con il motivo
 *   (UI65), finché i filtri sono quelli di partenza.
 * - **From the address** (U42): `initialFilters` opens the list already filtered, with one request;
 *   it takes the place of `defaultFilters`, «Reset» goes back to them, and it is applied again when
 *   its content changes.
 * - **Period** (`type: 'period'`): `fmc-period-picker` with `FmcPeriodMemory`, under the label of
 *   the filter. Opens with the period of the address, else the remembered one, else `startMode` of
 *   today, where «Reset» goes without changing the remembered mode.
 * - **Filter bar**: optional `collapsibleFilters` and per filter `span`/`offset` (see the types).
 * - **Nuovo e modifica**: `fmc-meta-form` dentro `fmc-form-dialog` (U05): con modifiche non salvate
 *   Esc, la X e «Annulla» chiedono prima conferma. Dopo il salvataggio la finestra si chiude, l'esito
 *   si vede in testa e nel toast e l'elenco si ricarica. Con `externalForm` la finestra non c'è: la
 *   pagina emette `createRequested`, `editRequested` e `copyRequested`.
 * - **Outcome** (U10): every action is told by `fmc-message` at the head and by a toast, which is
 *   then only visual. The message goes at the next action (new, edit, copy, delete, row action,
 *   download) or with its X, not with a sort, a filter or a change of page. What fails inside a
 *   window is told there, with a visual toast; a list that cannot be loaded keeps its own box. A host that runs an action
 *   itself says it with `showOutcome()`.
 * - **Eliminazione e azioni di riga con conferma**: `fmc-confirm-dialog`. L'eliminazione è `danger`;
 *   un `400` (il `ProtectedError` con i record collegati) lascia aperta la finestra con il `detail`
 *   del server. Un'azione con `action` fa un POST a `<path><id>/<action>/`; senza, la pagina emette
 *   `rowAction`.
 * - **Download**: colonne `download` e `downloads`, con `FmcCrudApi.download` e il nome dato dal
 *   backend (D50).
 * - **Leaving**: reads are cancelled, writes are not: a save, a deletion or an action that ends
 *   after the page is gone is told by a toast with the name of the record.
 * - **Eccezioni** (K02): i modelli `fmcCell` e `fmcRowDetail` della tabella e `fmcFormSection`,
 *   `fmcFormRows` e `fmcConflicts` del form si scrivono dentro `<fmc-crud-page>` e la pagina li inoltra.
 * - `reload()` ricarica l'elenco; con `embedded` la pagina non ha intestazione né filtri propri.
 *
 * Gli errori di richiesta li mostra la pagina (riquadro con «Riprova», messaggi nelle finestre, toast):
 * un progetto con un interceptor globale passa in `context` il contesto che gli dice di non
 * ripeterli. Solo da sinistra a destra (niente RTL).
 */
@Component({
  selector: 'fmc-crud-page',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    FmcCell,
    FmcConflicts,
    FmcConfirmDialog,
    FmcDataTable,
    FmcDateField,
    FmcDateRangeField,
    FmcDialog,
    FmcFormDialog,
    FmcFormRows,
    FmcFormSection,
    FmcMessage,
    FmcMetaForm,
    FmcPaginator,
    FmcPeriodPicker,
    FmcRecordStamp,
    FmcRowDetail,
    FmcSelectField,
    FmcTextField,
    FmcTip,
  ],
  templateUrl: './crud-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fmc-crud' },
})
export class FmcCrudPage<T extends object = object> {
  readonly config = input.required<FmcCrudConfig<T>>();
  /**
   * U42: the values the filters open with, in place of `defaultFilters`, as read from the address
   * (`fmcFiltersFromParams`, or the query params as they are). «Reset» goes back to the defaults.
   */
  readonly initialFilters = input<Readonly<Record<string, unknown>> | null | undefined>(null);
  /** I filtri della pagina che ospita un elenco incorporato: si sommano ai propri e riportano alla pagina 1. */
  readonly externalFilters = input<Readonly<Record<string, FmcCrudParamValue>>>({});
  /** Contesto delle richieste, per chi mostra da sé gli errori (lo legge l'interceptor del progetto). */
  readonly context = input<HttpContext | null>(null);

  /** Con `externalForm`: «Nuovo». */
  readonly createRequested = output<void>();
  /** Con `externalForm`: la modifica di una riga. */
  readonly editRequested = output<T>();
  /** Con `externalForm`: la copia di una riga come nuovo record. */
  readonly copyRequested = output<T>();
  /** With `externalDelete`: deleting a row. */
  readonly removeRequested = output<T>();
  /** Un'azione di riga senza `action`: la esegue chi ospita la pagina. */
  readonly rowAction = output<FmcRowActionEvent<T>>();
  readonly selectionChange = output<T[]>();
  /** Dopo un salvataggio riuscito: la risposta del server. */
  readonly saved = output<unknown>();
  /** Dopo un'eliminazione riuscita: la riga eliminata. */
  readonly removed = output<T>();

  // I modelli che il progetto scrive dentro `<fmc-crud-page>`: la pagina li inoltra alla tabella e al form
  protected readonly cellTemplates = contentChildren(FmcCell);
  protected readonly detailTemplate = contentChild(FmcRowDetail);
  protected readonly sectionTemplates = contentChildren(FmcFormSection);
  protected readonly rowTemplates = contentChildren(FmcFormRows);
  protected readonly conflictsTemplate = contentChild(FmcConflicts);
  private readonly table = viewChild(FmcDataTable);
  // The date filters, for what they hold written and not yet a value
  private readonly dateFields = viewChildren(FmcDateField);
  private readonly rangeFields = viewChildren(FmcDateRangeField);
  // By reference name and with the class as a type only: the picker stays in its `@defer` file
  private readonly periodPickers = viewChildren<FmcPeriodPicker>('periodPicker');

  private readonly api = inject(FmcCrudApi);
  private readonly toasts = inject(FmcToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly locale = inject(LOCALE_ID);
  private readonly tableFormats = inject(FMC_TABLE_FORMATS);
  private readonly tableTexts = inject(FMC_TABLE_TEXTS);
  protected readonly texts = inject(FMC_CRUD_TEXTS);
  protected readonly periodTexts = inject(FMC_PERIOD_TEXTS);
  private readonly periodMemory = inject(FmcPeriodMemory);
  private readonly today = inject(FMC_TODAY);
  private readonly uid = `fmc-crud-${nextId++}`;
  protected readonly resetReasonId = `${this.uid}-reset-reason`;
  protected readonly formWidth = FORM_WIDTH;

  // --- Elenco --------------------------------------------------------------------------------

  private readonly cleaned = computed(() =>
    fmcCleanFilters(this.initialFilters(), this.config().filters ?? []),
  );
  // Compared by content: the same values in a new object do not undo what the user changed
  private readonly initial = computed(() => this.cleaned().values, { equal: fmcSameParams });
  private readonly rejected = computed(() => this.cleaned().rejected.join(', '));
  // An embedded list has no filters of its own, so no period either
  private readonly periodFilters = computed(() => {
    const { filters, embedded } = this.config();
    return embedded ? [] : (filters ?? []).filter((filter) => filter.type === 'period');
  });
  private readonly opening = computed(() => {
    const { filters, defaultFilters } = this.config();
    const initial = this.initial();
    const values = fmcOpeningFilters(filters ?? [], defaultFilters, initial);
    const periods: Record<string, FmcPeriodValue> = {};
    // Untracked: what is chosen later does not open the list again
    const remembered = untracked(() => this.periodMemory.remembered());
    for (const filter of this.periodFilters()) {
      periods[filter.key] = fmcOpeningPeriod(filter, initial, remembered, this.today());
      Object.assign(values, fmcPeriodFilterValues(filter, periods[filter.key]));
    }
    return { values, periods };
  });

  /** Ciò che si vede nei campi dei filtri; quello che si chiede al server è `appliedFilters`. */
  protected readonly filterValues = linkedSignal<Record<string, string>>(() => ({
    ...this.opening().values,
  }));
  private readonly appliedFilters = linkedSignal<Record<string, string>>(() => ({
    ...this.opening().values,
  }));
  /** What each period picker holds, also the month behind a year or «All». */
  protected readonly periods = linkedSignal<Record<string, FmcPeriodValue>>(() => ({
    ...this.opening().periods,
  }));
  // What the range fields hold: the object each one gave, so that ngModel does not write it back
  protected readonly ranges = linkedSignal<Record<string, FmcDateRange | null>>(() =>
    fmcRangeValues(this.config().filters ?? [], this.opening().values),
  );
  protected readonly ordering = linkedSignal(() => this.config().defaultOrdering ?? '');
  protected readonly pageSize = linkedSignal(() => this.config().pageSize ?? FMC_CRUD_PAGE_SIZE);

  // La pagina torna alla prima da sola quando cambia ciò che cambia l'elenco: così nessun gestore
  // deve ricordarsi di riportarla (A18: una richiesta sola, non una per la pagina vecchia e una per la nuova)
  private readonly listKey = computed(() =>
    JSON.stringify([
      this.appliedFilters(),
      this.ordering(),
      this.pageSize(),
      this.externalFilters(),
      this.config().path,
    ]),
  );
  protected readonly page = linkedSignal<string, number>({
    source: this.listKey,
    computation: () => 1,
  });

  /** The message at the head of the page (U10). */
  protected readonly message = new FmcMessageState();
  // The last toast there was when a request left: what comes later may have told its failure
  private toastsBefore = -1;

  private readonly reloadTick = signal(0);
  protected readonly rows = signal<readonly T[]>([]);
  protected readonly count = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');

  private readonly request = computed<Request>(() => {
    const config = this.config();
    return {
      path: config.path,
      tick: this.reloadTick(),
      params: fmcListParams({
        fixed: config.fixedParams,
        external: this.externalFilters(),
        filters: this.appliedFilters(),
        defaults: config.defaultFilters,
        paginated: config.paginated,
        page: this.page(),
        pageSize: this.pageSize(),
        ordering: this.ordering(),
      }),
    };
  });

  protected readonly embedded = computed(() => this.config().embedded === true);
  protected readonly canCreate = computed(() => this.config().canCreate !== false);
  protected readonly filters = computed(() => this.config().filters ?? []);
  protected readonly collapsible = computed(() => this.config().collapsibleFilters === true);
  protected readonly grid = computed(() =>
    this.filters().some((filter) => filter.span !== undefined || filter.offset !== undefined),
  );
  protected readonly filtersId = `${this.uid}-filters`;
  // Only what comes from the address opens it; what the user did stays otherwise
  protected readonly filtersOpen = linkedSignal<Record<string, string>, boolean>({
    source: this.initial,
    computation: (initial, previous) => Object.keys(initial).length > 0 || !!previous?.value,
  });
  protected readonly activeFilters = computed(() =>
    fmcActiveFilters(this.filters(), this.appliedFilters()),
  );
  protected readonly activeFiltersText = computed(() =>
    fmcTableFormat(this.texts.activeFilters, { count: this.activeFilters() }),
  );
  protected readonly tableOptions = computed(() =>
    fmcTableOptions(this.config(), this.texts.empty),
  );
  protected readonly pageSizes = computed(() =>
    fmcPageSizes(this.config().pageSizeOptions, this.pageSize()),
  );
  protected readonly showPager = computed(() =>
    fmcShowPager(this.config().paginated === true, this.count(), this.pageSizes()),
  );
  // A method, not a computed: the start of a period follows FMC_TODAY, which is no signal.
  // A date left half written counts: Reset is the way to empty it
  protected filtersChanged(): boolean {
    return (
      fmcFiltersChanged(this.filterValues(), this.startOfFilters().values) ||
      this.dateFields().some((field) => field.halfWritten()) ||
      this.rangeFields().some((field) => field.halfWritten())
    );
  }

  // --- Scelte dei filtri da un endpoint ------------------------------------------------------

  private readonly loadedOptions = signal<Record<string, readonly FmcOption[]>>({});
  protected readonly filterChoices = computed<Record<string, FmcOption<string>[]>>(() => {
    const loaded = this.loadedOptions();
    return Object.fromEntries(
      this.filters().map((f) => [f.key, fmcFilterOptions(f, loaded[f.key])]),
    );
  });
  private optionsSub = new Subscription();

  private filterTimer: ReturnType<typeof setTimeout> | undefined;

  // Chi ha chiesto la ricarica sa che il suo pulsante potrebbe sparire con le righe nuove: a elenco
  // arrivato `settleFocus` controlla che il focus non sia finito sul corpo della pagina
  private focusAfterLoad: 'retry' | 'restore' | null = null;

  // --- Form, conferme, dettaglio -------------------------------------------------------------

  protected readonly formState = signal<{
    record: Record<string, unknown> | null;
    prefill: Record<string, unknown> | null;
  } | null>(null);
  protected readonly formDirty = signal(false);
  /** U29: the host reads it for `fmcTrackUnsavedChanges`; the page does not register it itself. */
  readonly unsavedChanges = this.formDirty.asReadonly();
  // A computed, not a template call: a new array on every render would rebuild the form
  protected readonly formLocked = computed<readonly string[]>(() => {
    const form = this.config().form;
    const own = form?.lockedFields ?? [];
    const state = this.formState();
    return form?.lockedFieldsFor && state ? [...own, ...form.lockedFieldsFor(state.record)] : own;
  });
  protected readonly formRecordName = computed(() => {
    const own = this.config().form?.recordName;
    if (own) return own;
    const record = this.formState()?.record;
    return record ? this.recordName(record as T) || null : null;
  });
  protected readonly formTitle = computed(() => {
    const config = this.config();
    return this.formState()?.record
      ? fmcTableFormat(this.texts.editTitle, { singular: config.singular })
      : (config.newLabel ?? this.texts.new);
  });

  protected readonly pending = signal<Pending<T> | null>(null);
  protected readonly busy = signal(false);
  protected readonly confirmError = signal('');
  private readonly actionRunning = signal(false);
  protected readonly confirmView = computed(() => {
    const pending = this.pending();
    const singular = this.config().singular;
    if (!pending)
      return {
        header: '',
        message: '',
        confirmLabel: this.texts.confirm,
        confirmTip: this.texts.confirmTip,
        danger: false,
      };
    const name = this.recordName(pending.row) || singular;
    if (pending.kind === 'delete') {
      return {
        header: fmcTableFormat(this.texts.deleteTitle, { singular }),
        message: fmcTableFormat(this.texts.deleteMessage, { name }),
        confirmLabel: this.texts.delete,
        confirmTip: this.texts.deleteConfirmTip,
        danger: true,
      };
    }
    const confirm = pending.action.confirm;
    return {
      header: confirm?.title ?? '',
      message: fmcTableFormat(confirm?.message ?? '', { name }),
      confirmLabel: confirm?.confirmLabel ?? this.texts.confirm,
      confirmTip: confirm?.confirmTip ?? this.texts.confirmTip,
      danger: !!confirm?.danger,
    };
  });

  protected readonly viewing = signal<T | null>(null);
  protected readonly viewTitle = computed(() =>
    fmcTableFormat(this.texts.viewTitle, { singular: this.config().singular }),
  );
  protected readonly viewRows = computed(() => {
    const row = this.viewing();
    if (!row) return [];
    // U40: who and when stand in the stamp at the end, not twice
    const stamped = fmcStampKeys(row);
    return fmcDetailRows(
      this.config().columns.filter((column) => !stamped.includes(column.key)),
      row,
      { locale: this.locale, formats: this.tableFormats },
      this.tableTexts,
    );
  });

  constructor() {
    // Un elenco alla volta (A18): switchMap annulla la richiesta precedente, e un'uguale non si rifà
    toObservable(this.request)
      .pipe(
        distinctUntilChanged(
          (a, b) => a.tick === b.tick && a.path === b.path && fmcSameParams(a.params, b.params),
        ),
        tap(() => {
          this.loading.set(true);
          this.loadError.set('');
          this.toastsBefore = this.toasts.messages().at(-1)?.id ?? -1;
        }),
        switchMap((request) =>
          this.api.list<T>(request.path, request.params, this.context() ?? undefined).pipe(
            map((result) => ({ result, err: null })),
            catchError((err: unknown) => of({ result: null, err })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ result, err }) => {
        this.loading.set(false);
        if (!result) {
          this.rows.set([]);
          this.count.set(0);
          this.loadError.set(fmcListErrorText(err, this.filters(), this.texts.loadError));
          this.toastError(this.loadError());
          this.settleFocus();
          return;
        }
        this.rows.set(result.results);
        this.count.set(result.count);
        // L'ultima riga dell'ultima pagina eliminata: si torna all'ultima che c'è
        const last = fmcLastPage(result.count, this.pageSize());
        if (this.config().paginated && this.page() > last) this.page.set(last);
        else this.settleFocus();
      });

    effect(() => {
      const filters = this.filters();
      untracked(() => this.loadFilterOptions(filters));
    });

    // A held date emptied gets no new value: what it says now is asked when nothing holds it
    let half = 0;
    effect(() => {
      const now = this.dateFields().filter((field) => field.halfWritten()).length;
      if (now < half) untracked(() => this.applyFilters());
      half = now;
    });

    // U42: new filters from the address replace also a date left half written
    effect(() => {
      this.initial();
      untracked(() => this.discardHalfWrittenDates());
    });
    // A period that comes with the address becomes the remembered one
    effect(() => {
      const initial = this.initial();
      const filters = this.periodFilters();
      untracked(() => {
        for (const filter of filters) {
          const address = fmcPeriodFromParams({
            year: initial[fmcYearKey(filter)],
            month: initial[filter.key],
          });
          if (!address) continue;
          // In the mode the filter takes it; one mode only keeps the remembered one
          const month = address.month ?? this.periodMemory.period().month;
          const { mode } = fmcFitPeriod({ ...address, month }, fmcPeriodModes(filter));
          if (mode !== 'all') {
            const keepMode = this.keepsMode(filter);
            this.periodMemory.use({ ...address, mode }, { keepMode });
          }
        }
      });
    });
    effect(() => {
      const names = this.rejected();
      if (names && isDevMode()) {
        console.warn(
          `fmc-crud-page: initialFilters ignored (not a filter of the page, or not a value it takes): ${names}`,
        );
      }
    });

    this.destroyRef.onDestroy(() => {
      clearTimeout(this.filterTimer);
      this.optionsSub.unsubscribe();
    });
  }

  /** Ricarica l'elenco com'è (stessi filtri, stessa pagina). */
  reload(options: { restoreFocus?: boolean } = {}): void {
    // For hosts that ran a row action themselves: if its button vanishes, focus goes to "New" or the table
    if (options.restoreFocus) this.focusAfterLoad = 'restore';
    this.reloadTick.update((n) => n + 1);
  }

  /** «Riprova»: il pulsante sparisce al clic, a ricarica finita il focus lo riporta `settleFocus`. */
  protected retry(): void {
    this.focusAfterLoad = 'retry';
    this.reload();
  }

  /** Toglie la scelta delle righe (dopo un'operazione di gruppo riuscita). */
  clearSelection(): void {
    this.table()?.clearSelection();
  }

  // --- Outcome (U10) -------------------------------------------------------------------------

  /**
   * For hosts that ran an action themselves: the message at the head and the toast. `since`
   * (`FmcToastService.mark`, taken as the request left) drops the toast after a `clear()`.
   */
  showOutcome(content: FmcMessageContent, since?: number): void {
    this.message.show(content);
    // The message announces it: the toast is only visual
    this.toasts.add({ ...content, life: TOAST_LIFE, announce: false }, since);
  }

  /** For hosts: an action of theirs starts, what was said before is no longer about it. */
  clearOutcome(): void {
    this.message.clear();
  }

  protected closeOutcome(): void {
    this.message.clear();
    // The X is gone with the message: the focus does not stay on the body of the page
    afterNextRender(() => this.restoreFocus(), { injector: this.injector });
  }

  // The box in place of the table, or the window, holds the message and announces it
  private toastError(summary: string, since?: number): void {
    const told = this.toasts
      .messages()
      .some((m) => m.severity === 'error' && m.id > this.toastsBefore);
    if (!told) {
      this.toasts.add({ severity: 'error', summary, life: TOAST_LIFE, announce: false }, since);
    }
  }

  // --- Filtri --------------------------------------------------------------------------------

  protected fieldId(key: string): string {
    return `${this.uid}-${key}`;
  }

  protected rangeLabel(template: string, filter: FmcCrudFilter): string {
    return fmcTableFormat(template, { label: filter.label });
  }

  /** Un filtro di testo parte dopo una pausa dall'ultimo tasto; gli altri subito. */
  protected setFilter(key: string, value: unknown, immediate: boolean): void {
    const text = value === null || value === undefined ? '' : String(value);
    this.filterValues.update((values) => ({ ...values, [key]: text }));
    clearTimeout(this.filterTimer);
    if (immediate) this.applyFilters();
    else {
      this.filterTimer = setTimeout(() => this.applyFilters(), FMC_CRUD_FILTER_DEBOUNCE_MS);
    }
  }

  protected filterKind(filter: FmcCrudFilter): string {
    if (fmcIsRangeFilter(filter)) return 'range';
    const type = filter.type ?? 'text';
    // A range with no `keyTo` is its start alone
    return type === 'date-range' || type === 'datetime-range' ? 'start' : type;
  }

  protected setRange(filter: FmcCrudFilter, range: FmcDateRange | null): void {
    this.ranges.update((all) => ({ ...all, [filter.key]: range }));
    this.filterValues.update((values) => ({
      ...values,
      [filter.key]: range?.from ?? '',
      [filter.keyTo!]: range?.to ?? '',
    }));
    clearTimeout(this.filterTimer);
    this.applyFilters();
  }

  protected readonly periodModes = fmcPeriodModes;

  /** The picker writes the memory itself (`remember`). */
  protected setPeriod(filter: FmcCrudFilter, period: FmcPeriodValue): void {
    this.periods.update((all) => ({ ...all, [filter.key]: period }));
    this.filterValues.update((values) => ({
      ...values,
      ...fmcPeriodFilterValues(filter, period),
    }));
    clearTimeout(this.filterTimer);
    this.applyFilters();
  }

  private keepsMode(filter: FmcCrudFilter): boolean {
    const modes = fmcPeriodModes(filter);
    return !(modes.includes('month') && modes.includes('year'));
  }

  /** The values «Reset» goes back to: `defaultFilters` and `startMode` of each period. */
  private startOfFilters(): {
    values: Record<string, string>;
    periods: Record<string, FmcPeriodValue>;
  } {
    const values: Record<string, string> = { ...this.config().defaultFilters };
    const periods: Record<string, FmcPeriodValue> = {};
    for (const filter of this.periodFilters()) {
      periods[filter.key] = fmcStartPeriod(filter, this.today());
      Object.assign(values, fmcPeriodFilterValues(filter, periods[filter.key]));
    }
    return { values, periods };
  }

  private applyFilters(): void {
    const wrong = this.filters().filter((filter) =>
      fmcIsRangeFilter(filter) ? this.wrongRange(filter) : this.halfDate(filter),
    );
    this.appliedFilters.set(fmcKeepApplied(this.filterValues(), this.appliedFilters(), wrong));
  }

  /** A date filter alone (also a range with no `keyTo`) half written: not to be asked. */
  private halfDate(filter: FmcCrudFilter): boolean {
    const id = this.fieldId(filter.key);
    return !!this.dateFields()
      .find((field) => field.fieldId() === id)
      ?.halfWritten();
  }

  /** The start after the end, or an end half written: not to be asked. */
  private wrongRange(filter: FmcCrudFilter): boolean {
    const range = this.ranges()[filter.key];
    if (range?.from && range.to && range.from > range.to) return true;
    const id = this.fieldId(filter.key);
    return !!this.rangeFields()
      .find((field) => field.fieldId() === id)
      ?.halfWritten();
  }

  // A half written date of a filter already empty would get no new value to replace it
  private discardHalfWrittenDates(): void {
    this.dateFields().forEach((field) => field.discardHalfWritten());
    this.rangeFields().forEach((field) => field.discardHalfWritten());
  }

  protected resetFilters(): void {
    clearTimeout(this.filterTimer);
    this.discardHalfWrittenDates();
    this.periodPickers().forEach((picker) => picker.discardPending());
    const { values: start, periods } = this.startOfFilters();
    this.periods.set(periods);
    // The mode shown goes back to `startMode` here only: the other pages keep the chosen one
    for (const filter of this.periodFilters()) this.periodMemory.resetTo(periods[filter.key]);
    this.filterValues.set(start);
    this.appliedFilters.set({ ...start });
    this.ranges.set(fmcRangeValues(this.filters(), start));
    // Il pulsante si spegne: il focus torna al primo filtro invece di perdersi
    const closed = this.collapsible() && !this.filtersOpen();
    const target = closed
      ? '.fmc-crud-filters-toggle'
      : '.fmc-crud-filters .fmc-input, .fmc-crud-filters fmc-period-picker button';
    afterNextRender(
      () => {
        const control = this.host.nativeElement.querySelector<HTMLElement>(target);
        // No control to take it (a period picker that did not load): «New» or the table
        if (control) control.focus();
        else this.focusStart(true);
      },
      { injector: this.injector },
    );
  }

  protected toggleFilters(): void {
    this.filtersOpen.update((open) => !open);
  }

  /** The columns of a filter on the grid; no style without a grid. */
  protected filterSpan(filter: FmcCrudFilter): number | null {
    const span = filter.type === 'period' ? PERIOD_SPAN : FILTER_SPAN;
    return this.grid() ? (filter.span ?? span) : null;
  }

  private loadFilterOptions(filters: readonly FmcCrudFilter[]): void {
    this.optionsSub.unsubscribe();
    this.optionsSub = new Subscription();
    this.loadedOptions.set({});
    for (const filter of filters) {
      if (!filter.optionsPath) continue;
      this.optionsSub.add(
        this.allPages(filter.optionsPath).subscribe((rows) =>
          this.loadedOptions.update((all) => ({
            ...all,
            [filter.key]: rows.map((row) => fmcFilterChoice(filter, row)),
          })),
        ),
      );
    }
  }

  private allPages(path: string): Observable<unknown[]> {
    const context = this.context() ?? undefined;
    const page = (n: number, seen: unknown[]): Observable<unknown[]> =>
      this.api.list<unknown>(path, { page: n, page_size: OPTIONS_PAGE_SIZE }, context).pipe(
        switchMap(({ count, results }) => {
          const all = [...seen, ...results];
          return results.length && all.length < count ? page(n + 1, all) : of(all);
        }),
        // Le scelte di un filtro non sono la pagina: l'errore lo dice l'interceptor del progetto
        // e l'elenco si carica lo stesso, con il filtro senza scelte
        catchError(() => of(seen)),
      );
    return page(1, []);
  }

  // --- Paginazione e ordinamento -------------------------------------------------------------

  protected changePage(event: FmcPageChange): void {
    // Cambiare le righe per pagina riporta alla prima (lo fa la chiave dell'elenco)
    if (event.pageSize !== this.pageSize()) this.pageSize.set(event.pageSize);
    else this.page.set(event.page);
  }

  // --- Form ----------------------------------------------------------------------------------

  protected startCreate(): void {
    this.message.clear();
    if (this.config().externalForm) this.createRequested.emit();
    else this.openForm(null, null);
  }

  protected startEdit(row: T): void {
    this.message.clear();
    if (this.config().externalForm) this.editRequested.emit(row);
    else this.openForm(row, null);
  }

  protected startCopy(row: T): void {
    this.message.clear();
    if (this.config().externalForm) this.copyRequested.emit(row);
    else this.openForm(null, row);
  }

  private openForm(record: T | null, prefill: T | null): void {
    this.formDirty.set(false);
    this.formState.set({
      record: record as Record<string, unknown> | null,
      prefill: prefill as Record<string, unknown> | null,
    });
  }

  protected closeForm(): void {
    this.formState.set(null);
    this.formDirty.set(false);
  }

  protected formSaved(response: unknown): void {
    // La finestra si chiude prima dell'esito: dentro una finestra modale non si leggerebbe
    this.closeForm();
    this.showOutcome({ severity: 'success', summary: this.texts.saved });
    this.focusAfterLoad = 'restore';
    this.reload();
    this.saved.emit(response);
  }

  /** A save that ends after its window was closed: with the page still there, the list follows it. */
  protected readonly savedAway = (response: unknown): string | null | undefined | void => {
    if (this.destroyRef.destroyed) return this.config().form?.savedAway?.(response);
    this.reload();
    this.saved.emit(response);
  };

  /**
   * Chiusa la finestra il focus torna a chi l'ha aperta (lo fa la finestra); se non c'è più (la riga
   * si è ridisegnata o eliminata), a «Nuovo» o, senza, alla tabella: mai al corpo della pagina.
   */
  // Public: hosts with their own dialogs (the users page) call it when theirs closes
  restoreFocus(): void {
    if (this.focusIsLost()) this.focusStart(true);
  }

  private focusIsLost(): boolean {
    const active = document.activeElement;
    return !active || active === document.body || !active.isConnected;
  }

  /** `error`: il riquadro dell'errore, se c'è; poi «Nuovo» (se `preferNew`) o la regione della tabella. */
  private focusStart(preferNew: boolean, error = false): void {
    const root = this.host.nativeElement;
    const box = error ? root.querySelector<HTMLElement>('.fmc-crud-error') : null;
    if (box) {
      box.focus();
      return;
    }
    const create = preferNew ? root.querySelector<HTMLElement>('.fmc-crud-new') : null;
    if (create) create.focus();
    else this.table()?.focus();
  }

  /**
   * A elenco arrivato dopo «Riprova», un'eliminazione o un'azione: se il pulsante che l'ha
   * lanciata non c'è più il focus non resta sul corpo della pagina (WCAG 2.4.3). Dopo un errore va
   * al riquadro dell'errore; dopo «Riprova» riuscito alla tabella; negli altri casi a «Nuovo».
   */
  private settleFocus(): void {
    const mode = this.focusAfterLoad;
    if (!mode) return;
    this.focusAfterLoad = null;
    afterNextRender(
      () => {
        if (!this.focusIsLost()) return;
        this.focusStart(mode === 'restore', this.loadError() !== '');
      },
      { injector: this.injector },
    );
  }

  // --- Dettaglio -----------------------------------------------------------------------------

  protected openView(row: T): void {
    this.viewing.set(row);
  }

  // --- Eliminazione e azioni di riga ---------------------------------------------------------

  protected askDelete(row: T): void {
    this.message.clear();
    if (this.config().externalDelete) {
      this.removeRequested.emit(row);
      return;
    }
    this.confirmError.set('');
    this.pending.set({ kind: 'delete', row });
  }

  protected onRowAction(event: FmcRowActionEvent<T>): void {
    this.message.clear();
    const action = this.config().rowActions?.find((a) => a.key === event.action.key);
    if (!action?.action) {
      this.rowAction.emit(event);
      return;
    }
    if (action.confirm) {
      this.confirmError.set('');
      this.pending.set({ kind: 'action', row: event.row, action });
    } else {
      this.runAction(action, event.row);
    }
  }

  protected cancelPending(): void {
    if (this.busy()) return;
    this.pending.set(null);
  }

  /** «Conferma» dell'eliminazione o dell'azione: un solo invio alla volta; un errore resta nella finestra. */
  protected confirm(): void {
    const pending = this.pending();
    if (!pending || this.busy()) return;
    this.confirmError.set('');
    const path = this.config().path;
    const id = this.idOf(pending.row);
    // Una riga senza id (rowKey sbagliato, campo non serializzato) non ha un indirizzo: niente
    // richiesta a `clients/undefined/`, l'errore resta nella finestra
    if (id === null) {
      this.confirmError.set(
        pending.kind === 'delete' ? this.texts.deleteError : this.texts.actionError,
      );
      return;
    }
    this.toastsBefore = this.toasts.messages().at(-1)?.id ?? -1;
    const since = this.toasts.mark();
    this.busy.set(true);
    const context = this.context() ?? undefined;
    const call: Observable<unknown> =
      pending.kind === 'delete'
        ? this.api.remove(path, id, context)
        : this.api.action<unknown>(path, id, pending.action.action ?? '', {}, context);
    const name = this.recordName(pending.row);
    const done =
      pending.kind === 'delete'
        ? this.texts.deleted
        : (pending.action.doneMessage ?? this.texts.actionDone);
    const failed = pending.kind === 'delete' ? this.texts.deleteError : this.texts.actionError;
    const removedAway = pending.kind === 'delete' ? this.config().removedAway : undefined;
    // A write is not cancelled with the page: once left, a toast says where it ended
    call.subscribe({
      next: () => {
        if (this.destroyRef.destroyed) {
          this.toasts.addForRecord(name, { severity: 'success', summary: done }, since);
          try {
            removedAway?.(pending.row);
          } catch (error) {
            console.error(error);
          }
          return;
        }
        this.busy.set(false);
        this.pending.set(null);
        this.showOutcome({ severity: 'success', summary: done }, since);
        this.focusAfterLoad = 'restore';
        this.reload();
        if (pending.kind === 'delete') this.removed.emit(pending.row);
      },
      error: (err: unknown) => {
        const reason = fmcErrorDetail(err) ?? failed;
        if (this.destroyRef.destroyed) {
          this.toasts.addForRecord(name, { severity: 'error', summary: reason }, since);
          return;
        }
        this.busy.set(false);
        this.confirmError.set(reason);
        this.toastError(reason, since);
      },
    });
  }

  /** Un'azione senza conferma: parte subito, e l'esito si dice sulla pagina (non c'è una finestra). */
  private runAction(action: FmcCrudRowAction<T>, row: T): void {
    if (this.actionRunning()) return;
    const id = this.idOf(row);
    if (id === null) {
      this.showOutcome({ severity: 'error', summary: this.texts.actionError });
      return;
    }
    this.actionRunning.set(true);
    const since = this.toasts.mark();
    const name = this.recordName(row);
    const done = action.doneMessage ?? this.texts.actionDone;
    this.api
      .action<unknown>(this.config().path, id, action.action ?? '', {}, this.context() ?? undefined)
      .subscribe({
        next: () => {
          if (this.destroyRef.destroyed) {
            this.toasts.addForRecord(name, { severity: 'success', summary: done }, since);
            return;
          }
          this.actionRunning.set(false);
          this.showOutcome({ severity: 'success', summary: done }, since);
          this.focusAfterLoad = 'restore';
          this.reload();
        },
        error: (err: unknown) => {
          const reason = fmcErrorDetail(err) ?? this.texts.actionError;
          if (this.destroyRef.destroyed) {
            this.toasts.addForRecord(name, { severity: 'error', summary: reason }, since);
            return;
          }
          this.actionRunning.set(false);
          this.showOutcome({ severity: 'error', summary: reason }, since);
        },
      });
  }

  // --- Download ------------------------------------------------------------------------------

  protected download(event: FmcDownloadEvent<T>): void {
    this.message.clear();
    const config = this.config();
    const failed = () => this.showOutcome({ severity: 'error', summary: this.texts.downloadError });
    let path: string | null;
    if (config.downloadPath) path = config.downloadPath(event);
    else {
      const id = this.idOf(event.row);
      // Senza id non c'è un indirizzo da scaricare: lo si dice, invece di chiedere `clients/undefined/…`
      if (id === null) {
        failed();
        return;
      }
      try {
        path = `${config.path}${fmcPathSegment(id)}/download/`;
      } catch {
        // un id come `..` cambierebbe l'indirizzo: non si chiede niente
        failed();
        return;
      }
    }
    if (!path) return;
    this.api
      .download(path, {}, this.context() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // Il nome lo dà il backend (D50); senza, quello del pacchetto
        next: ({ blob, filename }) => downloadBlob(blob, filename ?? this.texts.downloadName),
        error: failed,
      });
  }

  // --- Aiuti ---------------------------------------------------------------------------------

  /** L'id della riga, o `null` se non c'è: una richiesta senza id non parte (mai `…/undefined/`). */
  private idOf(row: T): FmcId | null {
    const id = fmcResolve(row, this.config().table?.rowKey ?? 'id');
    if (typeof id === 'number') return Number.isFinite(id) ? id : null;
    return typeof id === 'string' && id.trim() !== '' ? id : null;
  }

  private recordName(row: T): string {
    return fmcRecordName(this.config(), row);
  }
}
