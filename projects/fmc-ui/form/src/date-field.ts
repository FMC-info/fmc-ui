import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

/**
 * Data ("YYYY-MM-DD") o data e ora ("YYYY-MM-DDTHH:mm", senza fuso: lo aggiunge chi invia).
 * Controllo nativo del browser, che segue la lingua del sistema.
 */
@Component({
  selector: 'fmc-date-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcDateField)],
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
        [type]="withTime() ? 'datetime-local' : 'date'"
        [id]="fieldId()"
        [attr.name]="name()"
        [value]="shown() ?? ''"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.min]="min()"
        [attr.max]="max()"
        (input)="updateValue($any($event.target).value || null)"
        (blur)="onTouched()"
      />
    </fmc-field-frame>
  `,
})
export class FmcDateField extends FmcFieldBase<string> {
  readonly withTime = input(false, { transform: booleanAttribute });
  readonly min = input<string | null | undefined>(null);
  readonly max = input<string | null | undefined>(null);
}
