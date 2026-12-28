// Eccezione A11: lo scheletro lavora su record e righe di cui non sa niente (`Record<string, unknown>`
// nelle API pubbliche; `any` solo nei contesti dei modelli e nelle righe delle dipendenze).
import { NgTemplateOutlet } from '@angular/common';
import type { HttpContext } from '@angular/common/http';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  contentChildren,
  DestroyRef,
  effect,
  ElementRef,
  EnvironmentInjector,
  inject,
  Injector,
  input,
  isDevMode,
  linkedSignal,
  LOCALE_ID,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, type AbstractControl } from '@angular/forms';
import { FmcConfirmDialog } from '@fmc/ui/dialog';
import { FmcMessage, FmcToastService } from '@fmc/ui/feedback';
import {
  FMC_FIELD_HELP_MAX_LENGTH,
  FmcAddressField,
  FmcAmountField,
  FmcAutocompleteField,
  FmcCheckboxField,
  FmcCheckboxGroupField,
  FmcDateField,
  FmcFieldGroup,
  FmcFieldTip,
  FmcFileField,
  FmcNumberField,
  FmcPasswordField,
  FmcSelectField,
  FmcServerErrors,
  FmcTextareaField,
  FmcTextField,
  FmcTimeField,
  fmcFieldError,
  formatFileSize,
  type FmcAddressSuggestion,
  type FmcDateMode,
  type FmcOption,
  type FmcTextType,
} from '@fmc/ui/form';
import { FmcCrudApi, type FmcId } from '@fmc/ui/http';
import type { FmcHoursServerErrors } from '@fmc/ui/opening-hours';
import { FmcRecordStamp, fmcStampFields } from '@fmc/ui/record';
import { FMC_APP_SETTINGS_TEXTS_TOKEN, FMC_FORM_TEXTS, FMC_META_FORM_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcUnsavedChanges } from '@fmc/ui/unsaved-changes';
import {
  catchError,
  defaultIfEmpty,
  distinctUntilChanged,
  map,
  merge,
  Observable,
  of,
  startWith,
  Subscription,
  switchMap,
  timer,
} from 'rxjs';
import {
  fmcAddressFill,
  fmcAmountDecimals,
  fmcBuildBody,
  fmcBuildFields,
  fmcDateMode,
  fmcDedupeChoices,
  fmcFieldHelp,
  fmcInputType,
  fmcSameValue,
  fmcSections,
  fmcServerErrorBody,
  fmcSplitServerErrors,
  type FmcSection,
} from './meta-logic';
import { FmcMetaHoursField } from './meta-hours-field';
import {
  addRow,
  adoptIds,
  buildScope,
  canAdd,
  canMove,
  canRemove,
  errorShape,
  forgetRowSecrets,
  invalidScope,
  markSaved,
  moveRow,
  removeRow,
  rowPath,
  scopeValues,
  touchScope,
  type Row,
  type RowsHooks,
  type RowsList,
  type Scope,
  type SentRows,
} from './meta-rows';
import {
  FmcConflicts,
  FmcFormRows,
  FmcFormSection,
  type FmcFormRowsContext,
  type FmcFormRowsOutlet,
} from './meta-templates';
import type {
  FmcAddressSearch,
  FmcFieldChoice,
  FmcFieldDependency,
  FmcFormCell,
  FmcFormField,
  FmcFormMetadata,
  FmcFormOwnPassword,
  FmcRecordNameOf,
  FmcSavedAway,
} from './meta-types';

let nextId = 0;

/** Righe per pagina quando si caricano le scelte di una cascata: si scorrono tutte le pagine. */
const DEPENDENCY_PAGE_SIZE = 100;
/** Attesa, in millisecondi, dall'ultimo cambio del campo che pilota una cascata. */
export const FMC_META_DEPENDENCY_DEBOUNCE_MS = 150;
const TOAST_LIFE = 4000;
// A request that ended with nothing: an interceptor that returns EMPTY
const NO_ANSWER = Symbol('no answer');

/** `empty` = risposta valida senza scelte; `error` = la richiesta è fallita (non si sa cosa c'è). */
type DependencyState = 'waiting' | 'loading' | 'ready' | 'empty' | 'error';

/** The first field of a box, or its first button. */
function firstControl(box: Element): HTMLElement | null {
  const free = ':not([disabled])';
  return (
    box.querySelector<HTMLElement>(
      `input${free}, select${free}, textarea${free}, [role="combobox"]${free}`,
    ) ?? box.querySelector<HTMLElement>(`button${free}`)
  );
}

/** What the message of a save that outlives the form needs, read before the request. */
interface Away {
  name: string;
  labels: Readonly<Record<string, string>>;
  savedAway: FmcSavedAway | null;
  /** Taken as the request leaves (`FmcToastService.mark`). */
  since: number;
}

/** Il `409` in attesa di conferma. */
interface Conflict {
  detail: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: Record<string, any>;
}

/**
 * Form generato dai metadati `OPTIONS` di DRF (U04): un componente di `@fmc/ui/form` per ogni tipo
 * di campo (S10), etichette, obbligatorietà, scelte, limiti, segnaposto e tooltip letti dal
 * backend. Il form segue il modello Django e non si riscrive nel frontend.
 *
 * - **Dati**: `path` (+ `recordId` in modifica) carica i metadati con `FmcCrudApi.options`, e salva
 *   con `create` (POST) o `update` (PATCH); oppure `metadata` già pronto (catalogo, test).
 *   `record` dà i valori da modificare, `prefill` quelli di una copia. Senza `path` il form non
 *   invia: `saved` emette il corpo che sarebbe partito.
 * - **Sezioni** solo da `form_groups` del backend (U23), con `fmc-field-group`; senza, una sezione
 *   sola. La nota di una sezione è in `groupNotes`; il contenuto proprio di una sezione con
 *   `ng-template [fmcFormSection]="'chiave'"`.
 * - **After the fields**: content with the attribute `fmcAfterFields` (rows of the page that are not
 *   of a section) is drawn after the fields and before who and when (U40). It is inside the
 *   `<form>`: no `<form>` of its own in it, and buttons with their `type`.
 * - **Eccezioni** per nome di campo in `cells` (K02): larghezza su 12 colonne, `enableWhen`,
 *   `autocomplete`, `addressSearch`, `placeholder`, `options`, `hidden`. `dependencies` per le select
 *   a cascata. `lockedFields`: visibili, mai inviati.
 * - **Errori** (U04): il `400` mette il testo sul campo che l'ha causato e porta il focus sul primo;
 *   `detail`, `non_field_errors` e i campi non disegnati vanno nel messaggio generale (`role="alert"`).
 *   Rete (stato 0) e 5xx dicono sempre «non si è potuto salvare»: il loro corpo non si mostra.
 * - **Checks** of the project (`cells.<field>.check`): asked before sending, shown on the field;
 *   one that gives a message stops the send, told also at the head, as for a validator.
 * - **Rows** (U33): a nested serializer with `many=True` is a `FormArray` of rows (meta-rows.ts),
 *   drawn on the same grid, sent with the record in one request; the messages of the server go on
 *   the field of the row and move with it. `cells.<list>.rows` and `ng-template fmcFormRows`.
 * - **`409` `confirm_required`**: `fmc-confirm-dialog` (focus su «Cancel») con il `detail` e il
 *   modello `fmcConflicts` (`conflicts` del corpo, facoltativo); alla conferma rimanda lo stesso
 *   corpo con `confirm: true`. La convenzione di `confirm` la deve seguire il backend del progetto.
 * - **Invio**: un solo invio alla volta, JSON o `FormData` se c'è un file (D13). Con `hideActions`
 *   i pulsanti non ci sono e il contenitore chiama `submit()`.
 * - **Leaving while it saves**: the request is not cancelled, and `dirty` is false meanwhile.
 *   Closing or reloading the page would cancel it, so then the browser warns (`holdUnload`). A form
 *   destroyed by then changes nothing and emits nothing: a toast says the outcome with the name of
 *   the record (`recordName`), also beside one of an interceptor, and `savedAway` is told of a
 *   success.
 * - **Outcome** (U10): a save is told by `fmc-message` at the head and by a toast; a refusal by the
 *   general message and by a toast. The toast is only visual where the message announces the same,
 *   and is left out when the host or its interceptor has already sent one. `savedMessage` and
 *   `toast` turn them off: the management page says the save itself.
 * - `dirtyChange` dice se ci sono modifiche dell'utente non salvate: per `fmc-form-dialog` (U05).
 *
 * La configurazione (`cells`, `dependencies`, `lockedFields`) deve essere stabile (una costante o un
 * signal): se cambia a form aperto il form si ricostruisce e perde ciò che è stato scritto.
 */
