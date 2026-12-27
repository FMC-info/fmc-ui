import { DOCUMENT } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  InjectionToken,
  input,
  viewChild,
} from '@angular/core';
import type { Chart, ChartConfiguration } from 'chart.js';

/** Come si costruisce un grafico: la classe `Chart` di Chart.js o, nei test, una finta. */
export type FmcChartConstructor = new (
  canvas: HTMLCanvasElement,
  config: ChartConfiguration,
) => Chart;

/**
 * Carica Chart.js. Di default con `import()`, così sta solo nel chunk della pagina che mostra il
 * grafico; i test lo sostituiscono con una classe finta (jsdom non disegna su canvas).
 */
export const FMC_CHART_LOADER = new InjectionToken<() => Promise<FmcChartConstructor>>(
  'FMC_CHART_LOADER',
  {
    providedIn: 'root',
    factory: () => () =>
      import('chart.js/auto').then((m) => m.Chart as unknown as FmcChartConstructor),
  },
);

/** Tipi di grafico offerti: gli altri si aggiungono qui quando servono a un progetto. */
export type FmcChartType = 'bar' | 'line' | 'pie' | 'doughnut';

/** Una serie di valori, uno per etichetta. `color` vince sulla tavolozza del sito. */
export interface FmcChartSeries {
  label: string;
  data: number[];
  color?: string;
}

const PALETTE_SIZE = 8;

