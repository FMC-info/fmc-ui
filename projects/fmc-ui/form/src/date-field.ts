import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import type { AbstractControl, ValidationErrors, Validator } from '@angular/forms';
import { FmcFieldBase, badInput, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';

/**
 * Data ("YYYY-MM-DD") o data e ora ("YYYY-MM-DDTHH:mm", senza fuso: lo aggiunge chi invia).
 * Controllo nativo del browser, che segue la lingua del sistema.
 */
@Component({
  selector: 'fmc-date-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcDateField), provideFieldValidator(() => FmcDateField)],
  template: `
    <fmc-field-frame
      [fieldId]="fieldId()"
      [label]="label()"
      [labelHidden]="labelHidden()"
      [required]="required()"
      [help]="help()"
      [error]="fieldError()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tooltip()"
      [tipId]="tipId()"
      [tipLabel]="tipLabel()"
    >
      <input
        #control
        class="fmc-input"
        [type]="withTime() ? 'datetime-local' : 'date'"
        [id]="fieldId()"
        [attr.name]="name()"
        [value]="shown() ?? ''"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="fieldError() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.min]="min()"
        [attr.max]="max()"
        (input)="updateValue($any($event.target).value || null)"
        (blur)="leave()"
      />
    </fmc-field-frame>
  `,
})
export class FmcDateField extends FmcFieldBase<string> implements Validator {
  readonly withTime = input(false, { transform: booleanAttribute });
  readonly min = input<string | null | undefined>(null);
  readonly max = input<string | null | undefined>(null);

  /**
   * Data scritta a metà (il form riceve null) e data fuori da min e max: il calendario del
   * browser le blocca, la tastiera no. Le date ISO si confrontano come testo.
   */
  validate(control: AbstractControl): ValidationErrors | null {
    if (badInput(this.controlElement())) return { incomplete: true };
    const value = control.value as string | null;
    const min = this.min();
    const max = this.max();
    if (value && min && value < min) return { minDate: { min } };
    if (value && max && value > max) return { maxDate: { max } };
    return null;
  }

  protected override incompleteText(): string {
    return this.texts.incompleteDate;
  }
}
