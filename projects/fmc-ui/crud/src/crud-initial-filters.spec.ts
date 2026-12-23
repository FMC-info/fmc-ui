import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { Component, computed, input } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { FmcStatCard, provideFmcStatLinks } from '@fmc/ui/dashboard';
import { setDateField } from '@fmc/ui/testing';
import { fmcFiltersFromParams } from './crud-initial';
import { FmcCrudPage } from './crud-page';
import type { FmcCrudConfig } from './crud-types';

interface Row {
  id: number;
  name: string;
}

const CONFIG: FmcCrudConfig<Row> = {
  title: 'Jobs',
  path: 'jobs/',
  singular: 'job',
  paginated: true,
  pageSize: 25,
  columns: [{ key: 'name', label: 'Name' }],
  defaultFilters: { status: 'open' },
  filters: [
    { key: 'search', label: 'Search' },
    {
      key: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { value: 'open', label: 'Open' },
        { value: 'late', label: 'Late' },
      ],
    },
    { key: 'customer', label: 'Customer', type: 'select', optionsPath: 'customers/' },
    { key: 'day', label: 'Day', type: 'date' },
    { key: 'date_from', keyTo: 'date_to', label: 'When', type: 'date-range' },
    { key: 'at_from', keyTo: 'at_to', label: 'At', type: 'datetime-range' },
  ],
};

describe('@fmc/ui/crud, FmcCrudPage opened with initialFilters (U42)', () => {
  let fixture: ComponentFixture<FmcCrudPage<Row>>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const q = <E extends Element = HTMLElement>(selector: string) =>
    root.querySelector(selector) as E;
  const resetButton = () => q<HTMLButtonElement>('.fmc-crud-reset-button');
  const searchInput = () => q<HTMLInputElement>('.fmc-crud-filters input[type="text"]');
  const combobox = (index: number) =>
    root.querySelectorAll('.fmc-crud-filters [role="combobox"]')[index] as HTMLElement;
  const dates = () =>
    Array.from(root.querySelectorAll<HTMLInputElement>('.fmc-crud-filters input.fmc-date-input'));

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  const isList = (r: { method: string; url: string }) =>
    r.method === 'GET' && r.url === 'api/jobs/';
  const query = (request: TestRequest) => {
    const params = Object.fromEntries(
      request.request.params.keys().map((key) => [key, request.request.params.get(key)]),
    );
    delete params['page'];
    delete params['page_size'];
    return params;
  };
  /** The one list request there is, answered; its filters. */
  async function sent(): Promise<Record<string, unknown>> {
    const request = http.expectOne(isList);
    const params = query(request);
    request.flush({ count: 0, results: [] });
    await settle();
    return params;
  }
  const nothingSent = () => http.expectNone(isList);

  async function open(initialFilters: unknown, config = CONFIG): Promise<void> {
    fixture = TestBed.createComponent(FmcCrudPage<Row>);
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('initialFilters', initialFilters);
    root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    await settle();
  }

  async function change(initialFilters: unknown): Promise<void> {
    fixture.componentRef.setInput('initialFilters', initialFilters);
    await settle();
  }

  const customers = async () => {
    http.expectOne((r) => r.url === 'api/customers/').flush({ count: 1, results: [{ id: 5 }] });
    await settle();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      // The choices of the customer filter are asked at every opening: not what is tested here
      http.match((r) => r.url === 'api/customers/');
      http.verify();
    } finally {
      root?.remove();
      vi.restoreAllMocks();
      TestBed.resetTestingModule();
    }
  });

  it('asks the list once, already filtered, in place of the default filters', async () => {
    await open({ search: 'roof', date_from: '2026-03-01', date_to: '2026-03-31' });
    // status of defaultFilters is not there: the card counted without it
    expect(await sent()).toEqual({
      search: 'roof',
      date_from: '2026-03-01',
      date_to: '2026-03-31',
    });
    nothingSent();
    expect(searchInput().value).toBe('roof');
    // jsdom has no locale here: the dates are written the American way
    expect(dates().map((d) => d.value)).toEqual(['', '03/01/2026', '03/31/2026', '', '']);
    expect(combobox(0).textContent?.trim()).toBe('All');
    expect(resetButton().disabled).toBe(false);
  });

  it('opens with the default filters when nothing is given', async () => {
    for (const nothing of [undefined, null, {}, { status: '', search: undefined }]) {
      await open(nothing);
      expect(await sent()).toEqual({ status: 'open' });
      expect(resetButton().disabled).toBe(true);
      root.remove();
    }
  });

  it('goes back to the default filters with Reset', async () => {
    await open({ status: 'late', date_from: '2026-03-01' });
    expect(await sent()).toEqual({ status: 'late', date_from: '2026-03-01' });
    expect(combobox(0).textContent?.trim()).toBe('Late');
    resetButton().click();
    await settle();
    expect(await sent()).toEqual({ status: 'open' });
    expect(combobox(0).textContent?.trim()).toBe('Open');
    expect(resetButton().disabled).toBe(true);
    // Given the same again, as by a new object at every check, it does not come back
    await change({ status: 'late', date_from: '2026-03-01' });
    nothingSent();
  });

  it('leaves Reset off when the given filters are the default ones', async () => {
    await open({ status: 'open' });
    expect(await sent()).toEqual({ status: 'open' });
    expect(resetButton().disabled).toBe(true);
  });

  it('never sends a name that is not a filter, and says it in development', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await open({ search: 'a', page: '9', ordering: 'id', owner: 'x', constructor: 'y' });
    const request = http.expectOne(isList);
    expect(query(request)).toEqual({ search: 'a' });
    expect(request.request.params.get('page')).toBe('1');
    request.flush({ count: 0, results: [] });
    await settle();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('page, ordering, owner, constructor');
  });

  it('drops what could not have been written by hand', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await open({
      status: 'closed',
      day: '2026-02-30',
      date_from: '03/01/2026',
      date_to: '2026-03-31',
      at_from: '2026-03-01 08:30',
      at_to: '2026-03-01T25:00',
      search: { toString: 'no' },
    });
    expect(await sent()).toEqual({ date_to: '2026-03-31' });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('status, day, date_from, at_from, at_to, search');
  });

  it('drops both ends of a range that is the wrong way round', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await open({ date_from: '2026-04-01', date_to: '2026-03-01', search: 'a' });
    expect(await sent()).toEqual({ search: 'a' });
  });

  it('takes the last of repeated values, numbers and booleans, and the time of a range', async () => {
    await open({ search: ['old', 'new', ''], at_from: '2026-03-01T08:30', customer: 5 });
    expect(await sent()).toEqual({
      search: 'new',
      at_from: '2026-03-01T08:30',
      customer: '5',
    });
  });

  it('shows the choice of a select once the choices arrive, with one request', async () => {
    await open({ customer: '5' });
    expect(await sent()).toEqual({ customer: '5' });
    await customers();
    expect(combobox(1).textContent?.trim()).toBe('5');
    nothingSent();
    expect(resetButton().disabled).toBe(false);
  });

  it('applies the filters again when they change with the page open', async () => {
    await open({ status: 'late' });
    await sent();
    // The same content in a new object asks nothing and keeps what was typed
    searchInput().value = 'roof';
    searchInput().dispatchEvent(new Event('input', { bubbles: true }));
    await change({ status: 'late' });
    expect(searchInput().value).toBe('roof');
    // A second card: its filters take the place of all the others, typed text too
    await change({ date_from: '2026-05-01' });
    expect(await sent()).toEqual({ date_from: '2026-05-01' });
    expect(searchInput().value).toBe('');
    expect(combobox(0).textContent?.trim()).toBe('All');
    // Back to the address with no query
    await change({});
    expect(await sent()).toEqual({ status: 'open' });
    // The pause of the typed text ends on the new values: nothing more to ask
    await new Promise((resolve) => setTimeout(resolve, 450));
    await settle();
    nothingSent();
  });

  it('takes a day alone or with seconds for a filter with the time', async () => {
    await open({ at_from: '2026-03-05', at_to: '2026-03-05' });
    expect(await sent()).toEqual({ at_from: '2026-03-05T00:00', at_to: '2026-03-05T23:59' });
    await change({ at_from: '2026-03-05T10:15:30', at_to: '2026-03-06T11:00:00.123' });
    expect(await sent()).toEqual({ at_from: '2026-03-05T10:15', at_to: '2026-03-06T11:00' });
  });

  it('empties a half written date when the filters change', async () => {
    await open({ status: 'late' });
    await sent();
    setDateField(dates()[0], '5/3');
    await settle();
    await change({ search: 'a' });
    await sent();
    expect(dates()[0].value).toBe('');
  });
});

