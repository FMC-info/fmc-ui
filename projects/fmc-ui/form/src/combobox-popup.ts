import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { FmcFloatingPanel } from '@fmc/ui/tooltip';

/** Una riga dell'elenco di un campo con ricerca. */
export interface FmcComboRow {
  label: string;
  disabled?: boolean;
}

/** Id della riga `index` dell'elenco del campo: il campo lo usa in `aria-activedescendant`. */
export function fmcOptionId(fieldId: string, index: number): string {
  return `${fieldId}-opt-${index}`;
}

/**
 * Elenco a tendina di un combobox (uso interno dei campi con ricerca). La regione `role="status"`
 * sta sempre nel DOM, anche a elenco chiuso: un annuncio arriva solo se la regione c'era già.
 *
 * Il clic non toglie il focus al campo (`mousedown` fermato): senza, la `blur` chiuderebbe
 * l'elenco prima del `click` e la riga non si riuscirebbe a scegliere.
 */
@Component({
  selector: 'fmc-combobox-popup',
  imports: [FmcFloatingPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="fmc-combobox-status" role="status">{{ status() }}</span>
    @if (visible()) {
      <!-- A floating panel: never cut by a window or a container that scrolls (U39). tabindex -1:
           Chrome would make a box that scrolls a stop of the Tab key -->
      <div
        fmcFloatingPanel
        tabindex="-1"
        class="fmc-floating fmc-combobox-popup"
        matchWidth="exact"
        [anchor]="anchor()"
        (mousedown)="$event.preventDefault()"
      >
        @if (rows().length) {
          <ul class="fmc-combobox-list" role="listbox" [id]="listId()" [attr.aria-label]="label()">
            @for (row of rows(); track $index) {
              <li
                class="fmc-combobox-option"
                role="option"
                [id]="optionId($index)"
                [attr.aria-selected]="$index === active()"
                [attr.aria-disabled]="row.disabled ? true : null"
                (click)="pick($index, row)"
              >
                @if (icon()) {
                  <i class="bi bi-geo-alt" aria-hidden="true"></i>
                }
                <span>{{ row.label }}</span>
              </li>
            }
          </ul>
          @if (footer()) {
            <p class="fmc-combobox-message" aria-hidden="true">{{ footer() }}</p>
          }
        } @else if (message()) {
          <p class="fmc-combobox-message" aria-hidden="true">{{ message() }}</p>
        }
      </div>
    }
  `,
})
export class FmcComboboxPopup {
  readonly fieldId = input.required<string>();
  readonly listId = input.required<string>();
  readonly label = input.required<string>();
  /** The input the list stands beside. */
  readonly anchor = input.required<HTMLElement>();
  readonly visible = input(false, { transform: booleanAttribute });
  readonly rows = input<readonly FmcComboRow[]>([]);
  readonly active = input(-1);
  /** Testo al posto dell'elenco quando non ci sono righe (nessun risultato, caricamento). */
  readonly message = input<string | null>(null);
  /** Testo sotto l'elenco (ci sono più opzioni di quelle mostrate). */
  readonly footer = input<string | null>(null);
  /** Annuncio ai lettori di schermo. */
  readonly status = input('');
  /** Icona del luogo davanti a ogni riga (indirizzi). */
  readonly icon = input(false, { transform: booleanAttribute });
  readonly chosen = output<number>();

  protected optionId(index: number): string {
    return fmcOptionId(this.fieldId(), index);
  }

  protected pick(index: number, row: FmcComboRow): void {
    if (!row.disabled) this.chosen.emit(index);
  }
}
