import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

/**
 * Numero. Il valore è un number (null se vuoto o non valido), non la stringa del controllo;
 * step "any" di default, così i decimali non risultano mai fuori passo.
 */
@Component({
  selector: 'fmc-number-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcNumberField)],
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="help()"
      [error]="error()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tooltip()"
      [tipId]="tipId()"
      [tipLabel]="tipLabel()"
    >
      <input
        #control
        class="fmc-input"
        type="number"
        [id]="fieldId()"
        [attr.name]="name()"
        [value]="shown() ?? ''"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.placeholder]="placeholder()"
        [attr.min]="min()"
        [attr.max]="max()"
        [attr.step]="step()"
        (input)="readNumber($any($event.target))"
        (blur)="onTouched()"
      />
    </fmc-field-frame>
  `,
})
export class FmcNumberField extends FmcFieldBase<number> {
  readonly min = input<number | null | undefined>(null);
  readonly max = input<number | null | undefined>(null);
  readonly step = input<number | 'any'>('any');

  protected readNumber(target: HTMLInputElement): void {
    const n = target.valueAsNumber;
    this.updateValue(Number.isNaN(n) ? null : n);
  }
}
