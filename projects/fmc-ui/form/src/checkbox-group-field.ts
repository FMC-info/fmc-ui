import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FmcFieldBase, provideFieldAccessor } from './field-base';
import { type FmcOption } from './select-field';

/** Opzione di un gruppo di caselle: `group` la mette in una sezione richiudibile. */
export interface FmcGroupOption<V = string | number> extends FmcOption<V> {
  group?: string;
}

/**
 * Select multipla come gruppo di caselle (S10): il valore è l'elenco dei valori spuntati, nel
 * tipo delle opzioni. Un fieldset con la legenda al posto dell'etichetta; con `group` sulle
 * opzioni le sezioni sono richiudibili (details) con il conteggio e «seleziona tutti».
 * I testi (nessuna opzione, seleziona e deseleziona tutti) li passa il progetto, tradotti.
 */
@Component({
  selector: 'fmc-checkbox-group-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideFieldAccessor(() => FmcCheckboxGroupField)],
  host: { class: 'fmc-field' },
  template: `
    <fieldset class="fmc-check-fieldset" [attr.aria-describedby]="describedBy()">
      <legend class="fmc-field-label">
        {{ label() }}
        @if (required()) {
          <span class="fmc-field-required">*</span>
        }
      </legend>
      @if (!options().length) {
        <p class="fmc-field-help">{{ emptyLabel() }}</p>
      }
      @for (group of groups(); track group.key) {
        @if (group.key) {
          <details class="fmc-check-group">
            <summary>
              {{ group.key }}
              <span class="fmc-check-count"
                >{{ checkedIn(group.options) }}/{{ group.options.length }}</span
              >
            </summary>
            <button
              type="button"
              class="fmc-check-all"
              [disabled]="isDisabled() || readonly()"
              (click)="toggleAll(group.options)"
            >
              {{ allChecked(group.options) ? deselectAllLabel() : selectAllLabel() }}
            </button>
            <ng-container
              [ngTemplateOutlet]="list"
              [ngTemplateOutletContext]="{ $implicit: group.options }"
            />
          </details>
        } @else {
          <ng-container
            [ngTemplateOutlet]="list"
            [ngTemplateOutletContext]="{ $implicit: group.options }"
          />
        }
      }
    </fieldset>
    @if (help()) {
      <p class="fmc-field-help" [id]="helpId()">{{ help() }}</p>
    }
    @if (error()) {
      <p class="fmc-field-error" [id]="errorId()">
        <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
        <span>{{ error() }}</span>
      </p>
    }

    <ng-template #list let-options>
      <div class="fmc-check-list">
        @for (option of options; track option.value) {
          <label class="fmc-check-item">
            <input
              class="fmc-checkbox"
              type="checkbox"
              [checked]="isChecked(option.value)"
              [disabled]="isDisabled() || (option.disabled ?? false)"
              [attr.aria-invalid]="error() ? true : null"
              [attr.aria-readonly]="readonly() || null"
              (click)="blockIfReadonly($event)"
              (change)="toggle(option.value)"
              (blur)="onTouched()"
            />
            <span>{{ option.label }}</span>
          </label>
        }
      </div>
    </ng-template>
  `,
  imports: [NgTemplateOutlet],
})
export class FmcCheckboxGroupField<V = string | number> extends FmcFieldBase<V[]> {
  readonly options = input<readonly FmcGroupOption<V>[]>([]);
  readonly emptyLabel = input('Nessuna opzione disponibile');
  readonly selectAllLabel = input('Seleziona tutti');
  readonly deselectAllLabel = input('Deseleziona tutti');

  /** Sezioni nell'ordine delle opzioni; le opzioni senza `group` stanno in quella senza nome. */
  protected readonly groups = computed(() => {
    const map = new Map<string, FmcGroupOption<V>[]>();
    for (const option of this.options()) {
      const key = option.group ?? '';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(option);
    }
    return [...map.entries()].map(([key, options]) => ({ key, options }));
  });

  private readonly checked = computed(() => new Set(this.value() ?? []));

  protected isChecked(value: V): boolean {
    return this.checked().has(value);
  }

  protected checkedIn(options: readonly FmcGroupOption<V>[]): number {
    return options.filter((o) => this.isChecked(o.value)).length;
  }

  protected allChecked(options: readonly FmcGroupOption<V>[]): boolean {
    return options.length > 0 && options.every((o) => this.isChecked(o.value));
  }

  protected toggle(value: V): void {
    const next = new Set(this.checked());
    if (next.has(value)) next.delete(value);
    else next.add(value);
    this.emit(next);
  }

  protected toggleAll(options: readonly FmcGroupOption<V>[]): void {
    const next = new Set(this.checked());
    const all = this.allChecked(options);
    for (const o of options) {
      if (all) next.delete(o.value);
      else if (!o.disabled) next.add(o.value);
    }
    this.emit(next);
    this.onTouched();
  }

  protected blockIfReadonly(event: Event): void {
    if (this.readonly()) event.preventDefault();
  }

  // Ordine delle opzioni, non dei clic: il valore inviato non cambia a seconda di come si spunta
  private emit(set: Set<V>): void {
    this.updateValue(
      this.options()
        .filter((o) => set.has(o.value))
        .map((o) => o.value),
    );
  }
}
