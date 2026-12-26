import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  numberAttribute,
  signal,
  type OnChanges,
  type SimpleChanges,
} from '@angular/core';
import type { AbstractControl, ValidationErrors, Validator } from '@angular/forms';
import { fmcFormatAmount, fmcParseAmount, type FmcAmountText } from '@fmc/ui/format';
import { FmcFieldBase, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';

/** The number of a value written by the form: DRF sends a decimal as a string («1234.50»). */
function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/** Decimals a number really has: at 15 digits, so the noise of a float sum is not one. */
function decimalsOf(value: number): number {
  const [digits, exponent = '0'] = value.toPrecision(15).split('e');
  const fraction = (digits.split('.')[1] ?? '').replace(/0+$/, '').length;
  return Math.max(0, fraction - Number(exponent));
}

/**
 * An amount (U36), never rounded; empty and unreadable are both null, told apart by `unreadable`.
 * What is written, also when it is no amount, is in `typedText`: `<fmc-amount-field #price />` and
 * `price.typedText()`, or `inject(FmcAmountField)` in a directive on the field.
 */
@Component({
  selector: 'fmc-amount-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideFieldAccessor(() => FmcAmountField),
    provideFieldValidator(() => FmcAmountField),
  ],
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
      [labelId]="labelId()"
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="helpBelow()"
      [error]="fieldError()"
      [announce]="errorAnnounced()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tipText()"
      [tipId]="tipId()"
      [tipLabel]="tipLabel()"
    >
      <label class="input fmc-amount" [class.fmc-amount-suffixed]="unit()">
        <input
          #control
          type="text"
          class="fmc-input fmc-amount-input"
          inputmode="decimal"
          [id]="fieldId()"
          [attr.autocomplete]="autocomplete() ?? 'off'"
          [attr.placeholder]="placeholder()"
          [value]="typed()"
          [disabled]="isDisabled()"
          [readOnly]="readonly()"
          [required]="required()"
          [attr.aria-required]="required() || null"
          [attr.aria-invalid]="fieldError() ? true : null"
          [attr.aria-labelledby]="labelledBy()"
          [attr.aria-describedby]="describedBy()"
          (input)="commit($any($event.target).value)"
          (change)="rewrite()"
          (blur)="rewrite(); leave()"
        />
        @if (unit(); as text) {
          <span class="label fmc-amount-suffix" [id]="unitId()">{{ text }}</span>
        }
      </label>
      @if (name(); as fieldName) {
        <input type="hidden" [name]="fieldName" [value]="value() ?? ''" [disabled]="isDisabled()" />
      }
    </fmc-field-frame>
  `,
})
export class FmcAmountField extends FmcFieldBase<number> implements Validator, OnChanges {
  readonly decimals = input(2, { transform: (value: unknown) => numberAttribute(value, 2) });
  /** Text after the amount, inside the field (`€`, `h`): a short unit. */
  readonly suffix = input<string | null | undefined>(null);
  readonly min = input<number | null | undefined>(null);
  readonly max = input<number | null | undefined>(null);

  protected readonly typed = signal('');
  /** The text of the field as it is shown: current when `ngModelChange` or `valueChanges` fire. */
  readonly typedText = this.typed.asReadonly();
  private readonly read = computed<FmcAmountText>(() =>
    fmcParseAmount(this.typed(), { locale: this.locale, decimals: this.decimals() }),
  );
  protected readonly unit = computed(() => this.suffix()?.trim() || null);
  protected readonly unitId = computed(() => `${this.fieldId()}-suffix`);
  // Label then unit as the name of the input: not every screen reader joins two `label`s (U36)
  protected readonly labelledBy = computed(
    () => this.unit() && `${this.labelId()} ${this.unitId()}`,
  );
  /** The form is being told of the text: what it writes back must not erase it. */
  private telling = false;

  ngOnChanges(changes: SimpleChanges): void {
    const decimals = changes['decimals'];
    if (decimals && !decimals.firstChange) {
      if (this.value() != null) this.showText(this.write(this.value()));
      else this.commit(this.typed(), false);
    }
    if (decimals || changes['min'] || changes['max']) this.revalidate();
  }

  override writeValue(value: number | string | null): void {
    const number = asNumber(value);
    const read = this.read();
    // The null of a text with no value, written back by a form that was just told, leaves it there
    const unread = read.kind !== 'valid' && this.value() === null;
    if (this.telling && unread && (value === null || value === '')) return;
    // A form that writes back what is being typed does not rewrite it under the fingers
    if (number !== null && read.kind === 'valid' && read.value === number) {
      this.value.set(number);
      return;
    }
    this.typed.set(this.write(value));
    super.writeValue(number);
  }

  validate(control: AbstractControl): ValidationErrors | null {
    const text = this.textError();
    if (!text) return this.limitError(control.value);
    // Written but with no value: a number of the form with too many decimals keeps its value
    return asNumber(control.value) === null ? { ...text, unreadable: true } : text;
  }

  protected override writeControl(element: HTMLElement): void {
    (element as HTMLInputElement).value = this.typed();
  }

  protected override incompleteText(): string {
    return this.texts.incompleteNumber;
  }

  protected override ownErrors(): Record<string, string> {
    return {
      tooManyDecimals: this.texts.tooManyDecimals.replace('{max}', String(this.decimals())),
      tooManyDigits: this.texts.tooManyDigits,
    };
  }

  protected override formatNumber(value: number): string {
    return this.write(value);
  }

  /** From empty to unreadable and back the value stays null, yet the form is told: dirty (U29). */
  protected commit(text: string, byUser = true): void {
    const before = this.read().kind;
    this.typed.set(text);
    const now = this.read();
    const value = now.kind === 'valid' ? now.value : null;
    const emptied = (before === 'empty') !== (now.kind === 'empty');
    if (value !== this.value() || (byUser && emptied)) this.tell(() => this.updateValue(value));
    else if (now.kind !== before) this.revalidate();
  }

  // It emits `valueChanges` too: what a form writes back then must not erase the text
  protected override revalidate(): void {
    this.tell(() => super.revalidate());
  }

  // Touched first: with `updateOn: 'blur'` the typed value is in the control before revalidating
  protected override leave(): void {
    this.tell(() => {
      this.onTouched();
      this.revalidate();
    });
  }

  private tell(action: () => void): void {
    const before = this.telling;
    this.telling = true;
    try {
      action();
    } finally {
      this.telling = before;
    }
  }

  /** A good text is written in full; a wrong one stays, to be corrected. */
  protected rewrite(): void {
    const read = this.read();
    if (read.kind === 'valid') this.showText(this.write(read.value));
    else if (read.kind === 'empty') this.showText('');
  }

  private showText(text: string): void {
    this.typed.set(text);
    const element = this.controlElement();
    if (element) this.writeControl(element);
  }

  // Never fewer decimals than the value has: what is shown is what is there
  private write(value: number | string | null): string {
    if (value === null || value === '') return '';
    const number = asNumber(value);
    if (number === null) return String(value);
    const decimals = Math.max(this.decimals(), decimalsOf(number));
    return fmcFormatAmount(value, { locale: this.locale, decimals }) || String(value);
  }

  private textError(): ValidationErrors | null {
    switch (this.read().kind) {
      case 'invalid':
        return { incomplete: true };
      case 'too-many-decimals':
        return { tooManyDecimals: { max: this.decimals() } };
      case 'too-large':
        return { tooManyDigits: true };
      default:
        return null;
    }
  }

  private limitError(value: unknown): ValidationErrors | null {
    const number = asNumber(value);
    if (number === null) return null;
    const min = this.min();
    const max = this.max();
    if (min != null && number < min) return { min: { min, actual: number } };
    if (max != null && number > max) return { max: { max, actual: number } };
    return null;
  }
}
