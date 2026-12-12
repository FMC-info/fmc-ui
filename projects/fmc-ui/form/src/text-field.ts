import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

export type FmcTextType = 'text' | 'email' | 'tel' | 'url' | 'search';

/** Testo breve, email, telefono: un solo componente, il tipo cambia tastiera e controllo. */
@Component({
  selector: 'fmc-text-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcTextField)],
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
      <input
        #control
        class="fmc-input"
        [id]="fieldId()"
        [type]="type()"
        [attr.name]="name()"
        [value]="shown() ?? ''"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="fieldError() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.placeholder]="placeholder()"
        [attr.autocomplete]="autocomplete()"
        [attr.maxlength]="maxlength()"
        [attr.inputmode]="inputmode()"
        (input)="updateValue($any($event.target).value)"
        (blur)="onTouched()"
      />
    </fmc-field-frame>
  `,
})
export class FmcTextField extends FmcFieldBase<string> {
  readonly type = input<FmcTextType>('text');
  readonly maxlength = input<number | null | undefined>(null);
  readonly inputmode = input<string | null | undefined>(null);
}
