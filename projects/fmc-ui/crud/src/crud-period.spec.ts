import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import {
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
  type ComponentFixture,
} from '@angular/core/testing';
import { FMC_PERIOD_DEBOUNCE_MS } from '@fmc/ui/period';
import { FmcPeriodMemory } from '@fmc/ui/period-memory';
import { FMC_TODAY } from '@fmc/ui/texts';
import { fmcFiltersFromParams } from './crud-initial';
import { fmcActiveFilters, fmcListErrorText } from './crud-logic';
import { FmcCrudPage } from './crud-page';
import type { FmcCrudConfig, FmcCrudFilter } from './crud-types';

interface Row {
  id: number;
  name: string;
}

const PERIOD: FmcCrudFilter = {
  key: 'month',
  yearKey: 'year',
  label: 'Visit period',
  type: 'period',
  modes: ['month', 'year', 'all'],
  startMode: 'year',
};

const CONFIG: FmcCrudConfig<Row> = {
  title: 'Archive',
  path: 'archive/',
  singular: 'activity',
  columns: [{ key: 'name', label: 'Name' }],
  filters: [PERIOD, { key: 'status', label: 'Status' }],
};

describe('@fmc/ui/crud, the period filter', () => {
  let fixture: ComponentFixture<FmcCrudPage<Row>>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const q = <E extends Element = HTMLButtonElement>(selector: string) =>
    root.querySelector<E>(selector)!;
  const reset = () => q('.fmc-crud-reset-button');
  const shown = () => q('.fmc-period-current')?.textContent?.trim() ?? null;
  const mode = (label: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('fmc-segmented button')).find(
      (button) => button.textContent!.trim() === label,
    )!;
  const memory = () => TestBed.inject(FmcPeriodMemory);

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  const isList = (r: { method: string; url: string }) =>
    r.method === 'GET' && r.url === 'api/archive/';
  const query = (request: TestRequest) =>
    Object.fromEntries(
      request.request.params.keys().map((key) => [key, request.request.params.get(key)]),
    );
  async function sent(): Promise<Record<string, unknown>> {
    const request = http.expectOne(isList);
    const params = query(request);
    request.flush({ count: 0, results: [] });
    await settle();
    return params;
  }

  async function click(element: HTMLElement): Promise<void> {
    element.click();
    await settle();
  }

  async function open(initialFilters: unknown = null, config = CONFIG): Promise<void> {
    fixture = TestBed.createComponent(FmcCrudPage<Row>);
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('initialFilters', initialFilters);
    root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    await settle();
  }

  let today: string;

  function configure(deferBlockBehavior = DeferBlockBehavior.Playthrough): void {
    TestBed.configureTestingModule({
      deferBlockBehavior,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: FMC_TODAY, useValue: () => today },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  beforeEach(() => {
    sessionStorage.clear();
    today = '2026-12-26';
    configure();
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
    root.remove();
  });

  it('opens with `startMode` of today, with «Reset» off and nothing remembered', async () => {
    await open();
    expect(await sent()).toEqual({ year: '2026' });
    expect(shown()).toBe('2026');
    expect(q<HTMLElement>('fmc-period-picker').getAttribute('aria-label')).toBe('Visit period');
    expect(reset().disabled).toBe(true);
    expect(memory().remembered()).toBeNull();
  });

  it('opens with the remembered period', async () => {
    memory().set({ mode: 'month', year: 2025, month: 4 });
    await open();
    expect(await sent()).toEqual({ year: '2025', month: '4' });
    expect(reset().disabled).toBe(false);
  });

  it('asks once for the last period of many clicks, and remembers it', async () => {
    await open();
    await sent();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (let i = 0; i < 3; i++) await click(q('.fmc-period-previous'));
    http.expectNone(isList);
    expect(memory().remembered()).toEqual({ mode: 'year', year: 2023, month: 12 });
    await vi.advanceTimersByTimeAsync(FMC_PERIOD_DEBOUNCE_MS);
    await settle();
    expect(await sent()).toEqual({ year: '2023' });
  });

  it('asks without a period with «All», which is not remembered', async () => {
    await open();
    await sent();
    await click(mode('All'));
    expect(await sent()).toEqual({});
    expect(memory().remembered()).toBeNull();
    await click(mode('Month'));
    expect(await sent()).toEqual({ year: '2026', month: '12' });
  });

  it('goes back to the start with «Reset», and leaves the remembered mode as it is', async () => {
    await open();
    await sent();
    await click(mode('Month'));
    await sent();
    await click(reset());
    expect(await sent()).toEqual({ year: '2026' });
    expect(shown()).toBe('2026');
    expect(memory().remembered()).toEqual({ mode: 'month', year: 2026, month: 12 });
    expect(reset().disabled).toBe(true);
  });

  it('keeps the other pages in their mode after the «Reset» of a page that starts in «year»', async () => {
    const byMonth: FmcCrudConfig<Row> = { ...CONFIG, filters: [{ ...PERIOD, startMode: 'month' }] };
    memory().set({ mode: 'month', year: 2025, month: 4 });
    await open();
    await sent();
    await click(reset());
    expect(await sent()).toEqual({ year: '2026' });
    fixture.destroy();
    root.remove();
    await open(null, byMonth);
    expect(await sent()).toEqual({ year: '2026', month: '12' });
    expect(mode('Month').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the label of the filter above the picker, or the default name without one', async () => {
    await open();
    await sent();
    const label = () => q<HTMLElement>('.fmc-crud-filter-period > .fmc-field-label');
    expect(label().textContent!.trim()).toBe('Visit period');
    // Seen only: the group of the picker already has the name
    expect(label().getAttribute('aria-hidden')).toBe('true');
    fixture.componentRef.setInput('config', {
      ...CONFIG,
      filters: [{ ...PERIOD, label: '' }],
    });
    // The same parameters: the list is not asked again
    await settle();
    expect(label().textContent!.trim()).toBe('Period');
    expect(q<HTMLElement>('fmc-period-picker').getAttribute('aria-label')).toBe('Period');
  });

  it('gives the focus back to the first control of a bar with the period alone', async () => {
    await open(null, { ...CONFIG, filters: [PERIOD] });
    await sent();
    await click(mode('Month'));
    await sent();
    await click(reset());
    await sent();
    expect(document.activeElement).toBe(mode('Month'));
  });

  it('drops a period not yet asked when «Reset» is pressed', async () => {
    await open();
    await sent();
    await click(mode('Month'));
    await sent();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await click(q('.fmc-period-next'));
    await click(reset());
    await vi.advanceTimersByTimeAsync(FMC_PERIOD_DEBOUNCE_MS);
    await settle();
    expect(await sent()).toEqual({ year: '2026' });
  });

  it('takes the period of the address, and remembers it', async () => {
    memory().set({ mode: 'month', year: 2025, month: 4 });
    await open({ month: '0', year: '2024' });
    expect(await sent()).toEqual({ year: '2024' });
    expect(memory().remembered()).toEqual({ mode: 'year', year: 2024, month: 4 });
  });

  it('takes no period when the address filters by something else and «All» is there', async () => {
    memory().set({ mode: 'month', year: 2025, month: 4 });
    await open({ status: 'late' });
    expect(await sent()).toEqual({ status: 'late' });
    expect(memory().remembered()?.month).toBe(4);
    expect(mode('All').getAttribute('aria-pressed')).toBe('true');
  });

  it('gives a list of months the month of a remembered year, keeping the mode', async () => {
    memory().set({ mode: 'year', year: 2025, month: 4 });
    const filters: FmcCrudFilter[] = [{ ...PERIOD, modes: ['month'], startMode: 'month' }];
    await open(null, { ...CONFIG, filters });
    expect(await sent()).toEqual({ year: '2025', month: '4' });
    expect(memory().remembered()?.mode).toBe('year');
    await click(reset().disabled ? q('.fmc-period-today') : reset());
    await sent();
    expect(memory().remembered()).toEqual({ mode: 'year', year: 2026, month: 12 });
  });

  const MONTHS: FmcCrudConfig<Row> = {
    ...CONFIG,
    filters: [{ ...PERIOD, modes: ['month'], startMode: 'month' }],
  };

  it('keeps the remembered year with a month in the address of a list of months', async () => {
    memory().set({ mode: 'year', year: 2025, month: 4 });
    await open({ year: '2024', month: '3' }, MONTHS);
    expect(await sent()).toEqual({ year: '2024', month: '3' });
    expect(memory().remembered()).toEqual({ mode: 'year', year: 2024, month: 3 });
  });

  it('keeps the remembered month with a year in the address of a list of months', async () => {
    memory().set({ mode: 'month', year: 2025, month: 4 });
    await open({ year: '2024' }, MONTHS);
    expect(await sent()).toEqual({ year: '2024', month: '4' });
    expect(memory().remembered()).toEqual({ mode: 'month', year: 2024, month: 4 });
  });

  it('writes nothing in the memory with «Reset» when nobody has chosen a period', async () => {
    await open({ status: 'late' });
    await sent();
    await click(reset());
    expect(await sent()).toEqual({ year: '2026' });
    expect(memory().remembered()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  const UNTIL_NOW: FmcCrudConfig<Row> = {
    ...CONFIG,
    filters: [{ ...PERIOD, years: { min: 2024, max: 2026 } }],
  };

  it('opens with the nearest allowed period for a remembered one outside `years`', async () => {
    memory().set({ mode: 'month', year: 2027, month: 4 });
    await open(null, UNTIL_NOW);
    expect(await sent()).toEqual({ year: '2026', month: '12' });
    expect(memory().remembered()).toEqual({ mode: 'month', year: 2027, month: 4 });
  });

  it('keeps a period of the address outside `years` shown and asked', async () => {
    await open({ year: '2030', month: '2' }, UNTIL_NOW);
    expect(await sent()).toEqual({ year: '2030', month: '2' });
    expect(shown()).toContain('2030');
    expect(memory().remembered()).toEqual({ mode: 'month', year: 2030, month: 2 });
  });

  it('starts in the nearest allowed period when the current year is not one', async () => {
    const filters: FmcCrudFilter[] = [{ ...PERIOD, years: [2021, 2022] }];
    await open(null, { ...CONFIG, filters });
    expect(await sent()).toEqual({ year: '2022' });
    expect(reset().disabled).toBe(true);
  });

  it('takes a month that is none as an address with no period', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await open({ year: '2025', month: '13' });
    expect(await sent()).toEqual({ year: '2026' });
    expect(memory().remembered()).toBeNull();
    expect(warn.mock.calls[0][0]).toContain('month, year');
    warn.mockRestore();
  });

  it('follows «today» for «Reset» in a tab left open over the new year', async () => {
    await open();
    await sent();
    expect(reset().disabled).toBe(true);
    today = '2027-01-02';
    // Any new render reads today again; this one asks nothing
    fixture.componentRef.setInput('externalFilters', {});
    await settle();
    expect(reset().disabled).toBe(false);
    await click(reset());
    expect(await sent()).toEqual({ year: '2027' });
  });

  it('keeps the room of the picker until its code arrives', async () => {
    TestBed.resetTestingModule();
    configure(DeferBlockBehavior.Manual);
    await open();
    await sent();
    expect(q<HTMLElement>('.fmc-crud-filter-placeholder').getAttribute('aria-hidden')).toBe('true');
    expect(q('fmc-period-picker')).toBeNull();
  });

  it('says the period filter did not load, and «Reset» still works without it', async () => {
    TestBed.resetTestingModule();
    configure(DeferBlockBehavior.Manual);
    memory().set({ mode: 'month', year: 2025, month: 4 });
    await open(null, { ...CONFIG, filters: [PERIOD] });
    await sent();
    const [picker] = await fixture.getDeferBlocks();
    await picker.render(DeferBlockState.Error);
    await settle();
    expect(q<HTMLElement>('.fmc-crud-filter-period [role="alert"]').textContent!.trim()).toBe(
      'The period filter could not be loaded. Reload the page.',
    );
    await click(reset());
    expect(await sent()).toEqual({ year: '2026' });
    // No control of the bar to take the focus: it goes to «New»
    expect(document.activeElement).toBe(q('.fmc-crud-new'));
  });

  it('has no period in an embedded list', async () => {
    memory().set({ mode: 'year', year: 2025, month: 4 });
    await open(null, { ...CONFIG, embedded: true });
    expect(await sent()).toEqual({});
  });

  it('reads both parameters from the address, and counts them as one filter', () => {
    expect(fmcFiltersFromParams({ month: '3', year: '2025', other: 'x' }, CONFIG.filters)).toEqual({
      month: '3',
      year: '2025',
    });
    expect(fmcActiveFilters([PERIOD], { month: '3', year: '2025' })).toBe(1);
    expect(fmcActiveFilters([PERIOD], { month: '', year: '2025' })).toBe(1);
    expect(fmcActiveFilters([PERIOD], { month: '', year: '' })).toBe(0);
    expect(fmcListErrorText({ status: 400, error: { year: ['Too old.'] } }, [PERIOD], 'x')).toBe(
      'Visit period: Too old.',
    );
  });

  it('ignores a month with no year and a value that is none', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await open({ month: '13', year: '25' });
    expect(await sent()).toEqual({ year: '2026' });
    fixture.componentRef.setInput('initialFilters', { month: '3' });
    await settle();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[1][0]).toContain('month');
    warn.mockRestore();
  });
});
