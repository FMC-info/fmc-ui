import {
  Directive,
  ElementRef,
  booleanAttribute,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  type Provider,
  type Type,
  viewChild,
} from '@angular/core';
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms';
import { FMC_FORM_TEXTS } from './form-texts';

let nextId = 0;

/**
 * Base comune dei campi: input condivisi, id collegati e ControlValueAccessor (form reattivi).
 *
 * `value` è il valore corrente (contatori, opzione scelta); `shown` è ciò che il form ha scritto
 * e serve al primo disegno. Dopo, writeValue scrive nel controllo (#control) direttamente: il
 * binding di Angular non riscriverebbe un valore uguale al precedente (reset dopo l'invio), e
 * legarlo a `value` svuoterebbe il campo mentre si digita (una data a metà o "1." valgono null).
 */
@Directive()
export abstract class FmcFieldBase<T> implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly required = input(false, { transform: booleanAttribute });
  /** Etichetta nascosta alla vista ma letta dai lettori di schermo (righe di una tabella). */
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly readonly = input(false, { transform: booleanAttribute });
  readonly help = input<string | null | undefined>(null);
  /** Spiegazione più lunga, nel fumetto del pallino «?» accanto all'etichetta. */
  readonly tooltip = input<string | null | undefined>(null);
  readonly error = input<string | null | undefined>(null);
  readonly placeholder = input<string | null | undefined>(null);
  readonly autocomplete = input<string | null | undefined>(null);
  readonly name = input<string | null | undefined>(null);
  readonly fieldId = input<string>(`fmc-field-${nextId++}`);

  /** Testi del progetto (FMC_FORM_TEXTS), usati quando l'input del campo non è passato. */
  protected readonly texts = inject(FMC_FORM_TEXTS);
  protected readonly value = signal<T | null>(null);
  protected readonly shown = signal<T | null>(null);
  private readonly control = viewChild<ElementRef<HTMLElement>>('control');

  /**
   * Disabilitato solo dal form (control.disable()): niente input `disabled`, che con
   * formControlName grigerebbe il campo lasciando il valore nel form e i validatori attivi.
   */
  protected readonly isDisabled = signal(false);

  protected readonly helpId = computed(() => `${this.fieldId()}-help`);
  protected readonly errorId = computed(() => `${this.fieldId()}-error`);
  protected readonly tipId = computed(() => `${this.fieldId()}-tip`);
  protected readonly tipLabel = computed(() =>
    this.texts.moreInfo.replace('{label}', this.label()),
  );
  protected readonly describedBy = computed(() => this.describe(this.error()));

  /** Aiuto, tooltip ed errore, nell'ordine in cui si vedono. */
  protected describe(error: string | null | undefined): string | null {
    const ids = [
      this.help() ? this.helpId() : '',
      this.tooltip() ? this.tipId() : '',
      error ? this.errorId() : '',
    ];
    return ids.filter(Boolean).join(' ') || null;
  }

  private onChange: (value: T | null) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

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
