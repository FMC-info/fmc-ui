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
  inject,
  Injector,
  input,
  LOCALE_ID,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, type AbstractControl } from '@angular/forms';
import { FmcConfirmDialog } from '@fmc/ui/dialog';
import {
  FmcAddressField,
  FmcAmountField,
  FmcAutocompleteField,
  FmcCheckboxField,
  FmcCheckboxGroupField,
  FmcDateField,
  FmcFieldGroup,
  FmcFileField,
  FmcNumberField,
  FmcPasswordField,
  FmcSelectField,
  FmcTextareaField,
  FmcTextField,
  FmcTimeField,
  formatFileSize,
  type FmcAddressSuggestion,
  type FmcDateMode,
  type FmcOption,
  type FmcTextType,
} from '@fmc/ui/form';
import { FmcCrudApi, type FmcId } from '@fmc/ui/http';
import type { FmcHoursServerErrors } from '@fmc/ui/opening-hours';
import { FMC_META_FORM_TEXTS } from '@fmc/ui/texts';
import {
  catchError,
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
  fmcEmptyValue,
  fmcEnabledFields,
  fmcFieldHelp,
  fmcInputType,
  fmcSameValue,
  fmcSections,
  fmcServerErrorBody,
  fmcSplitServerErrors,
  fmcValidators,
  type FmcSection,
} from './meta-logic';
import { FmcMetaHoursField } from './meta-hours-field';
import { FmcConflicts, FmcFormSection } from './meta-templates';
import type {
  FmcAddressSearch,
  FmcFieldChoice,
  FmcFieldDependency,
  FmcFormCell,
  FmcFormField,
  FmcFormMetadata,
  FmcFormOwnPassword,
} from './meta-types';

let nextId = 0;

/** Righe per pagina quando si caricano le scelte di una cascata: si scorrono tutte le pagine. */
const DEPENDENCY_PAGE_SIZE = 100;
/** Attesa, in millisecondi, dall'ultimo cambio del campo che pilota una cascata. */
export const FMC_META_DEPENDENCY_DEBOUNCE_MS = 150;

/** `empty` = risposta valida senza scelte; `error` = la richiesta è fallita (non si sa cosa c'è). */
type DependencyState = 'waiting' | 'loading' | 'ready' | 'empty' | 'error';

/** Il form pronto: i campi dei metadati e il `FormGroup` costruito su di loro, sempre insieme. */
interface FormState {
  fields: FmcFormField[];
  form: FormGroup;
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
 * - **Eccezioni** per nome di campo in `cells` (K02): larghezza su 12 colonne, `enableWhen`,
 *   `autocomplete`, `addressSearch`, `placeholder`, `options`, `hidden`. `dependencies` per le select
 *   a cascata. `lockedFields`: visibili, mai inviati.
 * - **Errori** (U04): il `400` mette il testo sul campo che l'ha causato e porta il focus sul primo;
 *   `detail`, `non_field_errors` e i campi non disegnati vanno nel messaggio generale (`role="alert"`).
 *   Rete (stato 0) e 5xx dicono sempre «non si è potuto salvare»: il loro corpo non si mostra.
 * - **`409` `confirm_required`**: `fmc-confirm-dialog` (focus su «Cancel») con il `detail` e il
 *   modello `fmcConflicts` (`conflicts` del corpo, facoltativo); alla conferma rimanda lo stesso
 *   corpo con `confirm: true`. La convenzione di `confirm` la deve seguire il backend del progetto.
 * - **Invio**: un solo invio alla volta, JSON o `FormData` se c'è un file (D13). Con `hideActions`
 *   i pulsanti non ci sono e il contenitore chiama `submit()`.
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
    FmcFileField,
    FmcMetaHoursField,
    FmcNumberField,
    FmcPasswordField,
    FmcSelectField,
    FmcTextareaField,
    FmcTextField,
    FmcTimeField,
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
  /** Contesto delle richieste, per chi mostra da sé gli errori (lo legge l'interceptor del progetto). */
  readonly context = input<HttpContext | null>(null);

