import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { ValidationErrors, Validator } from '@angular/forms';
import { FmcFieldBase, badInput, provideFieldAccessor, provideFieldValidator } from './field-base';
import { FmcFieldFrame } from './field-frame';

/** Ora ("HH:mm"), controllo nativo del browser. Vuoto emette null, come la data. */
@Component({
  selector: 'fmc-time-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcTimeField), provideFieldValidator(() => FmcTimeField)],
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
        type="time"
        [id]="fieldId()"
        [attr.name]="name()"
        [value]="shown() ?? ''"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="fieldError() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.step]="step()"
        (input)="updateValue($any($event.target).value || null)"
        (blur)="leave()"
      />
    </fmc-field-frame>
  `,
})
export class FmcTimeField extends FmcFieldBase<string> implements Validator {
  /** Ora scritta a metà: il form riceve null, ma il campo non è vuoto. */
  validate(): ValidationErrors | null {
    return badInput(this.controlElement()) ? { incomplete: true } : null;
  }

  protected override incompleteText(): string {
    return this.texts.incompleteTime;
  }

  /** Passo in secondi (60 = minuti). */
  readonly step = input<number | null | undefined>(null);
}
