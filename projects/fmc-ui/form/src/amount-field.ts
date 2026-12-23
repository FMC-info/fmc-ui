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
 * An amount (U36): a text field with the decimal keypad, right-aligned. The value is a number, or
 * null while the text is not one (`fmcParseAmount`), with an error of its own; the decimal string
 * of DRF can be written in too. The text is left alone while typing and written in full on leaving
 * («1.234,50»). Decimals beyond `decimals` are an error, never rounded away.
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
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="helpBelow()"
      [error]="fieldError()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tipText()"
      [tipId]="tipId()"
      [tipLabel]="tipLabel()"
    >
      <div
        class="fmc-amount"
        [class.fmc-amount-suffixed]="unit()"
        [style.--fmc-suffix-length]="unit()?.length"
      >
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
          [attr.aria-describedby]="descriptions()"
          (input)="commit($any($event.target).value)"
          (change)="rewrite()"
          (blur)="rewrite(); leave()"
        />
        @if (unit(); as text) {
          <span class="fmc-amount-suffix" [id]="unitId()">{{ text }}</span>
        }
        @if (name(); as fieldName) {
          <input
            type="hidden"
            [name]="fieldName"
            [value]="value() ?? ''"
            [disabled]="isDisabled()"
          />
        }
      </div>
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
  private readonly read = computed<FmcAmountText>(() =>
    fmcParseAmount(this.typed(), { locale: this.locale, decimals: this.decimals() }),
  );
  protected readonly unit = computed(() => this.suffix()?.trim() || null);
  protected readonly unitId = computed(() => `${this.fieldId()}-suffix`);
  protected readonly descriptions = computed(
    () => [this.unit() && this.unitId(), this.describedBy()].filter(Boolean).join(' ') || null,
  );

  ngOnChanges(changes: SimpleChanges): void {
    const decimals = changes['decimals'];
    if (decimals && !decimals.firstChange) {
      if (this.value() != null) this.showText(this.write(this.value()));
      else this.commit(this.typed());
    }
    if (decimals || changes['min'] || changes['max']) this.revalidate();
  }

  override writeValue(value: number | string | null): void {
    const number = asNumber(value);
    const read = this.read();
    // A form that writes back what is being typed does not rewrite it under the fingers
    if (number !== null && read.kind === 'valid' && read.value === number) {
      this.value.set(number);
      return;
    }
    this.typed.set(this.write(value));
    super.writeValue(number);
  }

  validate(control: AbstractControl): ValidationErrors | null {
    return this.textError() ?? this.limitError(control.value);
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

  /** The text is now this: the form hears of a new value, or of a new reason to have none. */
  protected commit(text: string): void {
    const before = this.read().kind;
    this.typed.set(text);
    const now = this.read();
    const value = now.kind === 'valid' ? now.value : null;
    if (value !== this.value()) this.updateValue(value);
    else if (now.kind !== before) this.revalidate();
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
