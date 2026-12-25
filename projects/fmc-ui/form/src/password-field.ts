import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { FmcTip } from '@fmc/ui/tooltip';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

/**
 * Password con il pulsante per mostrarla (aria-pressed). I testi del pulsante vengono da
 * FMC_FORM_TEXTS, o dagli input se passati. `autocomplete` va scelto da chi compone il form: `new-password` quando si
 * imposta, `current-password` quando si chiede quella attuale (il gestore delle password lo usa).
 */
@Component({
  selector: 'fmc-password-field',
  imports: [FmcFieldFrame, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcPasswordField)],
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
      <div class="fmc-input-group">
        <input
          #control
          class="fmc-input"
          [id]="fieldId()"
          [type]="visible() ? 'text' : 'password'"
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
          (input)="updateValue($any($event.target).value)"
          (blur)="onTouched()"
        />
        <button
          type="button"
          class="fmc-input-addon"
          [attr.aria-controls]="fieldId()"
          [attr.aria-pressed]="visible()"
          [attr.aria-label]="toggleLabel()"
          [fmcTip]="toggleTip()"
          [disabled]="isDisabled()"
          (click)="visible.set(!visible())"
        >
          <i
            class="bi"
            [class.bi-eye]="!visible()"
            [class.bi-eye-slash]="visible()"
            aria-hidden="true"
          ></i>
        </button>
      </div>
    </fmc-field-frame>
  `,
})
export class FmcPasswordField extends FmcFieldBase<string> {
  readonly showLabel = input<string | null | undefined>(null);
  readonly hideLabel = input<string | null | undefined>(null);
  /** Suggestions of the button (U41), instead of those of the texts. */
  readonly showTip = input<string | null | undefined>(null);
  readonly hideTip = input<string | null | undefined>(null);
  protected readonly visible = signal(false);
  protected readonly toggleTip = computed(() =>
    this.visible()
      ? (this.hideTip() ?? this.texts.hidePasswordTip)
      : (this.showTip() ?? this.texts.showPasswordTip),
  );
  protected readonly toggleLabel = computed(() =>
    this.visible()
      ? (this.hideLabel() ?? this.texts.hidePassword)
      : (this.showLabel() ?? this.texts.showPassword),
  );
}
