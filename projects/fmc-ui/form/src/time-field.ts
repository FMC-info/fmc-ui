import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

/** Ora ("HH:mm"), controllo nativo del browser. Vuoto emette null, come la data. */
@Component({
  selector: 'fmc-time-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcTimeField)],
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
        type="time"
        [id]="fieldId()"
        [attr.name]="name()"
        [value]="shown() ?? ''"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.step]="step()"
        (input)="updateValue($any($event.target).value || null)"
        (blur)="onTouched()"
      />
    </fmc-field-frame>
  `,
})
export class FmcTimeField extends FmcFieldBase<string> {
  /** Passo in secondi (60 = minuti). */
  readonly step = input<number | null | undefined>(null);
}
