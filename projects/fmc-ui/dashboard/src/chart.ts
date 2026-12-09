import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { UIChart } from 'primeng/chart';

/** Tipi di grafico offerti: gli altri si aggiungono qui quando servono a un progetto. */
export type FmcChartType = 'bar' | 'line' | 'pie' | 'doughnut';

/** Una serie di valori, uno per etichetta. `color` vince sulla tavolozza del sito. */
export interface FmcChartSeries {
  label: string;
  data: number[];
  color?: string;
}

const PALETTE_SIZE = 8;

/**
 * Grafico delle dashboard (C08) su p-chart di PrimeNG (Chart.js sotto).
 * - Colori dai token del sito `--brand-chart-1` … `--brand-chart-8`, in giro; senza token
 *   `--brand-primary`. Un colore per serie, o per voce con `colorByPoint` (sempre in torta e ciambella).
 * - `valueFormat` scrive i valori nei tooltip, sull'asse e nella tabella: il formato dei numeri
 *   lo decide il progetto (lingua, unità).
 * - Accanto al disegno c'è sempre la tabella dei dati per i lettori di schermo (`fmc-sr-only`):
 *   il canvas da solo non dice niente. `label` è obbligatoria e diventa la didascalia.
 */
@Component({
  selector: 'fmc-chart',
  imports: [UIChart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="fmc-chart">
      <div class="fmc-chart-canvas" [style.height]="height()" aria-hidden="true">
        <p-chart [type]="type()" [data]="data()" [options]="options()" height="100%" />
      </div>
      <!-- Nel div: su una tabella larghezza e overflow non valgono, e allargherebbe la pagina -->
      <div class="fmc-sr-only">
        <table>
          <caption [textContent]="label()"></caption>
          <thead>
            <tr>
              <td></td>
              @for (s of series(); track $index) {
                <th scope="col">{{ s.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (l of labels(); track $index; let i = $index) {
              <tr>
                <th scope="row">{{ l }}</th>
                @for (s of series(); track $index) {
                  <td>{{ format(s.data[i] || 0) }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </figure>
  `,
})
export class FmcChart {
  readonly type = input<FmcChartType>('bar');
  /** Che cosa mostra il grafico: didascalia della tabella per i lettori di schermo. */
  readonly label = input.required<string>();
  readonly labels = input<string[]>([]);
  readonly series = input<FmcChartSeries[]>([]);
  /** Barre o linee impilate. */
  readonly stacked = input(false, { transform: booleanAttribute });
  /** Un colore per voce invece che per serie (per esempio una sola serie di barre). */
  readonly colorByPoint = input(false, { transform: booleanAttribute });
  /** Titolo dell'asse dei valori. */
  readonly valueTitle = input<string | null | undefined>(null);
  readonly valueFormat = input<(value: number) => string>((value) => String(value));
  /** Legenda: di default solo con più serie o in torta e ciambella. */
  readonly legend = input<boolean | undefined>(undefined);
  /** Altezza del disegno (la larghezza segue il contenitore). */
  readonly height = input('320px');

  private readonly view = inject(DOCUMENT).defaultView;

  // Letti una volta: i token del sito non cambiano mentre la pagina è aperta
  private readonly palette = this.readPalette();
  private readonly font = this.readToken('--brand-font-body');

  private readonly round = computed(() => this.type() === 'pie' || this.type() === 'doughnut');

  protected readonly data = computed(() => {
    const byPoint = this.round() || this.colorByPoint();
    return {
      labels: this.labels(),
      datasets: this.series().map((s, i) => {
        const color = byPoint
          ? this.labels().map((_, j) => this.colorAt(j))
          : (s.color ?? this.colorAt(i));
        return {
          label: s.label,
          data: s.data,
          backgroundColor: color,
          borderColor: this.type() === 'line' ? color : undefined,
          borderRadius: this.type() === 'bar' ? 4 : undefined,
          maxBarThickness: this.type() === 'bar' ? 42 : undefined,
          stack: this.stacked() ? 'stack' : undefined,
        };
      }),
    };
  });

  protected readonly options = computed(() => {
    const format = this.valueFormat();
    const legend = this.legend() ?? (this.round() || this.series().length > 1);
    const base = {
      responsive: true,
      maintainAspectRatio: false,
      font: this.font ? { family: this.font } : undefined,
      plugins: {
        legend: { display: legend, position: 'top' },
        tooltip: {
          callbacks: {
            label: (ctx: { dataset: { label?: string }; parsed: number | { y: number } }) => {
              const value = typeof ctx.parsed === 'number' ? ctx.parsed : ctx.parsed.y;
              return `${ctx.dataset.label ?? ''}: ${format(value)}`;
            },
          },
        },
      },
    };
    if (this.round()) return base;
    const title = this.valueTitle();
    return {
      ...base,
      scales: {
        x: { stacked: this.stacked() },
        // grace: sopra la barra più alta resta sempre un po' di spazio
        y: {
          stacked: this.stacked(),
          beginAtZero: true,
          grace: '10%',
          title: title ? { display: true, text: title } : undefined,
          ticks: { precision: 0, callback: (value: number | string) => format(Number(value)) },
        },
      },
    };
  });

  protected format(value: number): string {
    return this.valueFormat()(value);
  }

  private colorAt(index: number): string {
    return this.palette[index % this.palette.length];
  }

  private readPalette(): string[] {
    const colors: string[] = [];
    for (let i = 1; i <= PALETTE_SIZE; i++) {
      const color = this.readToken(`--brand-chart-${i}`);
      if (color) colors.push(color);
    }
    return colors.length ? colors : [this.readToken('--brand-primary') || 'currentColor'];
  }

  private readToken(name: string): string {
    // Nel rendering lato server il DOM può non avere getComputedStyle: si usa il colore di riserva
    const view = this.view;
    if (!view || typeof view.getComputedStyle !== 'function') return '';
    return view.getComputedStyle(view.document.documentElement).getPropertyValue(name).trim();
  }
}
