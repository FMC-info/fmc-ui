import {
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  LOCALE_ID,
  booleanAttribute,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  type AfterViewInit,
  type Provider,
  type Type,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  NgControl,
  type ControlValueAccessor,
  type ValidationErrors,
} from '@angular/forms';
import { FMC_FORM_TEXTS } from '@fmc/ui/texts';
import { fmcErrorMessage, fmcFieldError, formatIsoDate, type FmcFieldError } from './field-errors';

let nextId = 0;

/**
 * Lunghezza massima, in caratteri e senza gli spazi ai lati, di un aiuto (`help`) scritto sotto il
 * campo. Uno più lungo va nel fumetto del pallino «?». Si conta il testo già tradotto, nella lingua
 * della pagina: la scelta è del componente, non del progetto.
 */
export const FMC_FIELD_HELP_MAX_LENGTH = 40;

/** Testo senza spazi ai lati; vuoto se manca. */
function clean(text: string | null | undefined): string {
  return (text ?? '').trim();
}

/**
 * Base comune dei campi: input condivisi, id collegati e ControlValueAccessor (form reattivi).
 *
 * `value` è il valore corrente (contatori, opzione scelta); `shown` è ciò che il form ha scritto
 * e serve al primo disegno. Dopo, writeValue scrive nel controllo (#control) direttamente: il
 * binding di Angular non riscriverebbe un valore uguale al precedente (reset dopo l'invio), e
 * legarlo a `value` svuoterebbe il campo mentre si digita (una data a metà o "1." valgono null).
 *
 * Errore mostrato (`fieldError`): quello passato dal progetto con `error` (es. del server) vince
 * sempre; altrimenti, a campo toccato, il messaggio della prima chiave del controllo che il
 * pacchetto conosce (field-errors.ts). Il controllo si legge dopo la creazione della vista:
 * prima formControlName non l'ha ancora collegato.
 */
@Directive()
export abstract class FmcFieldBase<T> implements ControlValueAccessor, AfterViewInit {
  readonly label = input.required<string>();
  readonly required = input(false, { transform: booleanAttribute });
  /** Etichetta nascosta alla vista ma letta dai lettori di schermo (righe di una tabella). */
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly readonly = input(false, { transform: booleanAttribute });
  readonly help = input<string | null | undefined>(null);
  /** Spiegazione più lunga, nel fumetto del pallino «?» accanto all'etichetta. */
  readonly tooltip = input<string | null | undefined>(null);
  /** Messages of the page (e.g. of the server): one or a list, announced to screen readers. */
  readonly error = input<FmcFieldError>(null);
  /** `false` when `error` carries the message of the field around this one: not to be announced. */
  readonly announceError = input(true, { transform: booleanAttribute });
  readonly placeholder = input<string | null | undefined>(null);
  readonly autocomplete = input<string | null | undefined>(null);
  readonly name = input<string | null | undefined>(null);
  readonly fieldId = input<string>(`fmc-field-${nextId++}`);

  /** Testi del progetto (FMC_FORM_TEXTS), usati quando l'input del campo non è passato. */
  protected readonly texts = inject(FMC_FORM_TEXTS);
  protected readonly locale = inject(LOCALE_ID);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly value = signal<T | null>(null);
  protected readonly shown = signal<T | null>(null);
  private readonly control = viewChild<ElementRef<HTMLElement>>('control');
  private readonly controlErrors = signal<ValidationErrors | null>(null);
  protected readonly controlTouched = signal(false);

  /** Il controllo nativo (#control), per i campi che ne leggono la validità. */
  protected controlElement(): HTMLElement | undefined {
    return this.control()?.nativeElement;
  }

  /** Testo dell'obbligatorio di questo tipo di campo. */
  protected requiredText(): string {
    return this.texts.required;
  }

  /** Testo del valore scritto a metà (numero, data, ora). */
  protected incompleteText(): string {
    return '';
  }

  /** A limit as the messages of this field write it. */
  protected formatNumber(value: number): string {
    return new Intl.NumberFormat(this.locale).format(value);
  }

  /**
   * Messaggi per le chiavi di errore che il campo mette da sé sul controllo (es. «il testo non è
   * un'opzione»), per chiave. Vincono sulle chiavi comuni di field-errors.ts.
   */
  protected ownErrors(): Record<string, string> {
    return {};
  }

  /** Messaggio del pacchetto per gli errori del controllo, a campo toccato. */
  protected readonly autoError = computed(() => {
    if (!this.controlTouched()) return null;
    const errors = this.controlErrors();
    const own = this.ownErrors();
    const ownKey = errors ? Object.keys(own).find((key) => key in errors) : undefined;
    if (ownKey) return own[ownKey] ?? null;
    return fmcErrorMessage(errors, this.texts, {
      required: this.requiredText(),
      incomplete: this.incompleteText(),
      formatNumber: (n) => this.formatNumber(n),
      formatDate: (d) => formatIsoDate(d, this.locale),
    });
  });

  /** The messages of the page, without the empty ones. */
  protected readonly givenError = computed(() => fmcFieldError(this.error()));
  /** Errore mostrato sotto il campo: quello del progetto, altrimenti quello del pacchetto. */
  protected readonly fieldError = computed(() => this.givenError() ?? this.autoError());
  /** Only what the page gives is read aloud: the own errors of the field would be at every key. */
  protected readonly errorAnnounced = computed(
    () => this.announceError() && this.givenError() !== null,
  );

