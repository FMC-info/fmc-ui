import { TestBed } from '@angular/core/testing';
import type { ChartConfiguration } from 'chart.js';
import { FMC_CHART_LOADER, FmcChart, FmcChartConstructor } from './chart';
import { FmcStatCard } from './stat-card';

// jsdom non disegna su canvas: Chart.js è sostituito da una classe finta che registra creazione,
// aggiornamenti e distruzione; dati, opzioni e tabella accessibile si provano dal componente.
class FakeChart {
  static created: FakeChart[] = [];
  data: unknown;
  options: unknown;
  updates = 0;
  destroyed = false;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly config: ChartConfiguration,
  ) {
    this.data = config.data;
    this.options = config.options;
    FakeChart.created.push(this);
  }
  update(): void {
    this.updates++;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

let loader: () => Promise<FmcChartConstructor>;
const fake = FakeChart as unknown as FmcChartConstructor;

describe('@fmc/ui/dashboard', () => {
  beforeEach(() => {
    document.documentElement.style.setProperty('--brand-chart-1', 'rgb(1, 1, 1)');
    document.documentElement.style.setProperty('--brand-chart-2', 'rgb(2, 2, 2)');
    FakeChart.created = [];
    loader = () => Promise.resolve(fake);
    TestBed.configureTestingModule({
      providers: [{ provide: FMC_CHART_LOADER, useValue: () => loader() }],
    });
  });

  afterEach(() => {
    document.documentElement.removeAttribute('style');
    vi.restoreAllMocks();
  });

  const chart = (inputs: Record<string, unknown>) => {
    const fixture = TestBed.createComponent(FmcChart);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    const cmp = fixture.componentInstance as unknown as {
      data: () => { datasets: { backgroundColor: unknown; stack?: string }[] };
      options: () => {
        plugins: { legend: { display: boolean } };
        scales?: { y: { title?: { text: string } } };
      };
    };
    return { fixture, cmp, host: fixture.nativeElement as HTMLElement };
  };

  it('colours one series each from the brand tokens, in turn', () => {
    const { cmp } = chart({
      label: 'Ore per mese',
      labels: ['Gen', 'Feb'],
      series: [
        { label: 'A', data: [1, 2] },
        { label: 'B', data: [3, 4] },
        { label: 'C', data: [5, 6] },
      ],
      stacked: true,
    });
    const colors = cmp.data().datasets.map((d) => d.backgroundColor);
    expect(colors).toEqual(['rgb(1, 1, 1)', 'rgb(2, 2, 2)', 'rgb(1, 1, 1)']);
    expect(cmp.data().datasets[0].stack).toBe('stack');
    expect(cmp.options().plugins.legend.display).toBe(true);
  });

  it('colours every point of a single series with colorByPoint, without legend', () => {
    const { cmp } = chart({
      label: 'Ore per tipo',
      labels: ['X', 'Y'],
      series: [{ label: 'Ore', data: [1, 2] }],
      colorByPoint: true,
      valueTitle: 'Ore',
    });
    expect(cmp.data().datasets[0].backgroundColor).toEqual(['rgb(1, 1, 1)', 'rgb(2, 2, 2)']);
    expect(cmp.options().plugins.legend.display).toBe(false);
    expect(cmp.options().scales?.y.title?.text).toBe('Ore');
  });

  it('draws pie and doughnut without axes, one colour per slice and the legend', () => {
    for (const type of ['pie', 'doughnut']) {
      const { cmp } = chart({
        type,
        label: 'Ripartizione',
        labels: ['X', 'Y'],
        series: [{ label: 'Ore', data: [1, 2] }],
      });
      expect(cmp.data().datasets[0].backgroundColor).toEqual(['rgb(1, 1, 1)', 'rgb(2, 2, 2)']);
      // Chart.js aggiunge da sé un oggetto scales vuoto alle opzioni che riceve
      expect(cmp.options().scales?.y).toBeUndefined();
      expect(cmp.options().plugins.legend.display).toBe(true);
    }
  });

  it('gives the line its colour also on the border', () => {
    const { cmp } = chart({
      type: 'line',
      label: 'Andamento',
      labels: ['Gen', 'Feb'],
      series: [{ label: 'A', data: [1, 2], color: 'rgb(9, 9, 9)' }],
    });
    const dataset = cmp.data().datasets[0] as unknown as Record<string, unknown>;
    expect(dataset['backgroundColor']).toBe('rgb(9, 9, 9)');
    expect(dataset['borderColor']).toBe('rgb(9, 9, 9)');
    expect(cmp.options().scales?.y).toBeDefined();
  });

  describe('horizontal bars', () => {
    type Opts = {
      indexAxis?: string;
      scales: Record<
        string,
        {
          stacked?: boolean;
          beginAtZero?: boolean;
          grace?: string;
          title?: { text: string };
          ticks?: { callback: (v: number) => string };
        }
      >;
      plugins: {
        tooltip: {
          callbacks: { label: (c: { dataset: { label: string }; parsed: unknown }) => string };
        };
      };
    };
    const inputs = {
      label: 'Ore per mezzo',
      labels: ['Gen', 'Feb'],
      series: [{ label: 'Ore', data: [1, 2] }],
      valueTitle: 'Ore',
      valueFormat: (n: number) => `${n} h`,
      stacked: true,
    };

    it('turns the index axis to y and swaps the axes configuration', () => {
      const { cmp } = chart({ ...inputs, horizontal: true });
      const options = cmp.options() as unknown as Opts;
      expect(options.indexAxis).toBe('y');
      expect(options.scales['y']).toEqual({ stacked: true });
      expect(options.scales['x'].beginAtZero).toBe(true);
      expect(options.scales['x'].grace).toBe('10%');
      expect(options.scales['x'].stacked).toBe(true);
      expect(options.scales['x'].title?.text).toBe('Ore');
      expect(options.scales['x'].ticks?.callback(3)).toBe('3 h');
    });

    it('reads the value of the tooltip from x', () => {
      const { cmp } = chart({ ...inputs, horizontal: true });
      const { label } = (cmp.options() as unknown as Opts).plugins.tooltip.callbacks;
      expect(label({ dataset: { label: 'Ore' }, parsed: { x: 4, y: 0 } })).toBe('Ore: 4 h');
    });

    it('leaves the vertical configuration as it was when off', () => {
      for (const extra of [{}, { horizontal: false }]) {
        const { cmp } = chart({ ...inputs, ...extra });
        const options = cmp.options() as unknown as Opts;
        expect(options.indexAxis).toBeUndefined();
        expect('indexAxis' in options).toBe(false);
        expect(options.scales['x']).toEqual({ stacked: true });
        expect(options.scales['y'].beginAtZero).toBe(true);
        expect(options.scales['y'].title?.text).toBe('Ore');
        expect(options.scales['y'].ticks?.callback(3)).toBe('3 h');
        const { label } = options.plugins.tooltip.callbacks;
        expect(label({ dataset: { label: 'Ore' }, parsed: { x: 0, y: 4 } })).toBe('Ore: 4 h');
      }
    });

    it('ignores horizontal on lines and keeps the table for screen readers', () => {
      const { cmp, host } = chart({ ...inputs, type: 'line', horizontal: true });
      expect((cmp.options() as unknown as Opts).indexAxis).toBeUndefined();
      const rows = [...host.querySelectorAll('.fmc-sr-only tbody tr')].map((r) =>
        r.textContent?.trim(),
      );
      expect(rows).toEqual(['Gen1 h', 'Feb2 h']);
    });

    it('passes indexAxis y to Chart.js', async () => {
      const { fixture } = chart({ ...bars, horizontal: true });
      await settle(fixture);
      expect((FakeChart.created[0].options as Opts).indexAxis).toBe('y');
    });
  });

  describe('names of the categories', () => {
    const LONG = 'Autospurgo Iveco Daily 35 con cisterna';
    interface Axis {
      stacked: boolean;
      ticks?: {
        autoSkip?: boolean;
        minRotation?: number;
        maxRotation?: number;
        callback?: (value: number) => string[];
      };
    }
    const options = (inputs: Record<string, unknown>) => {
      const { cmp, host } = chart({
        label: 'Ore',
        labels: [LONG, 'Supercalifragilistico', 'Furgone'],
        series: [{ label: 'Ore', data: [1, 2, 3] }],
        ...inputs,
      });
      const all = cmp.options() as unknown as {
        scales: { x: Axis; y: Axis };
        plugins: { tooltip: { callbacks: { title?: (items: { label: string }[]) => string[] } } };
      };
      return { ...all, host };
    };

    it('leaves the axes and the tooltip as they were without the options', () => {
      for (const extra of [{}, { labelLines: 3 }, { horizontal: true, labelRotation: 45 }]) {
        const { scales, plugins } = options(extra);
        const category = 'horizontal' in extra ? scales.y : scales.x;
        expect(category).toEqual({ stacked: false });
        expect(plugins.tooltip.callbacks.title).toBeUndefined();
      }
    });

    it('wraps on the words, cuts after the last line and skips no name', () => {
      const { scales } = options({ horizontal: true, labelWrap: 14 });
      const ticks = scales.y.ticks!;
      expect(ticks.autoSkip).toBe(false);
      expect(ticks.callback!(0)).toEqual(['Autospurgo', 'Iveco Daily 3…']);
      expect(ticks.callback!(1)).toEqual(['Supercalifragi', 'listico']);
      expect(ticks.callback!(2)).toEqual(['Furgone']);
      expect(ticks.callback!(7)).toEqual([]);
    });

    it('takes as many lines as asked, none longer than the width', () => {
      const { scales } = options({ labelWrap: 14, labelLines: 4 });
      expect(scales.x.ticks!.callback!(0)).toEqual([
        'Autospurgo',
        'Iveco Daily 35',
        'con cisterna',
      ]);
      const cut = options({ labelWrap: 14, labelLines: 1 }).scales.x.ticks!.callback!(1);
      expect(cut).toEqual(['Supercalifrag…']);
    });

    it.each([-3, 0.5])('takes a width of %s as one character, without looping', (labelWrap) => {
      const { scales, plugins } = options({ labelWrap });
      expect(scales.x.ticks!.callback!(2)).toEqual(['F', '…']);
      expect(plugins.tooltip.callbacks.title!([{ label: 'ab' }])).toEqual(['a', 'b']);
    });

    it('does not wrap with a width of 0', () => {
      const { scales, plugins } = options({ labelWrap: 0 });
      expect(scales.x).toEqual({ stacked: false });
      expect(plugins.tooltip.callbacks.title).toBeUndefined();
    });

    it('keeps the whole name in the tooltip and in the table for screen readers', () => {
      const { plugins, host } = options({ horizontal: true, labelWrap: 14 });
      const title = plugins.tooltip.callbacks.title!([{ label: LONG }]);
      expect(title.join(' ')).toBe(LONG);
      expect(host.querySelector('tbody th')!.textContent).toBe(LONG);
    });

    it('turns the names under the chart', () => {
      const { scales } = options({ labelRotation: 45 });
      expect(scales.x.ticks).toEqual({ minRotation: 45, maxRotation: 45 });
      expect(scales.y).not.toHaveProperty('ticks.minRotation');
    });
  });

  it('shows the legend when asked, also with one series', () => {
    const { cmp } = chart({
      label: 'Ore',
      labels: ['Gen'],
      series: [{ label: 'Solo', data: [1] }],
      legend: true,
    });
    expect(cmp.options().plugins.legend.display).toBe(true);
  });

  it('writes the data in a table for screen readers, with the project format', () => {
    const { host } = chart({
      label: 'Ore per mese',
      labels: ['Gen', 'Feb'],
      series: [{ label: 'Alpha', data: [1.5, 0] }],
      valueFormat: (n: number) => `${n} h`,
    });
    const table = host.querySelector('.fmc-sr-only table')!;
    expect(table.querySelector('caption')?.textContent?.trim()).toBe('Ore per mese');
    expect(table.querySelector('thead th')?.textContent).toBe('Alpha');
    const rows = [...table.querySelectorAll('tbody tr')].map((r) => r.textContent?.trim());
    expect(rows).toEqual(['Gen1.5 h', 'Feb0 h']);
    expect(host.querySelector('.fmc-chart-canvas')?.getAttribute('aria-hidden')).toBe('true');
  });

  // Disegno con Chart.js (finto): creazione, aggiornamento, cambio di tipo, distruzione, corse
  const settle = async (fixture: { whenStable: () => Promise<unknown> }) => {
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
  };
  const bars = { label: 'Ore', labels: ['Gen'], series: [{ label: 'A', data: [1] }] };

  it('creates the chart on its canvas with type, data and options', async () => {
    const { fixture, host } = chart(bars);
    await settle(fixture);
    expect(FakeChart.created.length).toBe(1);
    const created = FakeChart.created[0];
    expect(created.canvas).toBe(host.querySelector('canvas'));
    expect(created.config.type).toBe('bar');
    expect((created.data as { labels: string[] }).labels).toEqual(['Gen']);
  });

  it('updates the same chart with new data, and replaces it when the type changes', async () => {
    const { fixture } = chart(bars);
    await settle(fixture);
    fixture.componentRef.setInput('labels', ['Feb']);
    await settle(fixture);
    expect(FakeChart.created.length).toBe(1);
    expect(FakeChart.created[0].updates).toBe(1);
    expect((FakeChart.created[0].data as { labels: string[] }).labels).toEqual(['Feb']);

    fixture.componentRef.setInput('type', 'pie');
    await settle(fixture);
    expect(FakeChart.created.length).toBe(2);
    expect(FakeChart.created[0].destroyed).toBe(true);
    expect(FakeChart.created[1].config.type).toBe('pie');
  });

  it('destroys the chart with the component, and creates none if destroyed while loading', async () => {
    const first = chart(bars);
    await settle(first.fixture);
    first.fixture.destroy();
    expect(FakeChart.created[0].destroyed).toBe(true);

    let release!: (c: FmcChartConstructor) => void;
    loader = () => new Promise((r) => (release = r));
    const second = chart(bars);
    await second.fixture.whenStable();
    second.fixture.destroy();
    release(fake);
    await new Promise((r) => setTimeout(r));
    expect(FakeChart.created.length).toBe(1);
  });

  it('keeps only the latest of two draws started while Chart.js was loading', async () => {
    const releases: ((c: FmcChartConstructor) => void)[] = [];
    loader = () => new Promise((r) => releases.push(r));
    const { fixture } = chart(bars);
    await fixture.whenStable();
    fixture.componentRef.setInput('labels', ['Mar']);
    await fixture.whenStable();
    releases.forEach((r) => r(fake));
    await new Promise((r) => setTimeout(r));
    expect(FakeChart.created.length).toBe(1);
    expect((FakeChart.created[0].data as { labels: string[] }).labels).toEqual(['Mar']);
  });

  it('logs a failed load without data and keeps the table', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loader = () => Promise.reject(new Error('chunk missing'));
    const { fixture, host } = chart(bars);
    await settle(fixture);
    expect(error).toHaveBeenCalledWith('fmc-chart: the chart could not be drawn');
    expect(FakeChart.created.length).toBe(0);
    expect(host.querySelector('.fmc-sr-only table')).not.toBeNull();
  });

  it('shows label, value, icon and hint in a card', () => {
    const fixture = TestBed.createComponent(FmcStatCard);
    fixture.componentRef.setInput('label', 'Ore del mese');
    fixture.componentRef.setInput('value', '12:30');
    fixture.componentRef.setInput('icon', 'bi bi-clock');
    fixture.componentRef.setInput('hint', 'su 20:00');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.fmc-stat-label')?.textContent).toBe('Ore del mese');
    expect(host.querySelector('.fmc-stat-value')?.textContent).toBe('12:30');
    expect(host.querySelector('.fmc-stat-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('.fmc-stat-hint')?.textContent).toBe('su 20:00');
    expect(host.querySelector('.card.fmc-stat-panel > .card-body > .fmc-stat')).not.toBeNull();
  });
});
