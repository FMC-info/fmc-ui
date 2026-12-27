import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { chooseOption, optionLabels, setDateField } from '@fmc/ui/testing';
import { FmcLogsPage } from './logs-page';
import type { FmcLogChoices, FmcLogRow, FmcLogsConfig } from './logs-types';

const CHOICES: FmcLogChoices = {
  domains: [{ value: 'REG', label: 'Registry' }],
  objects: [{ value: 'CL', label: 'Customers' }],
  severities: [{ value: 'W', label: 'Warning' }],
  entities: [{ value: 'registry.Customer', label: 'Customer' }],
  users: [{ value: 7, label: 'anna' }],
};

const row = (id: number, over: Partial<FmcLogRow> = {}): FmcLogRow => ({
  id,
  code: 'REGCL02I',
  domain: 'REG',
  domain_display: 'Registry',
  object_code: 'CL',
  object_display: 'Customers',
  severity: 'I',
  severity_display: 'Information',
  entity: 'registry.Customer',
  entity_display: 'Customer',
  object_id: '12',
  record_name: 'Alpha',
  action: 'update',
  summary: 'UPDATE | Alpha',
  message: 'Customer Alpha changed',
  author_kind: 'user',
  author_display: 'anna',
  created_by: 7,
  created_by_name: 'anna',
  created_at: '2026-12-09T10:30:00',
  detail: { action: 'update', changes: [{ field: 'city', label: 'City', old: 'a', new: 'b' }] },
  ...over,
});

/** A row as fmc-django 0.7.x sends it: the old names, none of the fields of 0.8.0. */
const OLD_ROW: FmcLogRow = {
  id: 3,
  code: 'REGDB03I',
  service: 'REG',
  subsystem: 'DB',
  type: 'W',
  type_display: 'Warning',
  entity: 'registry.Customer',
  object_id: '4',
  action: 'delete',
  summary: 'DELETE | Customer #4',
  message: 'Customer #4 deleted',
  created_by: null,
  created_by_name: '',
  created_at: '2025-01-02T08:00:00',
  detail: { action: 'delete', data: { id: 4, created_at: '2025-01-01' } },
};