  /** Salvato: la risposta del server (o il corpo, senza `path`). */
  readonly saved = output<unknown>();
  readonly cancelled = output<void>();
  /** Ci sono (o non ci sono più) modifiche dell'utente non salvate. */
  readonly dirtyChange = output<boolean>();

  private readonly api = inject(FmcCrudApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly locale = inject(LOCALE_ID);
  protected readonly texts = inject(FMC_META_FORM_TEXTS);
  private readonly uid = nextId++;

  private readonly sectionTemplates = contentChildren(FmcFormSection);
  protected readonly conflictsTemplate = contentChild(FmcConflicts);

  private readonly meta = signal<FmcFormMetadata | null>(null);
  private readonly state = signal<FormState | null>(null);
  protected readonly loadFailed = signal(false);
  private readonly savingState = signal(false);
  private readonly dirtyState = signal(false);
  protected readonly error = signal('');
  protected readonly conflict = signal<Conflict | null>(null);
  /** Errore del `400` sul campo che l'ha causato; sparisce quando quel campo cambia (U04). */
  private readonly serverErrors = signal<Record<string, string>>({});
  /** Errori annidati del campo orari (giorno → testi): un oggetto nuovo a ogni `400`. */
  private readonly hoursErrors = signal<Record<string, FmcHoursServerErrors>>({});
  private readonly choicesByField = signal<Record<string, FmcFieldChoice[]>>({});
  private readonly dependencyState = signal<Record<string, DependencyState>>({});
  /** Segreti dopo un salvataggio: `true` se ora c'è un valore salvato. */
  private readonly secretOverride = signal<Record<string, boolean>>({});
  private wiring = new Subscription();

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
  /** Modifiche dell'utente non salvate. */
  readonly dirty = this.dirtyState.asReadonly();

  private readonly editId = computed<FmcId | null>(() => {
    const id = this.recordId() ?? this.record()?.['id'];
    return typeof id === 'number' || typeof id === 'string' ? id : null;
  });
  protected readonly editing = computed(() => this.editId() !== null);
  private readonly cascadeFields = computed(() => new Set(this.dependencies().map((d) => d.field)));

  /** Il form costruito dai metadati; `null` finché i metadati non sono arrivati. */
  protected readonly form = computed(() => this.state()?.form ?? null);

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
  protected readonly options = computed<Record<string, FmcOption<string>[]>>(() => {
    const out: Record<string, FmcOption<string>[]> = {};
    for (const f of this.fields()) {
      if (f.kind !== 'select' && f.kind !== 'autocomplete' && f.kind !== 'multiselect') continue;
      out[f.name] = f.choices.map((c) => ({
        value: String(c.value),
        label: String(c.display_name),
      }));
    }
    return out;
  });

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
      });
    });
    effect(() => {
      const fields = base();
      untracked(() => this.rebuild(fields));
    });
    this.ownPasswordControl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.ownPasswordError.set(''));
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
    const controls: Record<string, FormControl<unknown>> = {};
    for (const f of fields) {
      controls[f.name] = new FormControl<unknown>(
        { value: f.initial, disabled: f.locked },
        { validators: fmcValidators(f) },
      );
    }
    const form = new FormGroup(controls);
    this.state.set({ fields, form });
    this.wireRules(form, fields);
    this.wireErrors(form, fields);
    this.wireDependencies(form);
    this.wireOwnPassword(form);
    if (this.focusFirst()) this.focusFirstField();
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
    if (this.dirtyState() === value) return;
    this.dirtyState.set(value);
    this.dirtyChange.emit(value);
  }

  private clearServerError(name: string, nested: boolean): void {
    if (name in this.serverErrors()) {
      const { [name]: _removed, ...rest } = this.serverErrors();
      this.serverErrors.set(rest);
    }
    if (nested && name in this.hoursErrors()) {
      const { [name]: _removed, ...rest } = this.hoursErrors();
      this.hoursErrors.set(rest);
    }
  }

  // ── enableWhen ──────────────────────────────────────────────────────────────────

  /**
   * Un campo con `enableWhen` si attiva con l'altro e, spento, si disabilita e si svuota: niente
   * «spuntato ma nascosto». Il valore svuotato parte nel corpo (un booleano torna `false`).
   */
  private wireRules(form: FormGroup, fields: readonly FmcFormField[]): void {
    const cells = this.cells();
    const byName = new Map(fields.map((f) => [f.name, f]));
    const gates = new Set<string>();
    for (const [name, cell] of Object.entries(cells)) {
      if (!cell.enableWhen || !byName.has(name)) continue;
      gates.add(typeof cell.enableWhen === 'string' ? cell.enableWhen : cell.enableWhen.field);
    }
    if (!gates.size) return;
    const apply = (emit: boolean) => {
      for (const [name, on] of Object.entries(fmcEnabledFields(cells, form.getRawValue()))) {
        const field = byName.get(name);
        const control = form.get(name);
        if (!field || !control || field.locked) continue;
        if (on && control.disabled) control.enable({ emitEvent: emit });
        else if (!on && control.enabled) {
          control.setValue(fmcEmptyValue(field.kind), { emitEvent: emit });
          control.disable({ emitEvent: emit });
        }
      }
    };
    apply(false);
    for (const gate of gates) {
      const control = form.get(gate);
      if (control) this.wiring.add(control.valueChanges.subscribe(() => apply(true)));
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
  protected emptyLabel(f: FmcFormField): string | null {
    const dep = this.dependencies().find((d) => d.field === f.name);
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

  protected fieldId(f: FmcFormField): string {
    return `fmc-meta-${this.uid}-${f.name}`;
  }

  /** L'errore del server sul campo; se no, quello delle scelte di una cascata che non si sono caricate. */
  protected fieldError(f: FmcFormField): string | null {
    if (f.name in this.serverErrors()) return this.serverErrors()[f.name];
    return this.dependencyState()[f.name] === 'error' ? this.texts.optionsLoadError : null;
  }

  protected help(f: FmcFormField): string | null {
    return fmcFieldHelp(f, this.texts.secretSaved).help;
  }

  protected tooltip(f: FmcFormField): string | null {
    return fmcFieldHelp(f, this.texts.secretSaved).tooltip;
  }

  protected placeholder(f: FmcFormField): string | null {
    return this.cells()[f.name]?.placeholder ?? f.meta.placeholder ?? null;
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

  protected addressSearch(f: FmcFormField): FmcAddressSearch | null {
    return this.cells()[f.name]?.addressSearch ?? null;
  }

  protected hoursControl(f: FmcFormField): FormControl {
    return this.form()!.get(f.name) as FormControl;
  }

  protected hoursError(f: FmcFormField): FmcHoursServerErrors | null {
    return this.hoursErrors()[f.name] ?? null;
  }

  protected sectionTemplate(key: string) {
    return this.sectionTemplates().find((t) => t.key() === key)?.template ?? null;
  }

  /**
   * Il suggerimento scelto riempie gli altri campi (`fill`, o i campi con lo stesso nome). Se il
   * civico resta vuoto (la mappa non lo conosce) il focus va a lui: è quello che c'è ancora da scrivere.
   */
  protected pickAddress(f: FmcFormField, suggestion: FmcAddressSuggestion): void {
    const form = this.form();
    if (!form) return;
    const search = this.addressSearch(f);
    const off = new Set(
      this.fields()
        .filter((x) => form.get(x.name)?.disabled)
        .map((x) => x.name),
    );
    const patch = fmcAddressFill(suggestion, this.fields(), search?.fill, off);
    for (const [name, value] of Object.entries(patch)) {
      const control = form.get(name);
      // Prima «modificato», poi il valore: `dirtyChange` lo legge a `valueChanges`
      control?.markAsDirty();
      control?.setValue(value);
    }
    const target = search?.fill?.['street_number'] ?? 'street_number';
    if (!suggestion.street_number && form.get(target) && !off.has(target)) {
      const field = this.fields().find((x) => x.name === target);
      if (field) {
        afterNextRender(
          () =>
            this.host.nativeElement.querySelector<HTMLElement>(`#${this.fieldId(field)}`)?.focus(),
          { injector: this.injector },
        );
      }
    }
  }

  // ── Focus ───────────────────────────────────────────────────────────────────────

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
        const invalid = host.querySelector<HTMLElement>('[aria-invalid="true"]');
        if (invalid) {
          invalid.focus();
          return;
        }
        // Errore su un giorno intero (orari): nessun campo è «invalido», il focus va al primo
        // controllo vicino al primo errore visibile
        const message = host.querySelector('.fmc-field-error');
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
  }

  private send(confirm: boolean): void {
    const state = this.state();
    if (!state || this.savingState()) return;
    const { form, fields } = state;
    const own = this.askedPassword();
    const ownPassword = this.ownPasswordControl.value;
    const missing = own !== null && !ownPassword;
    this.ownPasswordError.set(missing ? own.requiredText : '');
    if (form.invalid || missing) {
      form.markAllAsTouched();
      this.conflict.set(null);
      this.focusFirstError();
      return;
    }
    this.savingState.set(true);
    this.error.set('');
    this.serverErrors.set({});
    this.hoursErrors.set({});

    const values = form.getRawValue() as Record<string, unknown>;
    const extra = own ? { [own.name]: ownPassword } : undefined;
    const { body } = fmcBuildBody(fields, values, { confirm, extra });
    const path = this.path();
    if (!path) {
      this.finish(body, values, fields);
      return;
    }
    const context = this.context() ?? undefined;
    const id = this.editId();
    const request: Observable<unknown> =
      id !== null
        ? this.api.update<unknown>(path, id, body, context)
        : this.api.create<unknown>(path, body, context);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => this.finish(response, values, fields),
      error: (err: unknown) => {
        this.savingState.set(false);
        this.fail(err, fields);
      },
    });
  }

  private finish(
    response: unknown,
    sent: Record<string, unknown>,
    fields: readonly FmcFormField[],
  ): void {
    const form = this.form();
    this.savingState.set(false);
    this.conflict.set(null);
    this.refreshSecrets(response, sent, fields);
    this.forgetOwnPassword();
    form?.markAsPristine();
    this.setDirty(false);
    this.saved.emit(response);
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
  private fail(err: unknown, fields: readonly FmcFormField[]): void {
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
    const own = this.ownPassword();
    const drawn = new Set(fields.filter((f) => !f.hidden).map((f) => f.name));
    if (own) drawn.add(own.name);
    const labels = Object.fromEntries(fields.map((f) => [f.name, f.meta.label]));
    const hours = new Set(fields.filter((f) => f.kind === 'hours').map((f) => f.name));
    const split = fmcSplitServerErrors(fmcServerErrorBody(status, data), drawn, labels, hours);
    this.serverErrors.set(split.byField);
    const refused = own ? split.byField[own.name] : undefined;
    if (refused) {
      // Emptied first: the change of the value clears the message
      this.ownPasswordControl.reset();
      this.ownPasswordRefused.set(true);
      this.ownPasswordError.set(refused);
    }
    this.hoursErrors.set(split.nested as Record<string, FmcHoursServerErrors>);
    const onFields = Object.keys(split.byField).length + Object.keys(split.nested).length;
    this.error.set(
      split.general.join(' ') || (onFields ? this.texts.checkFields : this.texts.saveError),
    );
    if (onFields) this.focusFirstError();
  }
}
