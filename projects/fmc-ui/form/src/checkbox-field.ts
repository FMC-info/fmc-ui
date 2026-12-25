import { ChangeDetectionStrategy, Component, input, type TemplateRef } from '@angular/core';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

/**
 * Casella singola, con l'etichetta accanto. `required` dà asterisco e aria-required; perché il
 * form la pretenda spuntata (consenso) serve Validators.requiredTrue sul controllo: il required
 * di Angular considera valido anche false.
 * In sola lettura non cambia al clic e resta leggibile (non grigia come una disabilitata).
 * Un consenso ha spesso un link nel testo: `labelTemplate` (un ng-template) prende il posto del
 * testo di `label`, che resta obbligatorio come versione semplice. Un clic sul link non spunta
 * la casella (comportamento dell'HTML per gli elementi interattivi dentro un label).
 */
@Component({
  selector: 'fmc-checkbox-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcCheckboxField)],
  template: `
    <fmc-field-frame
      inline
      [fieldId]="fieldId()"
      [label]="label()"
      [labelTemplate]="labelTemplate()"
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
        class="fmc-checkbox"
        type="checkbox"
        [id]="fieldId()"
        [attr.name]="name()"
        [checked]="!!shown()"
        [disabled]="isDisabled()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="fieldError() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.aria-readonly]="readonly() || null"
        (click)="blockIfReadonly($event)"
        (change)="updateValue($any($event.target).checked)"
        (blur)="onTouched()"
      />
    </fmc-field-frame>
  `,
})
export class FmcCheckboxField extends FmcFieldBase<boolean> {
  readonly labelTemplate = input<TemplateRef<unknown> | null>(null);

  protected override requiredText(): string {
    return this.texts.requiredCheckbox;
  }

  protected override writeControl(element: HTMLElement, value: boolean | null): void {
    (element as HTMLInputElement).checked = !!value;
  }

  protected blockIfReadonly(event: Event): void {
    if (this.readonly()) event.preventDefault();
  }
}