describe('@fmc/ui/log, FmcLogsPage', () => {
  let fixture: ComponentFixture<FmcLogsPage>;
  let http: HttpTestingController;

  const root = () => fixture.nativeElement as HTMLElement;
  const q = <E extends Element = HTMLElement>(selector: string) =>
    root().querySelector(selector) as E;
  const qa = <E extends Element = HTMLElement>(selector: string) =>
    Array.from(root().querySelectorAll(selector)) as E[];
  const clean = (node: Element | null | undefined) =>
    (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  async function create(
    config: FmcLogsConfig = { path: 'system/logs/' },
    initialFilters: Record<string, string> | null = null,
  ): Promise<void> {
    fixture = TestBed.createComponent(FmcLogsPage);
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('initialFilters', initialFilters);
    document.body.appendChild(root());
    await settle();
  }

  const isChoices = (url: string) => url === 'api/system/logs/choices/';
  const choicesRequest = () => http.expectOne((r) => r.method === 'GET' && isChoices(r.url));
  const listRequest = (): TestRequest =>
    http.expectOne((r) => r.method === 'GET' && r.url === 'api/system/logs/');
  const params = (request: TestRequest) =>
    Object.fromEntries(
      request.request.params.keys().map((k) => [k, request.request.params.get(k)]),
    );
  /** The parameters of the next list, without the pagination; answers it. */
  async function sent(rows: FmcLogRow[] = []): Promise<Record<string, string | null>> {
    await settle();
    const request = listRequest();
    const out = params(request);
    delete out['page'];
    delete out['page_size'];
    request.flush({ count: rows.length, results: rows });
    await settle();
    return out;
  }

  async function open(
    rows: FmcLogRow[] = [row(1)],
    config?: FmcLogsConfig,
    initialFilters: Record<string, string> | null = null,
  ): Promise<Record<string, string | null>> {
    await create(config, initialFilters);
    choicesRequest().flush(CHOICES);
    return sent(rows);
  }

  const filter = (label: string) =>
    qa('.fmc-crud-filter').find((field) => clean(field.querySelector('label')) === label)!;
  const select = (label: string) => filter(label).querySelector<HTMLElement>('[role="combobox"]')!;
  const bodyRows = () => qa('tbody tr.fmc-table-row');
  const cell = (index: number, label: string) =>
    clean(bodyRows()[index].querySelector(`td[data-label="${label}"]`));
  const typeInto = async (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(450);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    root().remove();
  });

  it('asks choices/ once for all the filters, and only then the list, read only', async () => {
    await create();
    http.expectNone((r) => r.url === 'api/system/logs/');
    choicesRequest().flush(CHOICES);
    await settle();
    listRequest().flush({ count: 1, results: [row(1)] });
    await settle();
    expect(optionLabels(select('App'))).toEqual(['All', 'Registry']);
    expect(optionLabels(select('Type'))).toEqual(['All', 'Customers']);
    expect(optionLabels(select('Severity'))).toEqual(['All', 'Warning']);
    expect(optionLabels(select('Entity'))).toEqual(['All', 'Customer']);
    expect(optionLabels(select('User'))).toEqual(['All', 'No user', 'anna']);
    expect(q('.fmc-crud-new')).toBeNull();
    expect(qa('.fmc-row-action')).toHaveLength(0);
  });

  it('filters by object with object_code', async () => {
    await open();
    chooseOption(select('Type'), 'Customers');
    expect(await sent()).toEqual({ object_code: 'CL' });
  });

  it('asks for the rows without a user with created_by=none', async () => {
    await open();
    chooseOption(select('User'), 'No user');
    expect(await sent()).toEqual({ created_by: 'none' });
  });

  it('sends a code with wildcards as it is written, and says the syntax', async () => {
    await open();
    const input = filter('Code').querySelector('input')!;
    expect(input.placeholder).toContain('REGCL0*');
    await typeInto(input, 'REGCL0*');
    expect(await sent()).toEqual({ code: 'REGCL0*' });
  });

  it('sends the period with its time', async () => {
    await open();
    const range = q('fmc-date-range-field');
    setDateField(range, '2026-12-01T08:00', 'from');
    expect(await sent()).toEqual({ date_from: '2026-12-01T08:00' });
    setDateField(range, '2026-12-02T18:30', 'to');
    expect(await sent()).toEqual({
      date_from: '2026-12-01T08:00',
      date_to: '2026-12-02T18:30',
    });
  });

  it('shows the columns of a row: severity with its text, code, app and object, record', async () => {
    await open([row(1, { severity: 'W', severity_display: 'Warning' })]);
    const badge = q('tbody td[data-label="Severity"] .badge');
    expect(clean(badge)).toBe('Warning');
    expect(badge.classList).toContain('badge-warning');
    // A full badge: the soft one hardly told a warning from an information
    expect(badge.classList).not.toContain('badge-soft');
    expect(cell(0, 'Code')).toBe('REGCL02I');
    expect(cell(0, 'App and type')).toBe('Registry Customers');
    expect(cell(0, 'Message')).toBe('Customer Alpha changed');
    expect(cell(0, 'Record')).toBe('Alpha');
    expect(cell(0, 'Author')).toBe('anna');
    expect(q('tbody td[data-label="Code"] .fmc-cell-mono')).not.toBeNull();
  });

  it('names a record by its name, with the id in a deletion, or by table and id', async () => {
    await open([
      row(1, { action: 'delete' }),
      row(2, { record_name: null }),
      row(3, { record_name: null, entity: '', entity_display: '', object_id: '' }),
    ]);
    expect(cell(0, 'Record')).toBe('Alpha (#12)');
    expect(cell(1, 'Record')).toBe('Customer #12');
    expect(cell(2, 'Record')).toBe('—');
  });

  it('reads a row of fmc-django 0.7.x, with service, subsystem and type', async () => {
    await open([OLD_ROW]);
    const badge = q('tbody td[data-label="Severity"] .badge');
    expect(clean(badge)).toBe('Warning');
    expect(badge.classList).toContain('badge-warning');
    expect(cell(0, 'App and type')).toBe('REG DB');
    expect(cell(0, 'Record')).toBe('registry.Customer #4');
    q<HTMLButtonElement>('.fmc-expander').click();
    await settle();
    expect(q('.fmc-log-action').classList).toContain('badge-warning');
    expect(qa('.fmc-log-data-row > dt').map(clean)).toEqual(['id']);
  });

  it('says in the message, the summary and the record what the backend hid', async () => {
    await open([
      row(1, { message: 'Login [REDACTED] refused', record_name: '[REDACTED]' }),
      row(2, { message: '', summary: 'UPDATE | [REDACTED]', record_name: 'Box [REDACTED]' }),
    ]);
    expect(cell(0, 'Message')).toBe('Login Hidden refused');
    expect(cell(0, 'Record')).toBe('Hidden');
    expect(cell(1, 'Message')).toBe('UPDATE | Hidden');
    expect(cell(1, 'Record')).toBe('Box Hidden');
    expect(root().textContent).not.toContain('[REDACTED]');
  });

  it('never leaves the author empty', async () => {
    const anonymous = { author_display: '', created_by: null, created_by_name: '' };
    await open([
      row(1, { author_display: 'Command: sync' }),
      row(2, { author_display: '', created_by_name: 'bruno' }),
      row(3, { ...anonymous, author_kind: 'anonymous' }),
      row(4, { ...anonymous, author_kind: 'command' }),
      row(5, { ...anonymous, author_kind: 'system' }),
      row(6, { ...anonymous, author_kind: 'user', created_by: 9 }),
      row(7, { ...anonymous, author_kind: undefined }),
      { ...OLD_ROW, id: 8 },
    ]);
    expect(bodyRows().map((_, i) => cell(i, 'Author'))).toEqual([
      'Command: sync',
      'bruno',
      'Anonymous',
      'Command',
      'System',
      'User #9',
      'Unknown author',
      'Unknown author',
    ]);
  });

  it('expands a refused row on its reasons, and only a row with something to show', async () => {
    await open([
      row(1, {
        action: 'rejected',
        detail: { action: 'rejected', reasons: [{ field: 'vat', code: 'required' }] },
      }),
      row(2, { action: 'login', detail: { action: 'login' } }),
    ]);
    expect(bodyRows()[1].querySelector('.fmc-expander')).toBeNull();
    bodyRows()[0].querySelector<HTMLButtonElement>('.fmc-expander')!.click();
    await settle();
    expect(clean(q('.fmc-log-reason'))).toContain('vat');
  });

  it('stays usable when choices/ fails, and says so', async () => {
    await create();
    choicesRequest().flush({}, { status: 500, statusText: 'Error' });
    await sent([row(1)]);
    expect(clean(q('.fmc-logs-notice'))).toContain('could not be loaded');
    expect(qa('.fmc-crud-filters [role="combobox"]')).toHaveLength(0);
    expect(bodyRows()).toHaveLength(1);
    await typeInto(filter('Code').querySelector('input')!, 'REG*');
    expect(await sent()).toEqual({ code: 'REG*' });
  });

  it('keeps the filters of the address when choices/ fails', async () => {
    await create(undefined, { created_by: 'none', domain: 'REG' });
    choicesRequest().flush({}, { status: 500, statusText: 'Error' });
    expect(await sent()).toEqual({ created_by: 'none', domain: 'REG' });
    expect(clean(select('User'))).toContain('No user');
  });

  it('asks a period of days of a backend without choices/ (fmc-django 0.7.x)', async () => {
    await create();
    choicesRequest().flush({}, { status: 404, statusText: 'Not found' });
    await sent();
    setDateField(q('fmc-date-range-field'), '2026-12-01', 'from');
    expect(await sent()).toEqual({ date_from: '2026-12-01' });
  });

  it('adds to the choices a value of the address that is not among them', async () => {
    const address = { severity: 'E', domain: 'CRM', created_by: '99' };
    expect(await open([], undefined, address)).toEqual(address);
    expect(optionLabels(select('Severity'))).toEqual(['All', 'Warning', 'E']);
    expect(optionLabels(select('App'))).toEqual(['All', 'Registry', 'CRM']);
    expect(optionLabels(select('User'))).toEqual(['All', 'No user', 'anna', '99']);
  });

  it('neither shows nor sends to a 0.7.x backend the filters it does not have', async () => {
    await create(undefined, {
      domain: 'REG',
      object_code: 'CL',
      severity: 'W',
      created_by: 'none',
      entity: 'registry.Customer',
    });
    choicesRequest().flush({}, { status: 404, statusText: 'Not found' });
    expect(await sent()).toEqual({ entity: 'registry.Customer' });
    for (const label of ['App', 'Type', 'Severity', 'User']) {
      expect(filter(label), label).toBeUndefined();
    }
  });

  it('keeps for a 0.7.x backend the user of the address, which it reads', async () => {
    await create(undefined, { created_by: '7' });
    choicesRequest().flush({}, { status: 404, statusText: 'Not found' });
    expect(await sent()).toEqual({ created_by: '7' });
  });

  it('names each expander by the code and when it was written', async () => {
    await open([row(1), row(2, { created_at: '2026-12-09T11:45:00' })]);
    const names = qa('.fmc-expander').map((button) => button.getAttribute('aria-label'));
    expect(new Set(names).size).toBe(2);
    expect(names[0]).toContain('REGCL02I');
    expect(names[0]).toContain('10:30');
  });

  it('takes a day of the address for the period, from its start to its end', async () => {
    const opened = await open([], undefined, { date_from: '2026-12-01', date_to: '2026-12-01' });
    expect(opened).toEqual({ date_from: '2026-12-01T00:00', date_to: '2026-12-01T23:59' });
  });

  it('opens on the filters of the address, action and record id only then', async () => {
    const opened = await open([], undefined, {
      action: 'delete',
      object_id: '12',
      entity: 'registry.Customer',
    });
    expect(opened).toEqual({ action: 'delete', object_id: '12', entity: 'registry.Customer' });
    expect(filter('Action')).toBeDefined();
    expect(filter('Record id')).toBeDefined();
  });

  it('has no filter for action and record id without them in the address', async () => {
    await open();
    expect(filter('Action')).toBeUndefined();
    expect(filter('Record id')).toBeUndefined();
  });

  it('takes title, rows per page, start filters, more columns and filters from the config', async () => {
    await create({
      path: 'system/logs/',
      title: 'Register',
      pageSize: 25,
      initialFilters: { severity: 'W' },
      columns: [{ key: 'summary', label: 'Summary' }],
      filters: [{ key: 'summary', label: 'Summary text' }],
    });
    choicesRequest().flush(CHOICES);
    await settle();
    const request = listRequest();
    expect(params(request)).toEqual({ severity: 'W', page: '1', page_size: '25' });
    request.flush({ count: 1, results: [row(1)] });
    await settle();
    expect(clean(q('h1'))).toBe('Register');
    expect(cell(0, 'Summary')).toBe('UPDATE | Alpha');
    expect(filter('Summary text')).toBeDefined();
  });

  it('opens a row on the sentence of the server and the translated action, nothing raw', async () => {
    const detail = { action: 'update', info: 'raw info', data: { name: 'Alpha' } };
    await open([row(1, { detail })]);
    q<HTMLButtonElement>('.fmc-expander').click();
    await settle();
    expect(clean(q('.fmc-log-message'))).toBe('Customer Alpha changed');
    expect(clean(q('.fmc-log-action'))).toBe('Updated');
    expect(clean(q('fmc-log-detail'))).not.toContain('raw info');
    expect(clean(q('fmc-log-detail'))).not.toContain('update');
  });

  describe('optional layout of the filters', () => {
    const labels = () => qa('.fmc-crud-filter .fmc-field-label').map(clean);
    const spans = () =>
      qa('.fmc-crud-filter').map((field) => field.style.getPropertyValue('--fmc-span'));
    const GRID: FmcLogsConfig = { path: 'system/logs/', filterGrid: true };

    it('stays as it was without it: open, no grid, the code field', async () => {
      await open();
      expect(q('.fmc-crud-filters-toggle')).toBeNull();
      expect(q('.fmc-crud-filters-grid')).toBeNull();
      expect(filter('Code')).toBeDefined();
      expect(labels().slice(-2)).toEqual(['User', 'Code']);
    });

    it('lays two rows of twelve columns, the user first, without a code field', async () => {
      await open([], GRID);
      expect(q('.fmc-crud-filters').classList).toContain('fmc-crud-filters-grid');
      const search = 'Search in summary, code, table or author';
      expect(labels()).toEqual([
        search,
        // The legend of the two ends, for screen readers
        'Period',
        'Period (from)',
        'Period (to)',
        'User',
        'App',
        'Type',
        'Severity',
        'Entity',
      ]);
      // Search 4, gap 2, period 6 (3 and 3); user 4, then 2 each
      expect(spans()).toEqual(['4', '6', '4', '2', '2', '2', '2']);
      const gaps = qa('.fmc-crud-filter-gap');
      expect(gaps.map((gap) => gap.style.getPropertyValue('--fmc-span'))).toEqual(['2']);
      expect(gaps[0].nextElementSibling?.tagName.toLowerCase()).toBe('fmc-date-range-field');
    });

    it('shows a code of the address, which can be emptied', async () => {
      expect(await open([], GRID, { code: 'REG*' })).toEqual({ code: 'REG*' });
      const input = filter('Code').querySelector('input')!;
      expect(input.value).toBe('REG*');
      expect(input.placeholder).toContain('REGCL0*');
      await typeInto(input, '');
      expect(await sent()).toEqual({});
    });

    it('keeps the place of a filter the project replaces', async () => {
      await open([], { ...GRID, filters: [{ key: 'domain', label: 'Area' }] });
      expect(filter('Area').style.getPropertyValue('--fmc-span')).toBe('2');
    });

    it('opens a closed bar also for the start filters of the configuration', async () => {
      const config: FmcLogsConfig = {
        path: 'system/logs/',
        collapsibleFilters: true,
        initialFilters: { severity: 'W' },
      };
      expect(await open([], config)).toEqual({ severity: 'W' });
      expect(q('.fmc-crud-filters-toggle').getAttribute('aria-expanded')).toBe('true');
      expect(q('.fmc-crud-filters').hasAttribute('hidden')).toBe(false);
    });

    it('closes the filters behind a button, open when the address has one', async () => {
      const config: FmcLogsConfig = { path: 'system/logs/', collapsibleFilters: true };
      await open([], config);
      const toggle = () => q('.fmc-crud-filters-toggle');
      expect(toggle().getAttribute('aria-expanded')).toBe('false');
      fixture.componentRef.setInput('initialFilters', { severity: 'W' });
      await sent();
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
    });
  });

  it('does not ask choices/ again when the filters of the address change', async () => {
    await open();
    fixture.componentRef.setInput('initialFilters', { code: 'REG*' });
    expect(await sent()).toEqual({ code: 'REG*' });
    http.expectNone((r) => isChoices(r.url));
  });
});