  /**
   * Disabilitato solo dal form (control.disable()): niente input `disabled`, che con
   * formControlName grigerebbe il campo lasciando il valore nel form e i validatori attivi.
   */
  protected readonly isDisabled = signal(false);

  /**
   * Aiuto sotto il campo: solo se è lungo al massimo FMC_FIELD_HELP_MAX_LENGTH caratteri. Si
   * ricalcola da solo se il testo cambia (lingua, metadati). I template usano questo, mai `help`.
   */
  protected readonly helpBelow = computed(() => {
    const text = clean(this.help());
    return text && [...text].length <= FMC_FIELD_HELP_MAX_LENGTH ? text : null;
  });

  /**
   * Testo del fumetto del pallino «?»: il `tooltip` e, se è lungo, anche l'aiuto, uno dopo l'altro
   * (a capo) e senza ripetere due testi uguali. Senza testo niente pallino e niente id.
   */
  protected readonly tipText = computed(() => {
    const help = clean(this.help());
    const parts = [clean(this.tooltip())];
    if (help && !this.helpBelow()) parts.push(help);
    const unique = parts.filter((part, index) => part && parts.indexOf(part) === index);
    return unique.length ? unique.join('\n') : null;
  });

  protected readonly helpId = computed(() => `${this.fieldId()}-help`);
  protected readonly errorId = computed(() => `${this.fieldId()}-error`);
  /** Testo dell'etichetta di un fieldset: nome del gruppo, senza il nome del pallino «?». */
  protected readonly labelId = computed(() => `${this.fieldId()}-label`);
  protected readonly tipId = computed(() => `${this.fieldId()}-tip`);
  protected readonly tipLabel = computed(() =>
    this.texts.moreInfo.replace('{label}', this.label()),
  );
  protected readonly describedBy = computed(() => this.describe(this.fieldError()));

  ngAfterViewInit(): void {
    const control = this.injector.get(NgControl, null, { self: true, optional: true })?.control;
    if (!control) return;
    const sync = () => {
      this.controlErrors.set(control.errors);
      this.controlTouched.set(control.touched);
    };
    sync();
    // events copre valore, stato, toccato (anche markAllAsTouched all'invio) e reset
    control.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(sync);
  }

  /**
   * Aiuto sotto il campo, fumetto ed errore, nell'ordine in cui si vedono. Il fumetto sta nel DOM
   * anche chiuso: il lettore di schermo lo legge con il campo, aiuto lungo compreso.
   */
  protected describe(error: FmcFieldError): string | null {
    const ids = [
      this.helpBelow() ? this.helpId() : '',
      this.tipText() ? this.tipId() : '',
      error ? this.errorId() : '',
    ];
    return ids.filter(Boolean).join(' ') || null;
  }

  private onChange: (value: T | null) => void = () => undefined;
  protected onTouched: () => void = () => undefined;
  private validatorChange: () => void = () => undefined;

  /** Per i campi che sono anche Validator (NG_VALIDATORS). */
  registerOnValidatorChange(fn: () => void): void {
    this.validatorChange = fn;
  }

  /**
   * Uscita dal campo: si ricontrolla il valore prima di segnarlo toccato. Il browser non manda
   * `input` mentre si scrive una data a metà: senza, l'errore «incompleto» non arriverebbe.
   */
  protected leave(): void {
    this.revalidate();
    this.onTouched();
  }

  /**
   * Uscita da un campo fatto di più controlli (mese e anno, gruppo di caselle): conta solo quando
   * il focus esce da tutto il gruppo, non passando da un controllo all'altro. Senza, l'errore
   * («incompleto», «almeno un'opzione») comparirebbe mentre si sta ancora compilando.
   */
  protected leaveGroup(event: FocusEvent): void {
    const group = event.currentTarget as HTMLElement | null;
    const next = event.relatedTarget as Node | null;
    if (group && next && group.contains(next)) return;
    this.leave();
  }

  /** Chiede al form di rifare i controlli del campo (è cambiato qualcosa che il valore non dice). */
  protected revalidate(): void {
    this.validatorChange();
  }

  writeValue(value: T | null): void {
    this.value.set(value ?? null);
    this.shown.set(value ?? null);
    const element = this.control()?.nativeElement;
    if (element) this.writeControl(element, value ?? null);
  }

  /** Scrive il valore nel controllo; casella e select lo ridefiniscono. */
  protected writeControl(element: HTMLElement, value: T | null): void {
    (element as HTMLInputElement).value = value == null ? '' : String(value);
  }

  registerOnChange(fn: (value: T | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.isDisabled.set(disabled);
  }

  /** Da chiamare quando l'utente cambia il valore. */
  protected updateValue(value: T | null): void {
    this.value.set(value);
    this.onChange(value);
  }
}

/** Provider NG_VALUE_ACCESSOR per un componente di campo. */
export function provideFieldAccessor(component: () => Type<unknown>): Provider {
  return { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(component), multi: true };
}

/** Il browser ha un testo che non sa leggere (data, ora o numero scritti a metà). */
export function badInput(element: HTMLElement | undefined): boolean {
  return !!(element as HTMLInputElement | undefined)?.validity?.badInput;
}

/** Provider NG_VALIDATORS per un campo che controlla da sé il suo valore (es. data a metà). */
export function provideFieldValidator(component: () => Type<unknown>): Provider {
  return { provide: NG_VALIDATORS, useExisting: forwardRef(component), multi: true };
}