@Component({
  selector: 'fmc-meta-form',
  imports: [
    ReactiveFormsModule,
    NgTemplateOutlet,
    FmcAddressField,
    FmcAmountField,
    FmcAutocompleteField,
    FmcCheckboxField,
    FmcCheckboxGroupField,
    FmcConfirmDialog,
    FmcDateField,
    FmcFieldGroup,
    FmcFieldTip,
    FmcFileField,
    FmcMessage,
    FmcMetaHoursField,
    FmcNumberField,
    FmcPasswordField,
    FmcRecordStamp,
    FmcSelectField,
    FmcTextareaField,
    FmcTextField,
    FmcTimeField,
    FmcTip,
  ],
  templateUrl: './meta-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FmcMetaForm {
  /** Risorsa (`clients/`, senza barra iniziale e con quella finale), come in `FmcCrudApi`. */
  readonly path = input<string | null>(null);
  /** Il record da modificare: con `path` carica i metadati del dettaglio (`actions.PUT`) e invia con PATCH. */
  readonly recordId = input<FmcId | null>(null);
  /** Metadati già pronti: niente richiesta `OPTIONS`. */
  readonly metadata = input<FmcFormMetadata | null>(null);
  /** I valori da modificare; il suo `id` vale come `recordId` se questo manca. Le FK si leggono da `team` per `team_id`. */
  readonly record = input<Record<string, unknown> | null>(null);
  /** Valori per precompilare una creazione (copia di un record). */
  readonly prefill = input<Record<string, unknown> | null>(null);
  /** Eccezioni per nome di campo (K02). */
  readonly cells = input<Readonly<Record<string, FmcFormCell>>>({});
  /** Select a cascata. */
  readonly dependencies = input<readonly FmcFieldDependency[]>([]);
  /** Nota di una sezione, per chiave del gruppo (avvertenza che vale per tutta la sezione). */
  readonly groupNotes = input<Readonly<Record<string, string>>>({});
  /** Campi che l'utente vede ma non può cambiare: disabilitati e mai inviati. */
  readonly lockedFields = input<readonly string[]>([]);
  /** AU13: password of who acts, asked only for some edits; without a `path` it is in the body of `saved`. */
  readonly ownPassword = input<FmcFormOwnPassword | null>(null);
  /** Dentro una finestra: il focus va sul primo campo appena il form è pronto (U05). */
  readonly focusFirst = input(false, { transform: booleanAttribute });
  /** Niente Salva e Annulla: il contenitore invia con `submit()`. */
  readonly hideActions = input(false, { transform: booleanAttribute });
  /** Testo del pulsante di invio, al posto di `save` di `FMC_META_FORM_TEXTS`. */
  readonly submitLabel = input<string | null>(null);
  /** Suggestion of the submit button (U41): what sending does; without, a generic one. */
  readonly submitTip = input<string | null>(null);
  /** Contesto delle richieste, per chi mostra da sé gli errori (lo legge l'interceptor del progetto). */
  readonly context = input<HttpContext | null>(null);
  /** The message of a save at the head of the form; off where the page around says it. */
  readonly savedMessage = input(true, { transform: booleanAttribute });
  /**
   * The toast of a save and of a refusal; off for who sends their own later. It does not turn off the
   * message of a save that ends after the form is gone: the host is gone with it.
   */
  readonly toast = input(true, { transform: booleanAttribute });
  /**
   * The record in the message of a save that ends after the form is gone: a text, or a function of
   * the values sent; without, its first text.
   */
  readonly recordName = input<string | FmcRecordNameOf | null>(null);
  /** Told a save that ends after the form is gone, in place of `saved`. */
  readonly savedAway = input<FmcSavedAway | null>(null);

  /** Salvato: la risposta del server (o il corpo, senza `path`). */
  readonly saved = output<unknown>();
  readonly cancelled = output<void>();
  /** Ci sono (o non ci sono più) modifiche dell'utente non salvate. */
  readonly dirtyChange = output<boolean>();

  private readonly api = inject(FmcCrudApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  // For what runs also after a host has destroyed the form
  private readonly appInjector = inject(EnvironmentInjector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly toasts = inject(FmcToastService);
  private readonly unsaved = inject(FmcUnsavedChanges);
  private readonly locale = inject(LOCALE_ID);
  protected readonly texts = inject(FMC_META_FORM_TEXTS);
  private readonly formTexts = inject(FMC_FORM_TEXTS);
  // The one «Saving…» of the package: the meta form has no key of its own for it
  protected readonly savingText = inject(FMC_APP_SETTINGS_TEXTS_TOKEN).saving;
  private readonly uid = nextId++;

  private readonly sectionTemplates = contentChildren(FmcFormSection);
  private readonly rowTemplates = contentChildren(FmcFormRows);
  protected readonly conflictsTemplate = contentChild(FmcConflicts);
  // The template of a list of rows, for a list inside the rows the page draws
  private readonly rowsBlock = viewChild<TemplateRef<unknown>>('rowsTpl');

  private readonly meta = signal<FmcFormMetadata | null>(null);
  private readonly state = signal<Scope | null>(null);
  /** Messages of the `400` inside the lists of rows, by path. */
  private readonly rowErrors = signal<FmcServerErrors | null>(null);
  protected readonly loadFailed = signal(false);
  private readonly savingState = signal(false);
  private readonly dirtyState = signal(false);
  // What the user has changed, also while it is on its way
  private edited = false;
  private readonly error = signal('');
  // The general message only says «check the fields»: it goes when they have all been changed
  private readonly onlyFields = signal(false);
  private readonly uncorrected = signal<ReadonlySet<string>>(new Set());
  protected readonly shownError = computed(() =>
    this.onlyFields() && !this.uncorrected().size && !this.rowErrors()?.size ? '' : this.error(),
  );
  // The ids of the record that was saved, before and after: the message is about it
  private readonly savedIds = signal<readonly (FmcId | null)[]>([]);
  protected readonly savedText = computed(() =>
    this.savedIds().includes(this.editId()) ? this.texts.saved : null,
  );
  // The last toast there was when the request left: what comes later may have told its outcome
  private toastsBefore = -1;
  // A `clear()` of the toasts after the send drops what this send has to say
  private toastsSince = 0;
  // What had the focus when a save left: the inert fields lose it
  private held: HTMLElement | null = null;
  protected readonly conflict = signal<Conflict | null>(null);
  /** Errore del `400` sul campo che l'ha causato; sparisce quando quel campo cambia (U04). */
  private readonly serverErrors = signal<Record<string, string>>({});
  /** Errori annidati del campo orari (giorno → testi): un oggetto nuovo a ogni `400`. */
  private readonly hoursErrors = signal<Record<string, FmcHoursServerErrors>>({});
  /** Messages of the `check` of the project, by field (`checkKey`). */
  private readonly checkErrors = signal<ReadonlyMap<string, string | readonly string[]>>(new Map());
  // After a refused send the checks follow what is written
  private refused = false;
  // Refused here, before any request: the message at the head goes when everything passes
  private refusedBeforeSend = false;
  private readonly choicesByField = signal<Record<string, FmcFieldChoice[]>>({});
  private readonly dependencyState = signal<Record<string, DependencyState>>({});
  /** Segreti dopo un salvataggio: `true` se ora c'è un valore salvato. */
  private readonly secretOverride = signal<Record<string, boolean>>({});
  private wiring = new Subscription();
  private readonly optionCache = new WeakMap<readonly FmcFieldChoice[], FmcOption<string>[]>();
  private readonly contexts = new WeakMap<RowsList, FmcFormRowsContext>();
  private readonly outlets = new WeakMap<RowsList, FmcFormRowsOutlet>();
  private readonly rowHooks: RowsHooks = {
    changed: (paths) =>
      this.rowErrors.update(
        (errors) => errors && paths.reduce((all, path) => all.without(path), errors),
      ),
    removed: (list, index) =>
      this.rowErrors.update((errors) => errors && errors.removeRow(list, index)),
    moved: (list, from, to) =>
      this.rowErrors.update((errors) => errors && errors.moveRow(list, from, to)),
    // After the render: a live region still inert would not announce it
    stale: (list) =>
      afterNextRender(() => list.announcement.set(this.staleText(list)), {
        injector: this.injector,
      }),
    warn: (message) => {
      if (isDevMode()) console.warn(message);
    },
  };

  // AU13: apart from the form group, so it is never in its values; emptied when hidden, saved, rebuilt or destroyed
  protected readonly ownPasswordControl = new FormControl('', { nonNullable: true });
  protected readonly ownPasswordError = signal('');
  private readonly ownPasswordWanted = signal(false);
  // The server asked it although the rule said no: the record was changed after it was read
  private readonly ownPasswordRefused = signal(false);
  /** What to ask, or `null` while nothing is asked. */
  protected readonly askedPassword = computed(() =>
    this.ownPasswordWanted() || this.ownPasswordRefused() ? this.ownPassword() : null,
  );

  /** Un invio in corso: i pulsanti sono spenti e un secondo invio non parte. */
  readonly saving = this.savingState.asReadonly();
  /**
   * Modifiche dell'utente non salvate. False while they are being saved: the request goes on also
   * if the form is left, so there is nothing to lose to ask about.
   */
  readonly dirty = this.dirtyState.asReadonly();

  private readonly editId = computed<FmcId | null>(() => {
    const id = this.recordId() ?? this.record()?.['id'];
    return typeof id === 'number' || typeof id === 'string' ? id : null;
  });
  protected readonly editing = computed(() => this.editId() !== null);
  // Who and when as a save has answered them, until the host gives another record
  private readonly answered = linkedSignal<unknown, object | null>({
    source: () => [this.record(), this.editId()],
    computation: () => null,
  });
  /** U40: who and when, only of a record being edited. */
  protected readonly stamped = computed(() =>
    this.editing() ? { ...this.record(), ...this.answered() } : null,
  );
  private readonly cascadeFields = computed(() => new Set(this.dependencies().map((d) => d.field)));

  /** Il form costruito dai metadati; `null` finché i metadati non sono arrivati. */
  protected readonly form = computed(() => this.state()?.group ?? null);

  /** I campi, con le scelte della cascata e lo stato dei segreti dopo un salvataggio. */
  protected readonly fields = computed<FmcFormField[]>(() => {
    const fields = this.state()?.fields ?? [];
    const choices = this.choicesByField();
    const secrets = this.secretOverride();
    return fields.map((f) => {
      let out = f;
      if (choices[f.name]) out = { ...out, choices: choices[f.name] };
      if (f.name in secrets) {
        out = { ...out, secretSet: secrets[f.name], required: out.required && !secrets[f.name] };
      }
      return out;
    });
  });

  protected readonly sections = computed<FmcSection[]>(() =>
    fmcSections(
      this.fields(),
      this.meta()?.form_groups,
      this.groupNotes(),
      new Set(this.sectionTemplates().map((t) => t.key())),
    ),
  );

  /** Scelte di select, FK scrivibili e selezioni multiple, con i valori in stringa come quelli del form. */
  protected options(f: FmcFormField): FmcOption<string>[] {
    let options = this.optionCache.get(f.choices);
    if (!options) {
      options = f.choices.map((c) => ({ value: String(c.value), label: String(c.display_name) }));
      this.optionCache.set(f.choices, options);
    }
    return options;
  }

  constructor() {
    // Metadati: dati dal progetto o richiesta OPTIONS. Una richiesta nuova annulla la precedente
    // (A18): un cambio di record non lascia che arrivi la risposta del vecchio
    toObservable(
      computed(() => ({ metadata: this.metadata(), path: this.path(), id: this.editId() })),
    )
      .pipe(
        switchMap(({ metadata, path, id }) => {
          if (metadata || !path) return of({ meta: metadata ?? {}, failed: false });
          this.loadFailed.set(false);
          const context = untracked(this.context) ?? undefined;
          return this.api.options<FmcFormMetadata>(path, id ?? undefined, context).pipe(
            map((meta) => ({ meta, failed: false })),
            catchError(() => of({ meta: null, failed: true })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ meta, failed }) => {
        this.loadFailed.set(failed);
        this.meta.set(meta);
        if (failed) this.state.set(null);
      });

    // Il form si costruisce sui campi; se cambiano i dati si ricostruisce da capo
    const base = computed(() => {
      const meta = this.meta();
      if (!meta) return null;
      return fmcBuildFields({
        metadata: meta,
        editing: this.editing(),
        record: this.record(),
        prefill: this.prefill(),
        cells: this.cells(),
        locked: this.lockedFields(),
        cascade: this.cascadeFields(),
        warn: this.rowHooks.warn,
      });
    });
    effect(() => {
      const fields = base();
      untracked(() => this.rebuild(fields));
    });
    this.ownPasswordControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.ownPasswordError.set('');
      const own = this.ownPassword();
      if (own) this.corrected(own.name);
      this.settleRefusal();
    });
    this.destroyRef.onDestroy(() => {
      this.wiring.unsubscribe();
      this.forgetOwnPassword();
    });
  }

  // ── Costruzione del form ────────────────────────────────────────────────────────

  private rebuild(fields: FmcFormField[] | null): void {
    this.wiring.unsubscribe();
    this.wiring = new Subscription();
    this.serverErrors.set({});
    this.hoursErrors.set({});
    this.rowErrors.set(null);
    this.checkErrors.set(new Map());
    this.refused = false;
    this.refusedBeforeSend = false;
    this.choicesByField.set({});
    this.dependencyState.set({});
    this.secretOverride.set({});
    this.error.set('');
    this.conflict.set(null);
    this.forgetOwnPassword();
    this.setDirty(false);
    if (!fields) {
      this.state.set(null);
      return;
    }
    const scope = buildScope(
      fields,
      this.cells(),
      null,
      this.record() !== null,
      this.rowHooks,
      this.wiring,
    );
    const form = scope.group;
    this.state.set(scope);
    this.wireErrors(form, fields);
    this.wireDependencies(form);
    this.wireOwnPassword(form);
    // After `wireErrors`: the message of a field is gone before its check is asked again
    this.wiring.add(
      form.valueChanges.subscribe(() => {
        if (this.refused) this.runChecks(scope);
        this.settleRefusal();
      }),
    );
    if (this.focusFirst()) this.focusFirstField();
  }

  private settleRefusal(): void {
    const state = this.state();
    if (!this.refusedBeforeSend || !state) return;
    const missing = this.askedPassword() !== null && !this.ownPasswordControl.value;
    if (this.checkErrors().size || invalidScope(state) || missing) return;
    this.refusedBeforeSend = false;
    this.error.set('');
  }

  // ── Checks of the project ───────────────────────────────────────────────────────

  private checkKey(name: string, row: Row | null): string {
    return row ? `${row.key}:${name}` : name;
  }

  /** Asks the checks of what is going to be sent; `true` when none has a message. */
  private runChecks(scope: Scope): boolean {
    const found = new Map<string, string | readonly string[]>();
    const visit = (part: Scope, row: Row | null): void => {
      const cells = row ? row.cells : this.cells();
      const values = part.group.getRawValue() as Record<string, unknown>;
      for (const { name } of part.fields) {
        const list = part.lists.get(name);
        if (list) {
          for (const inner of list.rows()) if (inner.included) visit(inner, inner);
          continue;
        }
        const check = cells[name]?.check;
        const control = part.group.get(name);
        // `VALID` only: off has nothing to check, and an invalid value has its own message
        if (!check || control?.status !== 'VALID') continue;
        const message = fmcFieldError(check(control.value, values));
        if (message !== null) found.set(this.checkKey(name, row), message);
      }
    };
    visit(scope, null);
    this.checkErrors.set(found);
    return !found.size;
  }

  // ── Password of who acts (AU13) ─────────────────────────────────────────────────

  private wireOwnPassword(form: FormGroup): void {
    const own = this.ownPassword();
    if (!own) return;
    const apply = () => {
      this.ownPasswordWanted.set(own.when(form.getRawValue(), this.record()));
      if (!this.askedPassword()) this.ownPasswordControl.reset();
    };
    apply();
    this.wiring.add(form.valueChanges.subscribe(apply));
  }

  private forgetOwnPassword(): void {
    this.ownPasswordControl.reset();
    this.ownPasswordError.set('');
    this.ownPasswordWanted.set(false);
    this.ownPasswordRefused.set(false);
  }

  protected ownPasswordId(own: FmcFormOwnPassword): string {
    return `fmc-meta-${this.uid}-${own.name}`;
  }

  private wireErrors(form: FormGroup, fields: readonly FmcFormField[]): void {
    // «Modificato» è ciò che scrive l'utente: i valori messi dal codice (cascata, regole) non contano
    this.wiring.add(form.valueChanges.subscribe(() => this.setDirty(form.dirty)));
    // L'errore del server su un campo resta finché quel campo non cambia (U04). Conta solo un
    // valore diverso: un campo che si ricontrolla da solo (gli orari, quando arrivano nuovi errori)
    // emette `valueChanges` senza che l'utente abbia scritto niente. Gli errori per giorno degli
    // orari li toglie il campo stesso, giorno per giorno
    for (const { name, kind } of fields) {
      // The lists of rows look after their own messages
      if (kind === 'rows') continue;
      const control = form.get(name)!;
      let last = control.value;
      this.wiring.add(
        control.valueChanges.subscribe((value) => {
          if (fmcSameValue(last, value)) return;
          last = value;
          this.clearServerError(name, kind !== 'hours');
        }),
      );
    }
  }

  private setDirty(value: boolean): void {
    this.edited = value;
    this.publishDirty();
  }

  private setSaving(value: boolean): void {
    this.savingState.set(value);
    this.publishDirty();
  }

  private publishDirty(): void {
    const dirty = this.edited && !this.savingState();
    if (this.dirtyState() === dirty) return;
    this.dirtyState.set(dirty);
    this.dirtyChange.emit(dirty);
  }

  private corrected(name: string): void {
    const rest = new Set(this.uncorrected());
    if (rest.delete(name)) this.uncorrected.set(rest);
  }

  private clearServerError(name: string, nested: boolean): void {
    this.corrected(name);
    if (name in this.serverErrors()) {
      const { [name]: _removed, ...rest } = this.serverErrors();
      this.serverErrors.set(rest);
    }
    if (nested && name in this.hoursErrors()) {
      const { [name]: _removed, ...rest } = this.hoursErrors();
      this.hoursErrors.set(rest);
    }
  }

  // ── Select a cascata ────────────────────────────────────────────────────────────

  private wireDependencies(form: FormGroup): void {
    for (const dep of this.dependencies()) {
      const drivers = dep.dependsOn
        .map((name) => form.get(name))
        .filter((c): c is AbstractControl => !!c);
      if (!form.get(dep.field) || !drivers.length) continue;
      // `startWith` carica subito (creazione e modifica partono con la lista giusta); i cambi dopo
      // aspettano una pausa. switchMap annulla attesa e richiesta quando il campo guida cambia (A18)
      const key = () => JSON.stringify(dep.dependsOn.map((n) => form.get(n)?.value ?? ''));
      this.wiring.add(
        merge(...drivers.map((c) => c.valueChanges))
          .pipe(
            startWith(null),
            switchMap((_, index) => (index === 0 ? of(0) : timer(FMC_META_DEPENDENCY_DEBOUNCE_MS))),
            map(key),
            distinctUntilChanged(),
            switchMap(() => this.loadChoices(dep, form)),
          )
          .subscribe(({ choices, state }) => this.applyChoices(dep, form, choices, state)),
      );
    }
  }

  private loadChoices(
    dep: FmcFieldDependency,
    form: FormGroup,
  ): Observable<{ choices: FmcFieldChoice[]; state: DependencyState }> {
    const source = dep.source(form.getRawValue());
    if (!source) return of({ choices: [], state: 'waiting' as const });
    this.setDependencyState(dep.field, 'loading');
    return this.allPages(source.path, source.params ?? {}).pipe(
      map((rows) => {
        const choices = fmcDedupeChoices(
          rows.map((row) => {
            const { value, label } = dep.map(row);
            return { value, display_name: label };
          }),
        );
        return { choices, state: choices.length ? ('ready' as const) : ('empty' as const) };
      }),
      // L'errore della richiesta lo mostra l'interceptor del progetto; qui lo stato `error` dice al
      // campo che le scelte non ci sono, senza far credere che l'elenco sia vuoto
      catchError(() => of({ choices: [], state: 'error' as const })),
    );
  }

  private allPages(path: string, params: Record<string, string | number>): Observable<unknown[]> {
    const context = this.context() ?? undefined;
    const page = (n: number, seen: unknown[]): Observable<unknown[]> =>
      this.api
        .list<unknown>(path, { ...params, page: n, page_size: DEPENDENCY_PAGE_SIZE }, context)
        .pipe(
          switchMap(({ count, results }) => {
            const all = [...seen, ...results];
            return results.length && all.length < count ? page(n + 1, all) : of(all);
          }),
        );
    return page(1, []);
  }

  /**
   * Sostituisce le scelte; azzera il valore solo se una risposta valida non lo contiene (in
   * modifica il valore del record c'è). Se il caricamento è fallito il valore resta com'è: non si
   * sa cosa c'è nell'elenco, e azzerarlo farebbe perdere il dato al prossimo salvataggio.
   */
  private applyChoices(
    dep: FmcFieldDependency,
    form: FormGroup,
    choices: FmcFieldChoice[],
    state: DependencyState,
  ): void {
    this.choicesByField.update((all) => ({ ...all, [dep.field]: choices }));
    this.setDependencyState(dep.field, state);
    if (state === 'error') return;
    const control = form.get(dep.field);
    const current = control?.value;
    if (current == null || current === '') return;
    if (!choices.some((c) => String(c.value) === String(current))) control?.setValue(null);
  }

  private setDependencyState(field: string, state: DependencyState): void {
    this.dependencyState.update((all) => ({ ...all, [field]: state }));
  }

  /** Voce vuota di una select a cascata, secondo lo stato del caricamento; `null` = quella del pacchetto. */
  protected emptyLabel(f: FmcFormField, row: Row | null): string | null {
    const dep = row ? undefined : this.dependencies().find((d) => d.field === f.name);
    if (!dep) return null;
    switch (this.dependencyState()[f.name]) {
      case 'loading':
        return this.texts.loadingOptions;
      case 'waiting':
        return dep.waitingHint ?? null;
      case 'empty':
        return dep.emptyHint ?? this.texts.noOptions;
      default:
        return null;
    }
  }

  // ── Aiuti per il template ───────────────────────────────────────────────────────

  protected fieldId(f: FmcFormField, row: Row | null = null): string {
    return `fmc-meta-${this.uid}-${row ? `row${row.key}-` : ''}${f.name}`;
  }

  protected controlOf(f: FmcFormField, row: Row | null): FormControl {
    return (row ? row.group : this.form()!).get(f.name) as FormControl;
  }

  /**
   * Quello del `check` del progetto; se no l'errore del server sul campo, o quello delle scelte di
   * una cascata che non si sono caricate.
   */
  protected fieldError(f: FmcFormField, row: Row | null): string | readonly string[] | null {
    const checked = this.checkErrors().get(this.checkKey(f.name, row));
    if (checked) return checked;
    if (row) return this.rowErrors()?.at(`${rowPath(row)}.${f.name}`) ?? null;
    if (f.name in this.serverErrors()) return this.serverErrors()[f.name];
    return this.dependencyState()[f.name] === 'error' ? this.texts.optionsLoadError : null;
  }

  protected help(f: FmcFormField): string | null {
    return fmcFieldHelp(f, this.texts.secretSaved).help;
  }

  protected tooltip(f: FmcFormField): string | null {
    return fmcFieldHelp(f, this.texts.secretSaved).tooltip;
  }

  protected cellOf(f: FmcFormField, row: Row | null): FmcFormCell | undefined {
    return (row ? row.cells : this.cells())[f.name];
  }

  protected placeholder(f: FmcFormField, row: Row | null): string | null {
    return this.cellOf(f, row)?.placeholder ?? f.meta.placeholder ?? null;
  }

  /** Default della select dai metadati (in cima, senza voce vuota), solo se è fra le scelte. */
  protected selectDefault(f: FmcFormField): string | null {
    const initial = f.meta.initial;
    if (initial == null || initial === '') return null;
    const value = String(initial);
    return f.choices.some((c) => String(c.value) === value) ? value : null;
  }

  protected amountDecimals(f: FmcFormField): number | null {
    return fmcAmountDecimals(f.meta);
  }

  protected dateMode(f: FmcFormField): FmcDateMode {
    return fmcDateMode(f.meta);
  }

  /** Anni da scegliere nei modi a select: minimo e massimo del backend. */
  protected dateLimit(f: FmcFormField, which: 'min' | 'max'): number | null {
    if (fmcDateMode(f.meta) === 'date') return null;
    return (which === 'min' ? f.meta.min_value : f.meta.max_value) ?? null;
  }

  protected textType(f: FmcFormField): FmcTextType {
    const type = fmcInputType(f.meta);
    // Un indirizzo web resta «text»: con type=url il browser rifiuterebbe «www.sito.it» (senza
    // https://), che il backend accetta; inputmode porta comunque la tastiera giusta
    return type === 'email' || type === 'tel' ? type : 'text';
  }

  protected inputmode(f: FmcFormField): string | null {
    return fmcInputType(f.meta) === 'url' ? 'url' : null;
  }

  /** Limite di peso («Maximum 5 MB.») sotto il pulsante, separato dall'aiuto (che oltre 40 caratteri va nel pallino). */
  protected fileLimit(f: FmcFormField): string | null {
    const max = f.meta.max_size;
    return max ? this.texts.fileLimit.replace('{size}', formatFileSize(max, this.locale)) : null;
  }

  protected isImage(f: FmcFormField): boolean {
    return f.meta.type === 'image upload';
  }

  protected addressSearch(f: FmcFormField, row: Row | null): FmcAddressSearch | null {
    return this.cellOf(f, row)?.addressSearch ?? null;
  }

  // Inside a row the messages of a day are one text under the field
  protected hoursError(f: FmcFormField, row: Row | null): FmcHoursServerErrors | null {
    return row ? null : (this.hoursErrors()[f.name] ?? null);
  }

  protected sectionTemplate(key: string) {
    return this.sectionTemplates().find((t) => t.key() === key)?.template ?? null;
  }

  /**
   * Il suggerimento scelto riempie gli altri campi (`fill`, o i campi con lo stesso nome). Se il
   * civico resta vuoto (la mappa non lo conosce) il focus va a lui: è quello che c'è ancora da scrivere.
   */
  protected pickAddress(f: FmcFormField, row: Row | null, suggestion: FmcAddressSuggestion): void {
    const form = row ? row.group : this.form();
    if (!form) return;
    const fields = row ? row.fields : this.fields();
    const search = this.addressSearch(f, row);
    const off = new Set(fields.filter((x) => form.get(x.name)?.disabled).map((x) => x.name));
    const patch = fmcAddressFill(suggestion, fields, search?.fill, off);
    for (const [name, value] of Object.entries(patch)) {
      const control = form.get(name);
      // Prima «modificato», poi il valore: `dirtyChange` lo legge a `valueChanges`
      control?.markAsDirty();
      control?.setValue(value);
    }
    const target = search?.fill?.['street_number'] ?? 'street_number';
    if (!suggestion.street_number && form.get(target) && !off.has(target)) {
      const field = fields.find((x) => x.name === target);
      if (field) {
        afterNextRender(
          () =>
            this.host.nativeElement
              .querySelector<HTMLElement>(`#${this.fieldId(field, row)}`)
              ?.focus(),
          { injector: this.injector },
        );
      }
    }
  }

  // ── Rows (U33) ──────────────────────────────────────────────────────────────────

  protected listOf(f: FmcFormField, row: Row | null): RowsList {
    return (row ?? this.state()!).lists.get(f.name)!;
  }

  protected listId(list: RowsList): string {
    return `${this.fieldId(list.field, list.owner)}-rows`;
  }

  protected rowTitleId(row: Row): string {
    return `${this.listId(row.list)}-title-${row.key}`;
  }

  protected rowTitle(list: RowsList, index: number): string {
    return this.texts.rowTitle
      .replace('{label}', list.field.meta.label)
      .replace('{n}', String(index + 1));
  }

  protected removeRowLabel(list: RowsList, index: number): string {
    return this.texts.removeRowLabel.replace('{row}', this.rowTitle(list, index));
  }

  protected addRowLabel(list: RowsList): string | null {
    return list.config.addLabel
      ? null
      : this.texts.addRowLabel.replace('{label}', list.field.meta.label);
  }

  protected removeRowTip(list: RowsList, index: number): string {
    return this.texts.removeRowTip.replace('{row}', this.rowTitle(list, index));
  }

  protected addRowTip(list: RowsList): string {
    return this.texts.addRowTip.replace('{label}', list.field.meta.label);
  }

  protected staleText(list: RowsList): string {
    return this.texts.rowsStale.replace('{label}', list.field.meta.label);
  }

  protected listError(list: RowsList): string | null {
    return this.rowErrors()?.at(list.path()) ?? null;
  }

  protected rowError(row: Row): string | null {
    return this.rowErrors()?.at(rowPath(row)) ?? null;
  }

  /** Help under the legend or in the «?», as for the fields (S16). */
  protected listHelp(f: FmcFormField): { below: string | null; tip: string | null } {
    const { help, tooltip } = fmcFieldHelp(f, '');
    const short = help && [...help].length <= FMC_FIELD_HELP_MAX_LENGTH ? help : null;
    return { below: short, tip: [tooltip, short ? null : help].filter(Boolean).join('\n') || null };
  }

  protected tipLabel(f: FmcFormField): string {
    return this.formTexts.moreInfo.replace('{label}', f.meta.label);
  }

  protected describeList(list: RowsList): string | null {
    const id = this.listId(list);
    // With a hidden title no help is drawn
    const { below, tip } = list.config.labelHidden
      ? { below: null, tip: null }
      : this.listHelp(list.field);
    const ids = [
      below ? `${id}-help` : '',
      tip ? `${id}-tip` : '',
      list.stale() ? `${id}-stale` : '',
      this.listError(list) ? `${id}-error` : '',
    ];
    return ids.filter(Boolean).join(' ') || null;
  }

  protected canAddRow(list: RowsList): boolean {
    return canAdd(list);
  }

  protected canRemoveRow(list: RowsList, index: number): boolean {
    return canRemove(list, index);
  }

  protected addRow(list: RowsList, values?: Readonly<Record<string, unknown>>): void {
    if (this.savingState() || !canAdd(list)) return;
    addRow(list, this.rowHooks, values);
    const index = list.rows().length - 1;
    this.announce(list, this.texts.rowAdded, index);
    this.focusRow(list, index);
  }

  protected removeRow(list: RowsList, index: number): void {
    if (this.savingState() || !canRemove(list, index)) return;
    this.announce(list, this.texts.rowRemoved, index);
    removeRow(list, index, this.rowHooks);
    this.focusRow(list, Math.min(index, list.rows().length - 1));
  }

  private announce(list: RowsList, template: string, index: number): void {
    const text = template.replace('{row}', this.rowTitle(list, index));
    // The same words twice in a row would not be read again
    list.announcement.update((old) => (old === text ? `${text}\u00a0` : text));
  }

  /** For `fmcFormRows`: only a custom template asks a row to move. */
  private moveRow(list: RowsList, from: number, to: number): void {
    if (this.savingState() || !canMove(list, from, to)) return;
    const held = this.focused();
    this.announce(list, this.texts.rowMoved.replace('{n}', String(to + 1)), from);
    moveRow(list, from, to, this.rowHooks);
    if (!held) return;
    // Moving the elements may drop the focus, or switch off the button that had it
    afterNextRender(
      () => {
        if (held.isConnected && !held.matches(':disabled')) held.focus();
        else this.focusRowNow(list, to);
      },
      { injector: this.injector },
    );
  }

  private nestedRows(list: RowsList, index: number, name: string): FmcFormRowsOutlet | null {
    const inner = list.rows()[index]?.lists.get(name);
    const template = this.rowsBlock();
    if (!inner || !template) return null;
    let outlet = this.outlets.get(inner);
    if (outlet?.template !== template) {
      outlet = { template, context: { $implicit: inner } };
      this.outlets.set(inner, outlet);
    }
    return outlet;
  }

  /** The message of the `check` of a field of a row (`[2].email`), else that of the server. */
  private rowsMessage(list: RowsList, path: string): string | null {
    const [, index, name] = /^\[(\d+)\]\.(\w+)$/.exec(path) ?? [];
    const row = list.rows()[Number(index)];
    const checked = row && this.checkErrors().get(this.checkKey(name, row));
    if (checked) return [checked].flat().join(' ');
    return this.rowErrors()?.at(`${list.path()}${path}`) ?? null;
  }

  /** The row at `index`, or the button that adds one when there is none. */
  private focusRow(list: RowsList, index: number): void {
    afterNextRender(() => this.focusRowNow(list, index), { injector: this.injector });
  }

  private focusRowNow(list: RowsList, index: number): void {
    const box = this.host.nativeElement.querySelector(`#${this.listId(list)}`);
    if (!box) return;
    // Not those of a list inside a row
    const own = (selector: string) =>
      [...box.querySelectorAll<HTMLElement>(selector)].filter(
        (el) => el.parentElement?.closest('.fmc-meta-rows') === box,
      );
    const row = own('[data-fmc-row]')[index];
    if (row) firstControl(row)?.focus();
    else (own('.fmc-meta-row-add')[0] ?? firstControl(box))?.focus();
  }

  protected rowsTemplate(list: RowsList) {
    return this.rowTemplates().find((t) => t.key() === list.key)?.template ?? null;
  }

  /** One object for each list; its getters read the signal of the rows, so the page follows them. */
  protected rowsContext(list: RowsList): FmcFormRowsContext {
    let context = this.contexts.get(list);
    if (!context) {
      const array = () => (list.rows(), list.array);
      context = {
        get $implicit() {
          return array();
        },
        get rows() {
          return array();
        },
        error: (path) => this.rowsMessage(list, path),
        add: (values) => this.addRow(list, values),
        remove: (index) => this.removeRow(list, index),
        move: (from, to) => this.moveRow(list, from, to),
        nested: (index, name) => this.nestedRows(list, index, name),
        get canAdd() {
          return canAdd(list);
        },
        canRemove: (index) => canRemove(list, index),
      };
      this.contexts.set(list, context);
    }
    return context;
  }

  // The implicit send of the browser; buttons, text areas and comboboxes keep their Enter
  protected keepEnter(event: Event): void {
    if ((event.target as Element).tagName === 'INPUT') event.preventDefault();
  }

  // ── Focus ───────────────────────────────────────────────────────────────────────

  private focused(): HTMLElement | null {
    const host = this.host.nativeElement;
    const active = host.ownerDocument.activeElement as HTMLElement | null;
    return active && host.contains(active) ? active : null;
  }

  /**
   * Back to where it was before the save, unless the focus has gone somewhere else. If that is gone
   * or off (a list rebuilt or locked): the message that asks to reload, else the first control.
   */
  private giveFocusBack(): void {
    const held = this.held;
    if (!held) return;
    afterNextRender(
      () => {
        const { activeElement, body } = held.ownerDocument;
        const lost =
          !activeElement ||
          activeElement === body ||
          activeElement === held ||
          !!activeElement.closest('dialog:not([open])');
        if (!lost) return;
        if (held.isConnected && !held.matches(':disabled')) {
          held.focus();
          return;
        }
        const form = this.host.nativeElement.querySelector('form');
        const stale = form?.querySelector<HTMLElement>('.fmc-meta-rows-stale');
        (stale ?? (form && firstControl(form)))?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Il focus va sul primo campo appena il form è disegnato (la finestra non lo sposta da sé). */
  private focusFirstField(): void {
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        const free = ':not([disabled])';
        // The select of the package is a button with the role combobox
        const fields = `input${free}, select${free}, textarea${free}, [role="combobox"]${free}`;
        (
          host.querySelector<HTMLElement>(fields) ??
          host.querySelector<HTMLElement>(`button${free}`)
        )?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Il focus va sul primo campo con errore, nell'ordine della pagina (anche dentro i gruppi). */
  private focusFirstError(): void {
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        // Not in a row that is not sent, nor in the content of the page: they do not stop the save
        const shown = (selector: string) =>
          [...host.querySelectorAll<HTMLElement>(selector)].find(
            (el) => !el.closest('[data-fmc-skipped], .fmc-meta-after'),
          );
        const invalid = shown('[aria-invalid="true"]');
        if (invalid) {
          invalid.focus();
          return;
        }
        // Errore su un giorno intero (orari): nessun campo è «invalido», il focus va al primo
        // controllo vicino al primo errore visibile
        const message = shown('.fmc-field-error');
        // The message of a row or of a list of rows: its first field, not the button above it
        const rows = message?.closest('[data-fmc-row], fieldset');
        if (rows?.matches('[data-fmc-row], .fmc-meta-rows')) {
          firstControl(rows)?.focus();
          return;
        }
        const scope = message?.closest('fieldset') ?? message?.closest('.fmc-meta-cell');
        scope
          ?.querySelector<HTMLElement>(
            'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])',
          )
          ?.focus();
      },
      { injector: this.injector },
    );
  }

  // ── Invio ───────────────────────────────────────────────────────────────────────

  /** Invia il form (con `hideActions` lo chiama il contenitore). Un invio già in corso non si ripete. */
  submit(): void {
    this.send(false);
  }

  protected confirmConflict(): void {
    this.send(true);
  }

  protected cancelConflict(): void {
    this.conflict.set(null);
    this.giveFocusBack();
  }

  private send(confirm: boolean): void {
    const state = this.state();
    if (!state || this.savingState()) return;
    // A new action: what was said of the one before goes
    this.savedIds.set([]);
    this.toastsBefore = this.lastToast();
    this.toastsSince = this.toasts.mark();
    const { group: form, fields } = state;
    const own = this.askedPassword();
    const ownPassword = this.ownPasswordControl.value;
    const missing = own !== null && !ownPassword;
    this.ownPasswordError.set(missing ? own.requiredText : '');
    // Always asked: its messages show together with those of the validators
    const checked = this.runChecks(state);
    if (!checked || invalidScope(state) || missing) {
      this.refused = true;
      this.refusedBeforeSend = true;
      touchScope(state);
      this.conflict.set(null);
      // U10: an error on a field comes with the message at the head, as a refusal of the server
      this.error.set(this.texts.checkFields);
      this.onlyFields.set(false);
      this.toastError();
      this.focusFirstError();
      return;
    }
    // Not on a confirmation: the focus is then on a button of the window, about to close
    if (!confirm) this.held = this.focused();
    this.setSaving(true);
    this.refusedBeforeSend = false;
    this.error.set('');
    this.onlyFields.set(false);
    this.serverErrors.set({});
    this.hoursErrors.set({});
    this.rowErrors.set(null);

    const values = form.getRawValue() as Record<string, unknown>;
    const extra = own ? { [own.name]: ownPassword } : undefined;
    // For each list, the rows sent: the indexes of the errors and of the answer are theirs
    const sent: SentRows = new Map();
    const rowValues = scopeValues(state, sent, !this.editing());
    const { body, unsent } = fmcBuildBody(fields, rowValues, { confirm, extra });
    if (unsent) {
      this.refuseRows(unsent, fields);
      return;
    }
    const path = this.path();
    if (!path) {
      this.finish(body, values, state, sent, false);
      return;
    }
    const context = this.context() ?? undefined;
    const id = this.editId();
    const request: Observable<unknown> =
      id !== null
        ? this.api.update<unknown>(path, id, body, context)
        : this.api.create<unknown>(path, body, context);
    const away = this.awayOf(fields, values);
    // Closing the page would still cancel it: the browser warns, also if the form is left meanwhile
    const ended = this.unsaved.holdUnload();
    // Never cancelled with the form: a write goes to its end, and a destroyed form only tells it
    request.pipe(defaultIfEmpty(NO_ANSWER)).subscribe({
      next: (response) => {
        // Before `saved`: a host may reload the page there
        ended();
        if (this.destroyRef.destroyed) {
          if (response !== NO_ANSWER) this.savedElsewhere(response, away);
        } else if (response === NO_ANSWER) this.release();
        else this.finish(response, values, state, sent, true);
      },
      error: (err: unknown) => {
        ended();
        if (this.destroyRef.destroyed) {
          this.failedElsewhere(err, away);
          return;
        }
        this.setSaving(false);
        this.fail(err, fields, sent);
      },
    });
  }

  // ── A save that ends after the form is gone ─────────────────────────────────────

  private awayOf(fields: readonly FmcFormField[], values: Record<string, unknown>): Away {
    const first = fields
      .filter((f) => f.kind === 'text' && !f.hidden && f.secretSet === null)
      .map((f) => values[f.name])
      .find((value): value is string => typeof value === 'string' && !!value.trim());
    // AU13: the password of who acts is no field of the metadata, and its refusal needs a name too
    const own = this.ownPassword();
    const labels = this.labelsOf(fields);
    return {
      name: this.givenName(values) || first?.trim() || '',
      labels: own ? { ...labels, [own.name]: own.label } : labels,
      savedAway: this.savedAway(),
      since: this.toastsSince,
    };
  }

  private givenName(values: Record<string, unknown>): string {
    const given = this.recordName();
    // The save goes on also when the code of the site fails
    try {
      return (typeof given === 'function' ? given(values) : given)?.trim() ?? '';
    } catch (error) {
      console.error(error);
      return '';
    }
  }

  private savedElsewhere(response: unknown, away: Away): void {
    let detail: string | undefined;
    // The message also when the code of the site fails
    try {
      detail = away.savedAway?.(response) || undefined;
    } catch (error) {
      console.error(error);
    }
    this.toasts.addForRecord(
      away.name,
      { severity: detail ? 'warn' : 'success', summary: this.texts.saved, detail },
      away.since,
    );
  }

  /** No field to show the reasons on: they all go in the message. */
  private failedElsewhere(err: unknown, away: Away): void {
    const { status, error: data } = (err ?? {}) as { status?: number; error?: unknown };
    const body = fmcServerErrorBody(status, data);
    const reasons = new FmcServerErrors(body, { fields: [], labels: away.labels }).general;
    this.toasts.addForRecord(
      away.name,
      { severity: 'error', summary: this.texts.saveError, detail: reasons.join(' ') || undefined },
      away.since,
    );
  }

  // Also of the fields that are not drawn (read only, nested): a general message names them
  private labelsOf(fields: readonly FmcFormField[]): Record<string, string> {
    const actions = this.meta()?.actions;
    const described = (this.editing() ? actions?.PUT : null) ?? actions?.POST ?? {};
    return Object.fromEntries([
      ...Object.entries(described).map(([name, meta]) => [name, meta.label]),
      ...fields.map((f) => [f.name, f.meta.label]),
    ]);
  }

  /** Nothing to say: who ended the request has told why. The form is usable again. */
  private release(): void {
    this.setSaving(false);
    this.conflict.set(null);
    this.giveFocusBack();
  }

  /** A list that `FormData` cannot carry: nothing is saved, rather than a part of it. */
  private refuseRows(names: readonly string[], fields: readonly FmcFormField[]): void {
    this.refused = true;
    const messages = Object.fromEntries(
      fields
        .filter((f) => names.includes(f.name))
        .map((f) => [f.name, this.texts.rowsWithFile.replace('{label}', f.meta.label)]),
    );
    this.rowHooks.warn!(
      `fmc-meta-form: FormData cannot say that ${names.join(', ')} is emptied, nor send more ` +
        'than one value of a multiple choice in a row. Send the file with its own request.',
    );
    this.setSaving(false);
    this.conflict.set(null);
    this.rowErrors.set(new FmcServerErrors(messages, errorShape(fields.filter((f) => !f.hidden))));
    this.error.set(this.texts.saveError);
    this.toastError();
    this.focusFirstError();
  }

  private finish(
    response: unknown,
    values: Record<string, unknown>,
    state: Scope,
    sent: SentRows,
    stored: boolean,
  ): void {
    const form = this.form();
    this.conflict.set(null);
    this.refused = false;
    this.refreshSecrets(response, values, state.fields);
    const answer = response as Record<string, unknown> | null;
    if (stored) markSaved(sent);
    for (const list of state.lists.values()) {
      if (stored) adoptIds(list, answer?.[list.field.name], sent, this.rowHooks);
      forgetRowSecrets(list);
    }
    this.forgetOwnPassword();
    form?.markAsPristine();
    // Saved before the send ends, or `dirty` would be true for a moment
    this.edited = false;
    this.setSaving(false);
    if (stored) this.answered.set(fmcStampFields(response));
    // Before `saved`: a host may destroy the form there
    this.giveFocusBack();
    // Without a `path` nothing has been stored: who receives the body says the outcome
    if (stored && this.savedMessage()) {
      const id = (response as { id?: FmcId } | null)?.id;
      this.savedIds.set([this.editId(), id ?? this.editId()]);
    }
    const before = this.lastToast();
    this.saved.emit(response);
    // Not a second toast when the host has already sent its own in `(saved)`
    if (stored && this.toast() && this.lastToast() <= before) this.toastSaved();
  }

  // ── Outcome (U10) ───────────────────────────────────────────────────────────────

  private lastToast(): number {
    return this.toasts.messages().at(-1)?.id ?? -1;
  }

  private toastSaved(): void {
    const host = this.host.nativeElement;
    const since = this.toastsSince;
    // After the render: a host that closed the form in `(saved)` has taken the message away
    afterNextRender(
      () => {
        const read = this.savedMessage() && host.isConnected && !host.closest('dialog:not([open])');
        this.toasts.add(
          { severity: 'success', summary: this.texts.saved, life: TOAST_LIFE, announce: !read },
          since,
        );
      },
      { injector: this.appInjector },
    );
  }

  /** The general message announces the refusal: the toast with its words is only visual. */
  private toastError(): void {
    if (!this.toast()) return;
    // An interceptor of the project may have told the failure of this request already
    const told = this.toasts
      .messages()
      .some((m) => m.severity === 'error' && m.id > this.toastsBefore);
    if (told) return;
    this.toasts.add(
      { severity: 'error', summary: this.error(), life: TOAST_LIFE, announce: false },
      this.toastsSince,
    );
  }

  protected closeSaved(): void {
    this.savedIds.set([]);
    // The X is gone with the message: to the button of the form, or its first field, not to the body
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        (host.querySelector<HTMLElement>('.fmc-meta-submit') ?? firstControl(host))?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Dopo il salvataggio i segreti si svuotano e lo stato si rilegge dalla risposta (`<campo>_set`), o da ciò che si è mandato. */
  private refreshSecrets(
    response: unknown,
    sent: Record<string, unknown>,
    fields: readonly FmcFormField[],
  ): void {
    const next: Record<string, boolean> = {};
    for (const f of fields) {
      if (f.secretSet === null) {
        // una password senza `_set` non ha uno stato da rileggere, ma non deve restare nel
        // controllo: un secondo invio la rimanderebbe
        if (f.kind === 'password') this.form()?.get(f.name)?.reset('');
        continue;
      }
      const flag = (response as Record<string, unknown> | null)?.[`${f.name}_set`];
      const wasSent = sent[f.name] !== '' && sent[f.name] != null;
      next[f.name] = typeof flag === 'boolean' ? flag : wasSent || f.secretSet;
      this.form()?.get(f.name)?.reset('');
    }
    if (Object.keys(next).length) this.secretOverride.set(next);
  }

  /**
   * `409`: il backend chiede conferma. `400`: errori sul campo e messaggio generale. Altri 4xx: solo
   * il `detail`. Rete (stato 0) e 5xx: sempre il testo generico, mai il corpo (un `ProgressEvent`,
   * una pagina HTML del proxy).
   */
  private fail(err: unknown, fields: readonly FmcFormField[], sent: SentRows): void {
    const { status, error: data } = (err ?? {}) as { status?: number; error?: unknown };
    if (status === 409) {
      const body =
        data && typeof data === 'object' && !Array.isArray(data)
          ? (data as Record<string, unknown>)
          : {};
      const detail =
        typeof body['detail'] === 'string' ? body['detail'] : this.texts.confirmMessage;
      this.conflict.set({ detail, body });
      return;
    }
    this.conflict.set(null);
    this.refused = true;
    // First: the first field with an error takes the focus after it
    this.giveFocusBack();
    const own = this.ownPassword();
    const drawn = new Set(fields.filter((f) => !f.hidden).map((f) => f.name));
    if (own) drawn.add(own.name);
    const labels = this.labelsOf(fields);
    const hours = new Set(fields.filter((f) => f.kind === 'hours').map((f) => f.name));
    const lists = new Set(fields.filter((f) => f.rows && !f.hidden).map((f) => f.name));
    // The lists of rows keep their paths; the rest is split by field
    const body = fmcServerErrorBody(status, data);
    const entries =
      body && typeof body === 'object' && !Array.isArray(body) ? Object.entries(body) : null;
    const split = fmcSplitServerErrors(
      entries ? Object.fromEntries(entries.filter(([key]) => !lists.has(key))) : body,
      drawn,
      labels,
      hours,
    );
    let rows = new FmcServerErrors(
      Object.fromEntries(entries?.filter(([key]) => lists.has(key)) ?? []),
      {
        ...errorShape(fields.filter((f) => !f.hidden)),
        rowLabel: (label, n) =>
          this.texts.rowTitle.replace('{label}', label).replace('{n}', String(n)),
      },
    );
    // Outer lists first: the path of an inner one has the index of the form
    for (const [list, taken] of sent) {
      rows = rows.mapRows(
        list.path(),
        taken.map((t) => t.index),
      );
    }
    this.rowErrors.set(rows);
    this.serverErrors.set(split.byField);
    const refused = own ? split.byField[own.name] : undefined;
    if (refused) {
      // Emptied first: the change of the value clears the message
      this.ownPasswordControl.reset();
      this.ownPasswordRefused.set(true);
      this.ownPasswordError.set(refused);
    }
    this.hoursErrors.set(split.nested as Record<string, FmcHoursServerErrors>);
    const onFields =
      Object.keys(split.byField).length + Object.keys(split.nested).length + rows.size;
    const general = [...split.general, ...rows.general].join(' ');
    this.uncorrected.set(new Set([...Object.keys(split.byField), ...Object.keys(split.nested)]));
    this.onlyFields.set(!general && onFields > 0);
    this.error.set(general || (onFields ? this.texts.checkFields : this.texts.saveError));
    this.toastError();
    if (onFields) this.focusFirstError();
  }
}
