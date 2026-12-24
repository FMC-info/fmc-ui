import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { chooseOption, setDateField } from '@fmc/ui/testing';
import { FmcCrudPage } from './crud-page';
import type { FmcCrudConfig } from './crud-types';

// The two optional looks of the filter bar: closed behind a button, and widths on a grid

interface Row {
  id: number;
  name: string;
}

const PLAIN: FmcCrudConfig<Row> = {
  title: 'Jobs',
  path: 'jobs/',
  singular: 'job',
  columns: [{ key: 'name', label: 'Name' }],
  filters: [
    { key: 'search', label: 'Search' },
    { key: 'status', label: 'Status', type: 'select', options: [{ value: 'late', label: 'Late' }] },
    { key: 'date_from', keyTo: 'date_to', label: 'When', type: 'date-range' },
  ],
};

const COLLAPSIBLE: FmcCrudConfig<Row> = { ...PLAIN, collapsibleFilters: true };

describe('@fmc/ui/crud, the filter bar', () => {
  let fixture: ComponentFixture<FmcCrudPage<Row>>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const q = <E extends Element = HTMLElement>(selector: string) =>
    root.querySelector(selector) as E;
  const qa = <E extends Element = HTMLElement>(selector: string) =>
    Array.from(root.querySelectorAll(selector)) as E[];
  const clean = (node: Element | null | undefined) =>
    (node?.textContent ?? '').replace(/\s+/g, ' ').trim();

  const panel = () => q('.fmc-crud-filters');
  const toggle = () => q<HTMLButtonElement>('.fmc-crud-filters-toggle');
  const badge = () => q('.fmc-crud-filters-toggle .badge');
  const announced = () => clean(q('.fmc-crud-filters-bar [role="status"]'));
  const reset = () => q<HTMLButtonElement>('.fmc-crud-reset-button');
  const status = () => q<HTMLElement>('.fmc-crud-filters [role="combobox"]');

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  const isList = (r: { method: string; url: string }) =>
    r.method === 'GET' && r.url === 'api/jobs/';
  async function answer(): Promise<TestRequest> {
    const request = http.expectOne(isList);
    request.flush({ count: 0, results: [] });
    await settle();
    return request;
  }

  async function open(
    config: FmcCrudConfig<Row>,
    initialFilters: Record<string, string> | null = null,
  ): Promise<void> {
    fixture = TestBed.createComponent(FmcCrudPage<Row>);
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('initialFilters', initialFilters);
    root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    await settle();
    await answer();
  }

  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    root.remove();
  });

  it('stays as it was without the options: always open, «Reset» inside, no grid', async () => {
    await open(PLAIN);
    expect(toggle()).toBeNull();
    expect(q('.fmc-crud-filters-bar')).toBeNull();
    expect(panel().hasAttribute('hidden')).toBe(false);
    expect(panel().classList).not.toContain('fmc-crud-filters-grid');
    expect(panel().contains(reset())).toBe(true);
    expect(q('.fmc-crud-filter-gap')).toBeNull();
    expect(q('.fmc-crud-filter').style.getPropertyValue('--fmc-span')).toBe('');
  });

  describe('collapsible', () => {
    it('starts closed, the button says which panel it opens, «Reset» beside it', async () => {
      await open(COLLAPSIBLE);
      expect(toggle().getAttribute('type')).toBe('button');
      expect(toggle().getAttribute('aria-expanded')).toBe('false');
      expect(toggle().getAttribute('aria-controls')).toBe(panel().id);
      expect(panel().id).not.toBe('');
      expect(panel().hasAttribute('hidden')).toBe(true);
      expect(toggle().getAttribute('aria-description')).toBeTruthy();
      expect(panel().contains(reset())).toBe(false);
      expect(q('.fmc-crud-filters-bar').contains(reset())).toBe(true);
      expect(reset().disabled).toBe(true);
      expect(qa('.fmc-crud-reset-button')).toHaveLength(1);

      await click(toggle());
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
      expect(panel().hasAttribute('hidden')).toBe(false);
      await click(toggle());
      expect(panel().hasAttribute('hidden')).toBe(true);
    });

    it('says and announces how many filters are set, a range as one', async () => {
      await open(COLLAPSIBLE);
      expect(badge()).toBeNull();
      expect(announced()).toBe('Active filters: 0');
      await click(toggle());
      chooseOption(status(), 'Late');
      await settle();
      await answer();
      expect(clean(badge())).toBe('1');
      expect(badge().getAttribute('aria-hidden')).toBe('true');
      expect(clean(q('.fmc-crud-filters-toggle .sr-only'))).toBe('Active filters: 1');
      expect(announced()).toBe('Active filters: 1');

      const range = q('fmc-date-range-field');
      setDateField(range, '2026-12-01', 'from');
      await settle();
      await answer();
      setDateField(range, '2026-12-02', 'to');
      await settle();
      await answer();
      expect(clean(badge())).toBe('2');

      // Closed, «Reset» still empties them, and the focus does not get lost in a hidden panel
      await click(toggle());
      await click(reset());
      await answer();
      expect(badge()).toBeNull();
      expect(announced()).toBe('Active filters: 0');
      expect(document.activeElement).toBe(toggle());
    });

    it('gives the focus to the first filter after «Reset» when open', async () => {
      await open(COLLAPSIBLE);
      await click(toggle());
      chooseOption(status(), 'Late');
      await settle();
      await answer();
      await click(reset());
      await answer();
      expect(panel().contains(document.activeElement)).toBe(true);
    });

    it('counts the starting filters of the configuration, without opening for them', async () => {
      await open({ ...COLLAPSIBLE, defaultFilters: { status: 'late' } });
      expect(clean(badge())).toBe('1');
      expect(panel().hasAttribute('hidden')).toBe(true);
    });

    it('opens by itself when the address brings a filter, not for what it rejects', async () => {
      await open(COLLAPSIBLE, { status: 'late' });
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
      expect(panel().hasAttribute('hidden')).toBe(false);
      expect(clean(badge())).toBe('1');
      fixture.destroy();
      root.remove();

      await open(COLLAPSIBLE, { status: 'nope', utm_source: 'x' });
      expect(panel().hasAttribute('hidden')).toBe(true);
    });

    it('opens when the address changes to a filtered one, not for the same one again', async () => {
      await open(COLLAPSIBLE);
      fixture.componentRef.setInput('initialFilters', { search: 'ros' });
      await settle();
      await answer();
      expect(panel().hasAttribute('hidden')).toBe(false);
      await click(toggle());
      fixture.componentRef.setInput('initialFilters', { search: 'ros' });
      await settle();
      expect(panel().hasAttribute('hidden')).toBe(true);
    });
  });

  describe('widths', () => {
    const GRID: FmcCrudConfig<Row> = {
      ...PLAIN,
      filters: [
        { key: 'search', label: 'Search', span: 4 },
        {
          key: 'date_from',
          keyTo: 'date_to',
          label: 'When',
          type: 'date-range',
          span: 6,
          offset: 2,
        },
        { key: 'status', label: 'Status', type: 'select', options: [] },
      ],
    };

    it('lays the bar on a grid, each filter with its columns, three without', async () => {
      await open(GRID);
      expect(panel().classList).toContain('fmc-crud-filters-grid');
      expect(
        qa('.fmc-crud-filter').map((filter) => filter.style.getPropertyValue('--fmc-span')),
      ).toEqual(['4', '6', '3']);
    });

    it('leaves the empty columns before a filter with a silent element', async () => {
      await open(GRID);
      const gaps = qa('.fmc-crud-filter-gap');
      expect(gaps).toHaveLength(1);
      expect(gaps[0].getAttribute('aria-hidden')).toBe('true');
      expect(gaps[0].style.getPropertyValue('--fmc-span')).toBe('2');
      expect(gaps[0].nextElementSibling).toBe(q('fmc-date-range-field'));
    });
  });
});