describe('@fmc/ui/crud, fmcFiltersFromParams', () => {
  const filters = CONFIG.filters!;

  it('reads the declared filters from the query params, both keys of a range', () => {
    const params = {
      search: 'a',
      status: ['open', 'late'],
      date_from: '2026-03-01',
      date_to: '2026-03-31',
      at_to: '',
      utm_source: 'mail',
      page: '3',
    };
    expect(fmcFiltersFromParams(params, filters)).toEqual({
      search: 'a',
      status: 'late',
      date_from: '2026-03-01',
      date_to: '2026-03-31',
    });
  });

  it('gives nothing without params or without filters', () => {
    expect(fmcFiltersFromParams(undefined, filters)).toEqual({});
    expect(fmcFiltersFromParams({ search: 'a' }, undefined)).toEqual({});
  });
});

@Component({
  imports: [FmcStatCard],
  template: `<fmc-stat-card label="Late jobs" [value]="3" path="/jobs" [filters]="filters" />`,
})
class Dashboard {
  readonly filters = { status: 'late', date_from: '2026-03-01' };
}

@Component({
  imports: [FmcCrudPage],
  template: `<fmc-crud-page [config]="config" [initialFilters]="filters()" />`,
})
class Jobs {
  readonly status = input<string>();
  readonly date_from = input<string>();
  protected readonly config = CONFIG;
  protected readonly filters = computed(() => ({
    status: this.status(),
    date_from: this.date_from(),
  }));
}

describe('from a card of the dashboard to the filtered list (U42)', () => {
  it('opens the list with one request, filtered as the card says', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: '', component: Dashboard },
            { path: 'jobs', component: Jobs },
          ],
          withComponentInputBinding(),
        ),
        provideFmcStatLinks(Router),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create('/');
    const link = harness.routeNativeElement!.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/jobs?status=late&date_from=2026-03-01');
    await harness.fixture.whenStable();
    link.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const requests = http.match((r) => r.url === 'api/jobs/');
    expect(requests).toHaveLength(1);
    expect(requests[0].request.params.get('status')).toBe('late');
    expect(requests[0].request.params.get('date_from')).toBe('2026-03-01');
    TestBed.resetTestingModule();
  });
});
