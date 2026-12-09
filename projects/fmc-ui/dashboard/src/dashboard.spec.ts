import { TestBed } from '@angular/core/testing';
import { FmcChart } from './chart';
import { FmcStatCard } from './stat-card';

// Chart.js disegna su canvas, che jsdom non ha: qui si provano dati, opzioni e tabella accessibile.
describe('@fmc/ui/dashboard', () => {
  beforeEach(() => {
    document.documentElement.style.setProperty('--brand-chart-1', 'rgb(1, 1, 1)');
    document.documentElement.style.setProperty('--brand-chart-2', 'rgb(2, 2, 2)');
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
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
  });
});
