import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

/** Testo lungo. Con maxlength mostra il conteggio dei caratteri sotto il campo. */
@Component({
  selector: 'fmc-textarea-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcTextareaField)],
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
      <textarea
        #control
        class="fmc-input"
        [id]="fieldId()"
        [attr.name]="name()"
        [rows]="rows()"
        [value]="shown() ?? ''"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="fieldError() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.placeholder]="placeholder()"
        [attr.maxlength]="maxlength()"
        (input)="updateValue($any($event.target).value)"
        (blur)="onTouched()"
      ></textarea>
      @if (maxlength(); as max) {
        <span class="fmc-field-counter" aria-hidden="true"
          >{{ (value() ?? '').length }}/{{ max }}</span
        >
      }
    </fmc-field-frame>
  `,
})
export class FmcTextareaField extends FmcFieldBase<string> {
  readonly rows = input(4);
  readonly maxlength = input<number | null | undefined>(null);
}
