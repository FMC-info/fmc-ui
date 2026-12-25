import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { ValidationErrors, Validator } from '@angular/forms';
import { FmcFieldBase, badInput, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';

/**
 * Numero. Il valore è un number (null se vuoto o non valido), non la stringa del controllo;
 * step "any" di default, così i decimali non risultano mai fuori passo.
 */
@Component({
  selector: 'fmc-number-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideFieldAccessor(() => FmcNumberField),
    provideFieldValidator(() => FmcNumberField),
  ],
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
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
        [attr.aria-invalid]="fieldError() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.placeholder]="placeholder()"
        [attr.min]="min()"
        [attr.max]="max()"
        [attr.step]="step()"
        (input)="readNumber($any($event.target))"
        (blur)="leave()"
      />
    </fmc-field-frame>
  `,
})
export class FmcNumberField extends FmcFieldBase<number> implements Validator {
  readonly min = input<number | null | undefined>(null);
  readonly max = input<number | null | undefined>(null);
  readonly step = input<number | 'any'>('any');

  /** "1." o "1e" a metà: il form riceve null, ma il campo non è vuoto né valido. */
  validate(): ValidationErrors | null {
    return badInput(this.controlElement()) ? { incomplete: true } : null;
  }

  protected override incompleteText(): string {
    return this.texts.incompleteNumber;
  }

  protected readNumber(target: HTMLInputElement): void {
    const n = target.valueAsNumber;
    this.updateValue(Number.isNaN(n) ? null : n);
  }
}
