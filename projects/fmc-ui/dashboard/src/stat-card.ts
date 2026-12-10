import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Scheda numerica delle dashboard (C08) su `card` di DaisyUI: etichetta, valore già scritto
 * dal progetto (numero, ore, importo) e, se servono, icona Bootstrap Icons e nota sotto.
 * L'icona è decorativa: il significato sta nell'etichetta.
 */
@Component({
  selector: 'fmc-stat-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card fmc-stat-panel">
      <div class="card-body">
        <div class="fmc-stat">
          @if (icon(); as icon) {
            <i class="fmc-stat-icon" [class]="icon" aria-hidden="true"></i>
          }
          <div class="fmc-stat-body">
            <p class="fmc-stat-label">{{ label() }}</p>
            <p class="fmc-stat-value">{{ value() }}</p>
            @if (hint(); as hint) {
              <p class="fmc-stat-hint">{{ hint }}</p>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class FmcStatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  /** Classi dell'icona, es. `bi bi-clock`. */
  readonly icon = input<string | null | undefined>(null);
  readonly hint = input<string | null | undefined>(null);
}