/** The words of `text` on lines of at most `width` characters; past `maxLines` the last ends in «…». */
function wrapLabel(text: string, width: number, maxLines: number): string[] {
  // Under 1 the cut of a long word would never move on
  width = Math.max(1, width);
  const lines: string[] = [];
  let line = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length <= width) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    // A word longer than a line is cut where the line ends
    for (; word.length > width; word = word.slice(width)) lines.push(word.slice(0, width));
    line = word;
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, width - 1).trimEnd()}…`;
  return kept;
}

/**
 * Grafico delle dashboard (C08) su Chart.js, caricato con `import()` solo nel browser e solo
 * dalla pagina che mostra il grafico (mai nel pacchetto iniziale, mai nel prerender).
 * - Colori dai token del sito `--brand-chart-1` … `--brand-chart-8`, in giro; senza token
 *   `--brand-primary`. Un colore per serie, o per voce con `colorByPoint` (sempre in torta e ciambella).
 * - `valueFormat` scrive i valori nei tooltip, sull'asse e nella tabella: il formato dei numeri
 *   lo decide il progetto (lingua, unità).
 * - `horizontal` (solo barre) mette le categorie sull'asse y e i valori sull'asse x, con lo stesso
 *   titolo, formato e spazio in più; l'altezza la decide il progetto (`height`, per esempio in base
 *   al numero di barre).
 * - `labelWrap` wraps long category names on the axis; the tooltip and the table keep them whole.
 *   `labelRotation` turns the names under the chart (not those of horizontal bars).
 * - Accanto al disegno c'è sempre la tabella dei dati per i lettori di schermo (`fmc-sr-only`):
 *   il canvas da solo non dice niente. `label` è obbligatoria e diventa la didascalia.
 */
@Component({
  selector: 'fmc-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="fmc-chart">
      <div class="fmc-chart-canvas" [style.height]="height()" aria-hidden="true">
        <canvas #canvas></canvas>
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
  /** Barre orizzontali (solo con `type="bar"`): categorie in verticale, valori in orizzontale. */
  readonly horizontal = input(false, { transform: booleanAttribute });
  /** Altezza del disegno (la larghezza segue il contenitore). */
  readonly height = input('320px');
  /** Characters on a line of a category name on the axis; without, as Chart.js draws it. */
  readonly labelWrap = input<number | null | undefined>(null);
  /** With `labelWrap`: the most lines of a name, the last one ending in «…». */
  readonly labelLines = input(2);
  /** Degrees of the category names under the chart; without, Chart.js chooses. */
  readonly labelRotation = input<number | null | undefined>(null);

  private readonly view = inject(DOCUMENT).defaultView;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly loadChart = inject(FMC_CHART_LOADER);
  private chart: Chart | null = null;
  private chartType: FmcChartType | null = null;
  private drawing = 0;
  private destroyed = false;

  constructor() {
    afterRenderEffect(() => {
      void this.draw(this.type(), this.data(), this.options());
    });
    // `destroyed`: un disegno che finisce di caricare Chart.js dopo la distruzione non crea niente
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.chart?.destroy();
      this.chart = null;
    });
  }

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

  // L'orizzontale vale solo per le barre: in linea scambiare gli assi non avrebbe senso
  private readonly sideways = computed(() => this.horizontal() && this.type() === 'bar');

  // Names on the axis of the categories; `null` = as Chart.js draws them
  private readonly categoryTicks = computed(() => {
    const width = this.labelWrap();
    const rotation = this.sideways() ? null : this.labelRotation();
    if (!width && rotation == null) return null;
    const labels = this.labels();
    const lines = Math.max(1, this.labelLines());
    return {
      ...(width
        ? {
            // Every name stays: a wrapped one is not skipped to make room
            autoSkip: false,
            callback: (value: number | string) =>
              wrapLabel(labels[Number(value)] ?? '', width, lines),
          }
        : {}),
      ...(rotation == null ? {} : { minRotation: rotation, maxRotation: rotation }),
    };
  });

  protected readonly options = computed(() => {
    const format = this.valueFormat();
    const sideways = this.sideways();
    const legend = this.legend() ?? (this.round() || this.series().length > 1);
    const width = this.round() ? null : this.labelWrap();
    const base = {
      responsive: true,
      maintainAspectRatio: false,
      font: this.font ? { family: this.font } : undefined,
      plugins: {
        legend: { display: legend, position: 'top' },
        tooltip: {
          callbacks: {
            label: (ctx: {
              dataset: { label?: string };
              parsed: number | { x: number; y: number };
            }) => {
              // Con le barre orizzontali il valore sta sull'asse x
              const value =
                typeof ctx.parsed === 'number'
                  ? ctx.parsed
                  : sideways
                    ? ctx.parsed.x
                    : ctx.parsed.y;
              return `${ctx.dataset.label ?? ''}: ${format(value)}`;
            },
            // The whole name, on as many lines as it takes
            ...(width
              ? {
                  title: (items: { label: string }[]) =>
                    wrapLabel(items[0]?.label ?? '', width * 2, Infinity),
                }
              : {}),
          },
        },
      },
    };
    if (this.round()) return base;
    const title = this.valueTitle();
    const ticks = this.categoryTicks();
    const category = { stacked: this.stacked(), ...(ticks ? { ticks } : {}) };
    // grace: oltre la barra più lunga resta sempre un po' di spazio
    const value = {
      stacked: this.stacked(),
      beginAtZero: true,
      grace: '10%',
      title: title ? { display: true, text: title } : undefined,
      ticks: { precision: 0, callback: (tick: number | string) => format(Number(tick)) },
    };
    return sideways
      ? { ...base, indexAxis: 'y' as const, scales: { x: value, y: category } }
      : { ...base, scales: { x: category, y: value } };
  });

  protected format(value: number): string {
    return this.valueFormat()(value);
  }

  // Dati nuovi sullo stesso tipo: si aggiorna il grafico che c'è. Il contatore scarta i disegni
  // superati mentre Chart.js si stava ancora caricando. Un errore (chunk che non arriva dopo un
  // rilascio, canvas non disponibile) resta qui: la tabella dei dati c'è comunque e il prossimo
  // cambio dei dati riprova.
  private async draw(type: FmcChartType, data: object, options: object): Promise<void> {
    const turn = ++this.drawing;
    try {
      const ChartClass = await this.loadChart();
      if (this.destroyed || turn !== this.drawing) return;
      const config = { type, data, options } as unknown as ChartConfiguration;
      if (this.chart && this.chartType === type) {
        this.chart.data = config.data;
        this.chart.options = config.options ?? {};
        this.chart.update();
        return;
      }
      this.chart?.destroy();
      this.chart = new ChartClass(this.canvas().nativeElement, config);
      this.chartType = type;
    } catch {
      console.error('fmc-chart: the chart could not be drawn');
    }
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
