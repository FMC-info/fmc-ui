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

/** Una riga della select: un'opzione (con la sua posizione in `options`) o la voce vuota. */
interface Entry<V> {
  key: string;
  label: string;
  option: FmcOption<V> | null;
}

/**
 * Select nativa. Le opzioni sono indicizzate: il valore emesso è quello dell'opzione con il suo
 * tipo (numero resta numero), non la stringa del DOM. La voce vuota emette null.
 *
 * Voce vuota (`allowEmpty`, di default sì):
 * - senza `defaultValue`: «Select…» in cima, come invito a scegliere;
 * - con `defaultValue`: il default va in cima e la voce in cima sparisce (si parte già da una
 *   scelta); se il campo non è obbligatorio resta «—» in fondo, per svuotarlo. Se il form non
 *   ha ancora un valore, «Select…» torna in cima: si vede quello che il form invierà.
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
      [help]="helpBelow()"
      [error]="fieldError()"
      [helpId]="helpId()"
      [errorId]="errorId()"
      [tooltip]="tipText()"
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
        (change)="selectKey($any($event.target).value)"
        (blur)="onTouched()"
      >
        @for (entry of entries(); track entry.key) {
          <option
            [value]="entry.key"
            [selected]="isSelected(entry)"
            [disabled]="entry.option?.disabled ?? false"
          >
            {{ entry.label }}
          </option>
        }
      </select>
    </fmc-field-frame>
  `,
})
export class FmcSelectField<V = string | number> extends FmcFieldBase<V> {
  readonly options = input<readonly FmcOption<V>[]>([]);
  /** Valore di default (dai metadati): la sua opzione va in cima. Il valore iniziale lo dà il form. */
  readonly defaultValue = input<V | null | undefined>(undefined);
  /** Testo della voce vuota in cima, al posto di `selectPlaceholder` di FMC_FORM_TEXTS. */
  readonly emptyLabel = input<string | null | undefined>(null);
  /** Senza voce vuota quando un valore c'è sempre (es. l'anno da mostrare). */
  readonly allowEmpty = input(true, { transform: booleanAttribute });

  private readonly defaultOption = computed(() => {
    const value = this.defaultValue();
    return value == null ? undefined : this.options().find((o) => o.value === value);
  });

  /** Le righe nell'ordine in cui si vedono; la chiave è la posizione in `options` ('' = vuota). */
  protected readonly entries = computed<Entry<V>[]>(() => {
    const options = this.options();
    const first = this.defaultOption();
    const ordered = first ? [first, ...options.filter((o) => o !== first)] : options;
    const rows: Entry<V>[] = ordered.map((option) => ({
      key: String(options.indexOf(option)),
      label: option.label,
      option,
    }));
    if (!this.allowEmpty()) return rows;
    // Senza default, o con il default ma nessun valore nel form: «Select…» in cima, altrimenti il
    // browser mostrerebbe il default come scelto mentre il form vale null
    if (!first || this.value() == null) {
      const label = this.emptyLabel() ?? this.texts.selectPlaceholder;
      return [{ key: '', label, option: null }, ...rows];
    }
    // Facoltativo: «—» in fondo per tornare a nessun valore
    const clear: Entry<V> = { key: '', label: this.texts.clearOption, option: null };
    return this.required() ? rows : [...rows, clear];
  });

  protected isSelected(entry: Entry<V>): boolean {
    return entry.option ? entry.option.value === this.value() : this.value() == null;
  }

  protected override requiredText(): string {
    return this.texts.requiredSelect;
  }

  protected override writeControl(element: HTMLElement, value: V | null): void {
    // Posizione nel DOM della riga del valore; -1 (nessuna) se il valore non c'è
    (element as HTMLSelectElement).selectedIndex = this.entries().findIndex((entry) =>
      entry.option ? entry.option.value === value : value == null,
    );
  }

  protected selectKey(key: string): void {
    const option = key === '' ? undefined : this.options()[Number(key)];
    this.updateValue(option ? option.value : null);
  }
}
