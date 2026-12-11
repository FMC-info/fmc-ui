import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { FmcFieldFrame } from './field-frame';

export interface FmcOption<V = string | number> {
  value: V;
  label: string;
  disabled?: boolean;
}

/**
 * Select nativa. Le opzioni sono indicizzate: il valore emesso è quello dell'opzione con il suo
 * tipo (numero resta numero), non la stringa del DOM. La voce vuota emette null.
 */
@Component({
  selector: 'fmc-select-field',
  imports: [FmcFieldFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcSelectField)],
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
      <select
        #control
        class="fmc-input"
        [id]="fieldId()"
        [attr.name]="name()"
        [disabled]="isDisabled() || readonly()"
        [required]="required()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="fieldError() ? true : null"
        [attr.aria-describedby]="describedBy()"
        [attr.aria-readonly]="readonly() || null"
        (change)="selectIndex($any($event.target).value)"
        (blur)="onTouched()"
      >
        @if (allowEmpty()) {
          <option value="" [selected]="selectedIndex() < 0">{{ emptyLabel() }}</option>
        }
        @for (option of options(); track $index) {
          <option
            [value]="$index"
            [selected]="$index === selectedIndex()"
            [disabled]="option.disabled ?? false"
          >
            {{ option.label }}
          </option>
        }
      </select>
    </fmc-field-frame>
  `,
})
export class FmcSelectField<V = string | number> extends FmcFieldBase<V> {
  readonly options = input<readonly FmcOption<V>[]>([]);
  /** Testo della voce vuota (es. «Seleziona…»): lo passa il progetto, tradotto. */
  readonly emptyLabel = input('');
  /** Senza voce vuota quando un valore c'è sempre (es. l'anno da mostrare). */
  readonly allowEmpty = input(true, { transform: booleanAttribute });

  protected readonly selectedIndex = computed(() =>
    this.options().findIndex((o) => o.value === this.value()),
  );

  protected override requiredText(): string {
    return this.texts.requiredSelect;
  }

  protected override writeControl(element: HTMLElement, value: V | null): void {
    // +1 se la prima voce è quella vuota
    const index = this.options().findIndex((o) => o.value === value);
    (element as HTMLSelectElement).selectedIndex = this.allowEmpty() ? index + 1 : index;
  }

  protected selectIndex(raw: string): void {
    const option = raw === '' ? undefined : this.options()[Number(raw)];
    this.updateValue(option ? option.value : null);
  }
}
