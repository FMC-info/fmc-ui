import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FmcToast, FmcToastService } from '@fmc/ui/feedback';
import { FmcConflicts, FmcFormRows, FmcFormSection, type FmcFormMetadata } from '@fmc/ui/meta-form';
import { FmcCell, FmcRowDetail, type FmcRowActionEvent } from '@fmc/ui/table';
import { chooseOption, optionLabels, setDateField } from '@fmc/ui/testing';
import { FmcCrudPage } from './crud-page';
import type { FmcCrudConfig } from './crud-types';

interface Row {
  id: number;
  name: string;
  status: string;
  file: { id: number; filename: string } | null;
}

const row = (id: number, name: string, status = 'A'): Row => ({
  id,
  name,
  status,
  file: { id: 9, filename: 'f.pdf' },
});

const ROWS = [row(1, 'Rossi'), row(2, 'Bianchi', 'C')];

const META: FmcFormMetadata = {
  actions: {
    POST: { name: { type: 'string', required: true, label: 'Name', max_length: 50 } },
    PUT: { name: { type: 'string', required: true, label: 'Name', max_length: 50 } },
  },
};

const CONFIG: FmcCrudConfig<Row> = {
  title: 'Clients',
  subtitle: 'The registry',
  path: 'clients/',
  singular: 'client',
  newLabel: 'New client',
  paginated: true,
  pageSize: 25,
  columns: [
    { key: 'name', label: 'Name', sortable: true },
    { key: 'status', label: 'Status' },
    { key: 'file', label: 'File', type: 'download' },
  ],
  filters: [
    { key: 'search', label: 'Search' },
    {
      key: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { value: 'A', label: 'Active' },
        { value: 'C', label: 'Closed' },
      ],
    },
  ],
  rowActions: [
    {
      key: 'reset',
      label: 'Reset access',
      icon: 'shield-x',
      action: 'mfa-reset',
      confirm: {
        title: 'Reset access?',
        message: 'Reset the access of {name}?',
        confirmLabel: 'Reset',
        danger: true,
      },
      doneMessage: 'Access reset.',
    },
    { key: 'ping', label: 'Ping', icon: 'bell', action: 'ping' },
    { key: 'note', label: 'Note', icon: 'chat' },
  ],
};

@Component({
  imports: [FmcCrudPage, FmcCell, FmcRowDetail, FmcFormSection, FmcConflicts, FmcFormRows],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-crud-page
      [config]="config()"
      [externalFilters]="external()"
      (createRequested)="events.create = events.create + 1"
      (editRequested)="events.edit.push($event)"
      (copyRequested)="events.copy.push($event)"
      (removeRequested)="events.remove.push($event)"
      (rowAction)="events.action.push($event)"
      (selectionChange)="events.selection.push($event)"
      (saved)="events.saved.push($event)"
      (removed)="events.removed.push($event)"
    >
      <ng-template fmcCell="name" let-row let-value="value">
        <b class="custom-name">{{ value }}!{{ row.id }}</b>
      </ng-template>
      <ng-template fmcRowDetail let-row>
        <p class="detail">Detail of {{ row.name }}</p>
      </ng-template>
      <ng-template fmcFormSection="main" let-form>
        <p class="section-extra">Own: {{ form.get('name')?.value }}</p>
      </ng-template>
      <ng-template fmcConflicts let-conflicts="conflicts">
        <ul class="conflicts">
          @for (c of conflicts; track $index) {
            <li>{{ c.client }}</li>
          }
        </ul>
      </ng-template>
      <ng-template
        fmcFormRows="contacts"
        let-rows
        let-error="error"
        let-add="add"
        let-remove="remove"
        let-move="move"
        let-nested="nested"
      >
        @for (row of rows.controls; track row; let i = $index) {
          <div class="own-row" data-fmc-row>
            <span class="own-error">{{ error('[' + i + '].email') }}</span>
            <button type="button" class="own-remove" (click)="remove(i)">-</button>
            <button type="button" class="own-up" (click)="move(i, i - 1)">up</button>
            <span class="own-nested">{{ nested(i, 'none') === null }}</span>
          </div>
        }
        <button type="button" class="own-add" (click)="add()">+</button>
      </ng-template>
    </fmc-crud-page>
  `,
})
class Host {
  readonly config = signal<FmcCrudConfig<Row>>(CONFIG);
  readonly external = signal<Record<string, string | number>>({});
  readonly events = {
    create: 0,
    edit: [] as Row[],
    copy: [] as Row[],
    remove: [] as Row[],
    action: [] as FmcRowActionEvent<Row>[],
    selection: [] as Row[][],
    saved: [] as unknown[],
    removed: [] as Row[],
  };
}

describe('@fmc/ui/crud, FmcCrudPage', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let http: HttpTestingController;

  const root = () => fixture.nativeElement as HTMLElement;
  const q = <E extends Element = HTMLElement>(selector: string) =>
    root().querySelector(selector) as E;
  const qa = <E extends Element = HTMLElement>(selector: string) =>
    Array.from(root().querySelectorAll(selector)) as E[];
  const text = (selector: string) => (q(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  /** Crea la pagina; `init` imposta la configurazione prima del primo disegno. */
  async function create(init: (h: Host) => void = () => undefined): Promise<void> {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    // Nel documento: il focus delle finestre si legge solo lì
    document.body.appendChild(root());
    init(host);
    await settle();
  }

  const lists = () => http.match((r) => r.method === 'GET' && r.url === 'api/clients/');
  const listRequest = (): TestRequest =>
    http.expectOne((r) => r.method === 'GET' && r.url === 'api/clients/');
  const param = (request: TestRequest, name: string) => request.request.params.get(name);

  async function answer(rows: Row[] = ROWS, count = rows.length): Promise<void> {
    listRequest().flush({ count, results: rows });
    await settle();
  }

  async function open(rows: Row[] = ROWS, count = rows.length): Promise<void> {
    await create();
    await answer(rows, count);
  }

  const bodyRows = () => qa<HTMLTableRowElement>('tbody tr.fmc-table-row');
  const button = (label: string, within: ParentNode = root()) =>
    within.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };
  const choose = async (select: HTMLElement, label: string) => {
    chooseOption(select, label);
    await settle();
  };
  // The paginator keeps the native select
  const chooseSize = async (select: HTMLSelectElement, value: string) => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
  };
  const typeInto = async (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  };
  const statusSelect = () => q<HTMLButtonElement>('.fmc-crud-filters [role="combobox"]');
  const searchInput = () => q<HTMLInputElement>('.fmc-crud-filters input');
  const toasts = () =>
    TestBed.inject(FmcToastService)
      .messages()
      .map((m) => m.summary);
  const confirmDialog = () => q<HTMLDialogElement>('fmc-confirm-dialog dialog');
  const formDialog = () => q<HTMLDialogElement>('.fmc-form-dialog dialog');
  const escape = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      root()?.remove();
      vi.restoreAllMocks();
      // Un `verify` che fallisce non deve lasciare il modulo a metà per i test dopo
      TestBed.resetTestingModule();
    }
  });

  describe('the list', () => {
    it('asks the first page with the fixed params and the default filters, and draws the rows', async () => {
      await create((h) =>
        h.config.set({
          ...CONFIG,
          fixedParams: { kind: 'condo' },
          defaultFilters: { status: 'A' },
          pageSize: 25,
        }),
      );
      // In attesa: lo spinner della tabella, niente righe
      expect(q('.fmc-table-empty .loading')).not.toBeNull();
      const request = listRequest();
      expect(request.request.params.keys().sort()).toEqual(['kind', 'page', 'page_size', 'status']);
      expect(param(request, 'kind')).toBe('condo');
      expect(param(request, 'status')).toBe('A');
      expect(param(request, 'page')).toBe('1');
      expect(param(request, 'page_size')).toBe('25');
      request.flush({ count: 2, results: ROWS });
      await settle();
      expect(bodyRows()).toHaveLength(2);
      // il filtro parte già scelto
      expect(statusSelect().textContent?.trim()).toBe('Active');
    });

    it('has a heading, the subtitle and the new button, and names the table after the title', async () => {
      await open();
      expect(text('h1')).toBe('Clients');
      expect(text('.fmc-crud-subtitle')).toBe('The registry');
      expect(text('.fmc-crud-new')).toBe('New client');
      expect(q('.fmc-table-scroll').getAttribute('aria-label')).toBe('Clients');
    });

    it('writes the title as an h2 with titleLevel 2, so the page around keeps one h1', async () => {
      await create((h) => h.config.set({ ...CONFIG, titleLevel: 2 }));
      await answer();
      expect(text('h2.fmc-crud-title')).toBe('Clients');
      expect(root().querySelector('h1')).toBeNull();
    });

    it('says the list is empty, not that it is loading, when there is nothing', async () => {
      await open([]);
      expect(q('.fmc-table-empty .loading')).toBeNull();
      expect(text('.fmc-table-empty')).toBe('No items to show.');
    });

    it('says why the list did not load and tries again on request', async () => {
      await create();
      listRequest().flush('boom', { status: 500, statusText: 'Server error' });
      await settle();
      expect(q('.fmc-crud-error').getAttribute('role')).toBe('alert');
      expect(text('.fmc-crud-error')).toContain('The list could not be loaded.');
      expect(q('fmc-data-table')).toBeNull();
      await click(q('.fmc-crud-retry'));
      await answer();
      expect(bodyRows()).toHaveLength(2);
      expect(q('.fmc-crud-error')).toBeNull();
    });

    it('puts the focus back after «Retry», which disappears when clicked: on the error if it fails again, on the table when it works', async () => {
      await create();
      listRequest().flush('boom', { status: 500, statusText: 'Server error' });
      await settle();
      q('.fmc-crud-retry').focus();
      expect(document.activeElement).toBe(q('.fmc-crud-retry'));
      await click(q('.fmc-crud-retry'));
      // Al clic il riquadro sparisce e con lui il pulsante: il focus non può restare lì
      expect(q('.fmc-crud-retry')).toBeNull();
      listRequest().flush('boom', { status: 500, statusText: 'Server error' });
      await settle();
      expect(q('.fmc-crud-error')).not.toBeNull();
      expect(document.activeElement).toBe(q('.fmc-crud-error'));
      // il riquadro si raggiunge da codice, non è una sosta nel Tab
      expect(q('.fmc-crud-error').getAttribute('tabindex')).toBe('-1');

      q('.fmc-crud-retry').focus();
      await click(q('.fmc-crud-retry'));
      await answer();
      expect(q('.fmc-crud-error')).toBeNull();
      expect(document.activeElement).toBe(q('.fmc-table-scroll'));
    });

    it('does not take the focus from where the user went while the list was loading again', async () => {
      await create();
      listRequest().flush('boom', { status: 500, statusText: 'Server error' });
      await settle();
      await click(q('.fmc-crud-retry'));
      searchInput().focus();
      await answer();
      expect(document.activeElement).toBe(searchInput());
    });

    it('names the filter the server refused, with its label', async () => {
      await create();
      listRequest().flush({ status: ['Not valid.'] }, { status: 400, statusText: 'Bad request' });
      await settle();
      expect(text('.fmc-crud-error')).toContain('Status: Not valid.');
    });

    it('drops the answer of a request that was overtaken (A18)', async () => {
      await open();
      await choose(statusSelect(), 'Closed');
      // La richiesta nuova sostituisce la vecchia: nel frattempo non ce n'è una sola in volo
      const slow = listRequest();
      expect(param(slow, 'status')).toBe('C');
      await choose(statusSelect(), 'Active');
      expect(slow.cancelled).toBe(true);
      const fast = listRequest();
      expect(param(fast, 'status')).toBe('A');
      fast.flush({ count: 1, results: [row(7, 'Verdi')] });
      await settle();
      expect(bodyRows()).toHaveLength(1);
      expect(bodyRows()[0].textContent).toContain('Verdi');
    });

    it('reloads on demand with the same filters', async () => {
      await open();
      await choose(statusSelect(), 'Closed');
      await answer([row(2, 'Bianchi', 'C')]);
      const page = fixture.debugElement.children[0].componentInstance as FmcCrudPage<Row>;
      page.reload();
      await settle();
      const again = listRequest();
      expect(param(again, 'status')).toBe('C');
      expect(param(again, 'page')).toBe('1');
      again.flush({ count: 1, results: [row(2, 'Bianchi', 'C')] });
      await settle();
    });

    it('goes back to the last page when the page it was on is gone', async () => {
      await open(ROWS, 60);
      await click(button('Page 2'));
      // Eliminate le righe dell'ultima pagina: 25 righe in tutto, due pagine non servono più
      const second = listRequest();
      expect(param(second, 'page')).toBe('2');
      second.flush({ count: 25, results: [] });
      await settle();
      const next = listRequest();
      expect(param(next, 'page')).toBe('1');
      next.flush({ count: 25, results: ROWS });
      await settle();
    });
  });

  describe('filters and pages', () => {
    it('goes back to page 1 when a filter changes', async () => {
      await open(ROWS, 60);
      await click(button('Page 3'));
      const third = listRequest();
      expect(param(third, 'page')).toBe('3');
      third.flush({ count: 60, results: ROWS });
      await settle();
      await choose(statusSelect(), 'Closed');
      const request = listRequest();
      expect(param(request, 'page')).toBe('1');
      expect(param(request, 'status')).toBe('C');
      request.flush({ count: 2, results: ROWS });
      await settle();
    });

    it('goes back to page 1 when the rows per page change', async () => {
      await open(ROWS, 60);
      await click(button('Page 2'));
      await answer(ROWS, 60);
      await chooseSize(q<HTMLSelectElement>('fmc-paginator select'), '50');
      const request = listRequest();
      expect(param(request, 'page')).toBe('1');
      expect(param(request, 'page_size')).toBe('50');
      request.flush({ count: 60, results: ROWS });
      await settle();
    });

    it('asks only once for a text typed in a burst, after a pause', async () => {
      await open();
      await typeInto(searchInput(), 'r');
      await typeInto(searchInput(), 'ro');
      await typeInto(searchInput(), 'ros');
      expect(lists()).toHaveLength(0);
      await wait(450);
      await settle();
      const request = listRequest();
      expect(param(request, 'search')).toBe('ros');
      request.flush({ count: 1, results: [ROWS[0]] });
      await settle();
    });

    it('sorts by a column header, from the first page, and shows the direction', async () => {
      await open(ROWS, 60);
      await click(button('Page 2'));
      await answer(ROWS, 60);
      await click(button('Sort by Name'));
      const request = listRequest();
      expect(param(request, 'ordering')).toBe('name');
      expect(param(request, 'page')).toBe('1');
      request.flush({ count: 60, results: ROWS });
      await settle();
      expect(q('thead th[aria-sort="ascending"]').textContent).toContain('Name');
      await click(button('Sort by Name'));
      const descending = listRequest();
      expect(param(descending, 'ordering')).toBe('-name');
      descending.flush({ count: 2, results: ROWS });
      await settle();
    });

    it('starts from defaultOrdering', async () => {
      await create((h) => h.config.set({ ...CONFIG, defaultOrdering: '-created_at' }));
      const request = listRequest();
      expect(param(request, 'ordering')).toBe('-created_at');
      request.flush({ count: 0, results: [] });
      await settle();
    });

    it('draws the filters of every type and loads the choices of a select from an endpoint', async () => {
      await create((h) =>
        h.config.set({
          ...CONFIG,
          filters: [
            { key: 'search', label: 'Search', placeholder: 'e.g. Ros*' },
            {
              key: 'admin',
              label: 'Administrator',
              type: 'select',
              optionsPath: 'administrators/',
              optionMap: (r: { id: number; office: string }) => ({ value: r.id, label: r.office }),
              emptyLabel: 'Anyone',
            },
            { key: 'day', label: 'Day', type: 'date' },
            { key: 'date_from', keyTo: 'date_to', label: 'When', type: 'datetime-range' },
          ],
        }),
      );
      const choices = http.expectOne(
        (r) => r.url === 'api/administrators/' && r.params.get('page') === '1',
      );
      choices.flush({
        count: 2,
        results: [
          { id: 5, office: 'Alfa' },
          { id: 6, office: 'Beta' },
        ],
      });
      await answer();
      expect(searchInput().getAttribute('placeholder')).toBe('e.g. Ros*');
      const select = statusSelect();
      expect(optionLabels(select)).toEqual(['Anyone', 'Alfa', 'Beta']);
      // The single date and the two ends of the range, all the text field of the package
      expect(qa('.fmc-crud-filters input.fmc-date-input')).toHaveLength(3);
      expect(qa('.fmc-crud-filters fmc-date-range-field input.fmc-date-input')).toHaveLength(2);
      const labels = qa('.fmc-crud-filters .fmc-field-label').map((l) => l.textContent?.trim());
      expect(labels).toContain('When (from)');
      expect(labels).toContain('When (to)');
      await choose(select, 'Beta');
      const request = listRequest();
      expect(param(request, 'admin')).toBe('6');
      request.flush({ count: 0, results: [] });
      await settle();
    });

    it('asks the list again only when the date of a filter changes, with its ISO value', async () => {
      await create((h) =>
        h.config.set({ ...CONFIG, filters: [{ key: 'day', label: 'Day', type: 'date' }] }),
      );
      await answer();
      const day = q<HTMLInputElement>('.fmc-crud-filters input.fmc-date-input');
      // A half written date changes nothing: no request (http.verify would find it)
      for (const half of ['5', '5/', '5/3/20']) setDateField(day, half);
      await settle();
      http.expectNone((r) => r.method === 'GET' && r.url === 'api/clients/');
      setDateField(day, '2026-03-05');
      await settle();
      const request = listRequest();
      expect(param(request, 'day')).toBe('2026-03-05');
      request.flush({ count: 0, results: [] });
      await settle();
    });
  });

  describe('date filters (U31)', () => {
    const range = (type: 'date-range' | 'datetime-range') => ({
      ...CONFIG,
      filters: [
        { key: 'date_from', keyTo: 'date_to', label: 'When', type },
        { key: 'search', label: 'Search' },
      ],
    });
    const from = () => q<HTMLInputElement>('[data-fmc-range="from"] input.fmc-date-input');
    const to = () => q<HTMLInputElement>('[data-fmc-range="to"] input.fmc-date-input');
    const resetButton = () => q<HTMLButtonElement>('.fmc-crud-reset-button');
    const write = async (input: HTMLInputElement, value: string | null) => {
      setDateField(input, value);
      await settle();
    };
    const openWith = async (config: FmcCrudConfig<Row>) => {
      await create((h) => h.config.set(config));
      await answer();
    };
    const sent = async () => {
      const request = listRequest();
      const params = Object.fromEntries(
        request.request.params.keys().map((key) => [key, request.request.params.get(key)]),
      );
      request.flush({ count: 0, results: [] });
      await settle();
      delete params['page'];
      delete params['page_size'];
      return params;
    };
    const nothingSent = () =>
      http.expectNone((r) => r.method === 'GET' && r.url === 'api/clients/');

    it('keeps the query of datetime-range: the two ends with their time', async () => {
      await openWith(range('datetime-range'));
      // No locale here: the fields read the American format
      await write(from(), '3/5/2026 10:30');
      expect(await sent()).toEqual({ date_from: '2026-03-05T10:30' });
      await write(to(), '2026-03-06T18:00');
      expect(await sent()).toEqual({
        date_from: '2026-03-05T10:30',
        date_to: '2026-03-06T18:00',
      });
      expect(qa('.fmc-crud-filters .fmc-field-label').map((l) => l.textContent?.trim())).toEqual(
        expect.arrayContaining(['When (from)', 'When (to)']),
      );
    });

    it('sends the two days of a date-range', async () => {
      await openWith(range('date-range'));
      await write(from(), '3/5/2026');
      expect(await sent()).toEqual({ date_from: '2026-03-05' });
      await write(to(), '3/6/2026');
      expect(await sent()).toEqual({ date_from: '2026-03-05', date_to: '2026-03-06' });
    });

    it('asks nothing while the range is wrong, also when another filter changes', async () => {
      await openWith(range('date-range'));
      await write(from(), '3/20/2026');
      await sent();
      await write(to(), '3/5/2026');
      nothingSent();
      expect(q('.fmc-crud-filters .fmc-field-error')).toBeNull();
      await typeInto(q<HTMLInputElement>('input.fmc-input:not(.fmc-date-input)'), 'ros');
      await wait(450);
      await settle();
      // The search goes, the range stays the one last asked
      expect(await sent()).toEqual({ date_from: '2026-03-20', search: 'ros' });
      await write(to(), '3/25/2026');
      expect(await sent()).toEqual({
        date_from: '2026-03-20',
        date_to: '2026-03-25',
        search: 'ros',
      });
    });

    it('asks nothing with an end half written, and asks again once it is emptied', async () => {
      await openWith(range('date-range'));
      await write(from(), '3/5/2026');
      await sent();
      await write(to(), '3/6/2026');
      await sent();
      await write(to(), '3/6/202');
      nothingSent();
      await write(to(), '');
      expect(await sent()).toEqual({ date_from: '2026-03-05' });
    });

    for (const type of ['date', 'date-range', 'datetime-range'] as const) {
      it(`keeps the last day of a «${type}» filter alone while it is corrected`, async () => {
        const value = type === 'datetime-range' ? '2026-03-05T10:00' : '2026-03-05';
        const written = type === 'datetime-range' ? '3/5/2026 10:00' : '3/5/2026';
        await openWith({
          ...CONFIG,
          filters: [
            { key: 'day', label: 'Day', type },
            { key: 'search', label: 'Search' },
          ],
        });
        const day = () => q<HTMLInputElement>('.fmc-crud-filters input.fmc-date-input');
        await write(day(), written);
        expect(await sent()).toEqual({ day: value });
        await write(day(), '3/5/202');
        nothingSent();
        await typeInto(q<HTMLInputElement>('input.fmc-input:not(.fmc-date-input)'), 'ros');
        await wait(450);
        await settle();
        expect(await sent()).toEqual({ day: value, search: 'ros' });
        // Emptied for real: no day
        await write(day(), '');
        expect(await sent()).toEqual({ search: 'ros' });
      });
    }

    it('turns Reset on for a half written date of an empty filter, and empties it', async () => {
      await openWith({ ...CONFIG, filters: [{ key: 'day', label: 'Day', type: 'date' }] });
      const day = () => q<HTMLInputElement>('.fmc-crud-filters input.fmc-date-input');
      await write(day(), '5/3');
      nothingSent();
      expect(resetButton().disabled).toBe(false);
      await click(resetButton());
      expect(day().value).toBe('');
      expect(resetButton().disabled).toBe(true);
      // The values did not change: no new request
      nothingSent();
    });

    it('does the same for a half written end of a range, and puts a range back', async () => {
      await openWith(range('date-range'));
      await write(to(), '5/3');
      nothingSent();
      expect(resetButton().disabled).toBe(false);
      await click(resetButton());
      expect(to().value).toBe('');
      expect(resetButton().disabled).toBe(true);
      nothingSent();

      await write(from(), '3/5/2026');
      await sent();
      await write(to(), '1/1');
      await click(resetButton());
      expect(await sent()).toEqual({});
      expect(from().value).toBe('');
      expect(to().value).toBe('');
    });

    it('starts a range from the default filters and goes back to them', async () => {
      await create((h) =>
        h.config.set({
          ...range('date-range'),
          defaultFilters: { date_from: '2026-01-01', date_to: '2026-01-31' },
        }),
      );
      expect(await sent()).toEqual({ date_from: '2026-01-01', date_to: '2026-01-31' });
      // jsdom here runs without a locale: the format is the American one
      expect(from().value).toBe('01/01/2026');
      expect(to().value).toBe('01/31/2026');
      expect(resetButton().disabled).toBe(true);
      await write(from(), '2026-01-10');
      await sent();
      await click(resetButton());
      expect(await sent()).toEqual({ date_from: '2026-01-01', date_to: '2026-01-31' });
      expect(from().value).toBe('01/01/2026');
      expect(to().value).toBe('01/31/2026');
    });
  });

  describe('the free search of the list (U27)', () => {
    const withSearch = (placeholder?: string) =>
      create((h) =>
        h.config.set({
          ...CONFIG,
          filters: [{ key: 'q', label: 'Name or code', type: 'search', placeholder }],
        }),
      );

    it('shows only the placeholder, which is also the accessible name of the field', async () => {
      await withSearch('Search by name or code');
      await answer();
      const input = searchInput();
      expect(input.type).toBe('search');
      expect(input.getAttribute('placeholder')).toBe('Search by name or code');
      expect(input.labels).toHaveLength(1);
      expect(input.labels![0].textContent?.trim()).toBe('Search by name or code');
      expect(input.labels![0].classList).toContain('fmc-field-label-hidden');
      expect(q('.fmc-crud-filters').textContent).not.toContain('Name or code ');
    });

    it('takes both from the texts of the package without a placeholder', async () => {
      await withSearch();
      await answer();
      expect(searchInput().getAttribute('placeholder')).toBe('Search…');
      expect(searchInput().labels![0].textContent?.trim()).toBe('Search…');
    });

    it('asks after a pause, like a text filter, and names the filter in an error of the server', async () => {
      await withSearch();
      await answer();
      await typeInto(searchInput(), 'ros');
      expect(lists()).toHaveLength(0);
      await wait(450);
      await settle();
      const request = listRequest();
      expect(param(request, 'q')).toBe('ros');
      request.flush({ q: ['Too short.'] }, { status: 400, statusText: 'Bad request' });
      await settle();
      expect(text('.fmc-crud-error')).toContain('Name or code: Too short.');
    });

    it('leaves the text filter with its visible label', async () => {
      await open();
      expect(searchInput().type).toBe('text');
      expect(searchInput().labels![0].textContent?.trim()).toBe('Search');
      expect(searchInput().labels![0].classList).not.toContain('fmc-field-label-hidden');
    });
  });

  describe('Reset (UI65)', () => {
    const resetButton = () => q<HTMLButtonElement>('.fmc-crud-reset-button');

    it('is disabled while there is nothing to reset, with the reason on the container and for the screen reader', async () => {
      await open();
      const container = q('.fmc-crud-reset');
      const reason = 'There are no filters to reset.';
      expect(resetButton().disabled).toBe(true);
      expect(container.classList).toContain('tooltip');
      expect(container.getAttribute('data-tip')).toBe(reason);
      expect(container.getAttribute('tabindex')).toBe('0');
      const id = resetButton().getAttribute('aria-describedby')!;
      expect(container.getAttribute('aria-describedby')).toBe(id);
      expect(q(`#${id}`).textContent?.trim()).toBe(reason);
      expect(q(`#${id}`).classList).toContain('sr-only');
      // niente `title` e niente pointer-events rimessi al pulsante
      expect(resetButton().hasAttribute('title')).toBe(false);
      expect(resetButton().className).not.toContain('pointer-events');
    });

    it('turns on when a filter changes, and puts the filters back to the starting ones', async () => {
      await create((h) => h.config.set({ ...CONFIG, defaultFilters: { status: 'A' } }));
      await answer();
      // I filtri di partenza non sono «filtri da togliere»
      expect(resetButton().disabled).toBe(true);
      await choose(statusSelect(), 'Closed');
      await answer();
      expect(resetButton().disabled).toBe(false);
      expect(q('.fmc-crud-reset').hasAttribute('data-tip')).toBe(false);
      expect(q('.fmc-crud-reset').classList).not.toContain('tooltip');
      expect(resetButton().hasAttribute('aria-describedby')).toBe(false);
      await click(resetButton());
      const request = listRequest();
      expect(param(request, 'status')).toBe('A');
      expect(param(request, 'page')).toBe('1');
      request.flush({ count: 2, results: ROWS });
      await settle();
      expect(statusSelect().textContent?.trim()).toBe('Active');
      expect(resetButton().disabled).toBe(true);
    });

    it('clears the text typed and goes to page 1', async () => {
      await open(ROWS, 60);
      await click(button('Page 2'));
      await answer(ROWS, 60);
      await typeInto(searchInput(), 'ros');
      await wait(450);
      await settle();
      const typed = listRequest();
      expect(param(typed, 'search')).toBe('ros');
      expect(param(typed, 'page')).toBe('1');
      typed.flush({ count: 2, results: ROWS });
      await settle();
      await click(resetButton());
      const request = listRequest();
      expect(request.request.params.has('search')).toBe(false);
      request.flush({ count: 2, results: ROWS });
      await settle();
      expect(searchInput().value).toBe('');
    });
  });

  describe('embedded (UI66)', () => {
    it('has no heading and no filter bar of its own, and sums the filters of the page', async () => {
      await create((h) => {
        h.config.set({ ...CONFIG, embedded: true, canCreate: false });
        h.external.set({ year: 2026 });
      });
      expect(q('h1')).toBeNull();
      expect(q('.fmc-crud-head')).toBeNull();
      expect(q('.fmc-crud-filters')).toBeNull();
      expect(q('.fmc-crud-new')).toBeNull();
      const request = listRequest();
      expect(param(request, 'year')).toBe('2026');
      expect(param(request, 'page')).toBe('1');
      request.flush({ count: 2, results: ROWS });
      await settle();
      expect(bodyRows()).toHaveLength(2);
    });

    it('goes back to page 1 and asks again when the filters of the page change', async () => {
      await create((h) => {
        h.config.set({ ...CONFIG, embedded: true, canCreate: false });
        h.external.set({ year: 2026 });
      });
      await answer(ROWS, 60);
      await click(button('Page 2'));
      await answer(ROWS, 60);
      host.external.set({ year: 2025 });
      await settle();
      const request = listRequest();
      expect(param(request, 'year')).toBe('2025');
      expect(param(request, 'page')).toBe('1');
      request.flush({ count: 2, results: ROWS });
      await settle();
    });

    it('keeps the new button, alone, when it can create', async () => {
      await create((h) => h.config.set({ ...CONFIG, embedded: true }));
      await answer();
      expect(q('.fmc-crud-toolbar .fmc-crud-new')).not.toBeNull();
      expect(q('.fmc-crud-head')).toBeNull();
    });

    it('lets the fixed params win over the filters of the page', async () => {
      await create((h) => {
        h.config.set({ ...CONFIG, embedded: true, fixedParams: { kind: 'fixed' } });
        h.external.set({ kind: 'page', year: 2026 });
      });
      const request = listRequest();
      expect(param(request, 'kind')).toBe('fixed');
      expect(param(request, 'year')).toBe('2026');
      request.flush({ count: 0, results: [] });
      await settle();
    });
  });

  describe('new and edit', () => {
    const optionsRequest = (url = 'api/clients/') => http.expectOne({ method: 'OPTIONS', url });
    const nameInput = () => q<HTMLInputElement>('fmc-meta-form [id$="-name"]');

    it('opens the form in a window from the metadata, with the name of the new record', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest().flush(META);
      await settle();
      expect(formDialog().hasAttribute('open')).toBe(true);
      expect(text('.fmc-form-dialog .fmc-dialog-title')).toBe('New client');
      expect(nameInput()).not.toBeNull();
    });

    it('saves a new record, closes the window, says so with a toast and reloads the list', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest().flush(META);
      await settle();
      await typeInto(nameInput(), 'Verdi');
      await click(q('.fmc-meta-submit'));
      const save = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(save.request.body).toEqual({ name: 'Verdi' });
      save.flush({ id: 3, name: 'Verdi' });
      await settle();
      expect(formDialog().hasAttribute('open')).toBe(false);
      expect(toasts()).toEqual(['Saved.']);
      expect(host.events.saved).toEqual([{ id: 3, name: 'Verdi' }]);
      await answer();
    });

    it('edits a record with its values, and sends only a PATCH to its address', async () => {
      await open();
      await click(button('Edit', bodyRows()[0]));
      optionsRequest('api/clients/1/').flush(META);
      await settle();
      expect(text('.fmc-form-dialog .fmc-dialog-title')).toBe('Edit client');
      expect(nameInput().value).toBe('Rossi');
      await typeInto(nameInput(), 'Rossi Srl');
      await click(q('.fmc-meta-submit'));
      const save = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(save.request.body).toEqual({ name: 'Rossi Srl' });
      save.flush({ id: 1, name: 'Rossi Srl' });
      await settle();
      expect(toasts()).toEqual(['Saved.']);
      await answer();
    });

    it('copies a record: a new one, with the values of the row', async () => {
      await create((h) => h.config.set({ ...CONFIG, canCopy: true }));
      await answer();
      await click(button('Copy', bodyRows()[0]));
      optionsRequest().flush(META);
      await settle();
      expect(text('.fmc-form-dialog .fmc-dialog-title')).toBe('New client');
      expect(nameInput().value).toBe('Rossi');
    });

    it('keeps the window open with the errors of the server on the field', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest().flush(META);
      await settle();
      await typeInto(nameInput(), 'Verdi');
      await click(q('.fmc-meta-submit'));
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush({ name: ['Already used.'] }, { status: 400, statusText: 'Bad request' });
      await settle();
      expect(formDialog().hasAttribute('open')).toBe(true);
      expect(text('.fmc-form-dialog .fmc-field-error')).toContain('Already used.');
      // The refusal has its visual toast, never the one of a save (U10)
      const shown = TestBed.inject(FmcToastService).messages();
      expect(shown.map((m) => [m.severity, m.announce])).toEqual([['error', false]]);
    });

    it('closes at once with Esc when nothing was written', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest().flush(META);
      await settle();
      escape(formDialog());
      await settle();
      expect(formDialog().hasAttribute('open')).toBe(false);
    });

    it('asks before closing with Esc when the form has changes, and keeps the form on «keep»', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest().flush(META);
      await settle();
      await typeInto(nameInput(), 'Verdi');
      escape(nameInput());
      await settle();
      const ask = q<HTMLDialogElement>('.fmc-form-dialog-confirm dialog');
      expect(ask.hasAttribute('open')).toBe(true);
      expect(ask.textContent).toContain('Close without saving?');
      expect(formDialog().hasAttribute('open')).toBe(true);
      await click(q('.fmc-form-dialog-keep'));
      expect(ask.hasAttribute('open')).toBe(false);
      expect(formDialog().hasAttribute('open')).toBe(true);
      expect(nameInput().value).toBe('Verdi');
      // e con «Annulla» del form chiede lo stesso, e chiude solo se si conferma
      await click(q('.fmc-meta-cancel'));
      expect(ask.hasAttribute('open')).toBe(true);
      await click(q('.fmc-form-dialog-discard'));
      expect(formDialog().hasAttribute('open')).toBe(false);
      http.expectNone({ method: 'POST', url: 'api/clients/' });
    });

    it('does not open its own window with externalForm: it asks the page', async () => {
      await create((h) => h.config.set({ ...CONFIG, externalForm: true, canCopy: true }));
      await answer();
      await click(q('.fmc-crud-new'));
      await click(button('Edit', bodyRows()[1]));
      await click(button('Copy', bodyRows()[0]));
      expect(host.events.create).toBe(1);
      expect(host.events.edit).toEqual([ROWS[1]]);
      expect(host.events.copy).toEqual([ROWS[0]]);
      http.expectNone({ method: 'OPTIONS', url: 'api/clients/' });
      expect(formDialog().hasAttribute('open')).toBe(false);
    });

    it('takes the suggestions of the configuration, else those of the texts (U41)', async () => {
      const tipOf = (selector: string) => q(selector).getAttribute('aria-description');
      await open();
      expect(tipOf('.fmc-crud-new')).toBe('Opens an empty form to add an item to the list.');
      await click(button('Reset access', bodyRows()[0]));
      expect(tipOf('.fmc-confirm-dialog-confirm')).toBe('Goes ahead with what this window asks.');
      await click(q('.fmc-confirm-dialog-cancel'));

      const [reset, ...others] = CONFIG.rowActions!;
      host.config.set({
        ...CONFIG,
        newTip: 'Opens the sheet of a new client.',
        rowActions: [
          { ...reset, confirm: { ...reset.confirm!, confirmTip: 'Signs the client out.' } },
          ...others,
        ],
      });
      await settle();
      lists().forEach((request) => request.flush({ count: ROWS.length, results: ROWS }));
      await settle();
      expect(tipOf('.fmc-crud-new')).toBe('Opens the sheet of a new client.');
      await click(button('Reset access', bodyRows()[0]));
      expect(tipOf('.fmc-confirm-dialog-confirm')).toBe('Signs the client out.');
    });

    it('hides new, edit and delete when the config turns them off', async () => {
      await create((h) =>
        h.config.set({ ...CONFIG, canCreate: false, canEdit: false, canDelete: false }),
      );
      await answer();
      expect(q('.fmc-crud-new')).toBeNull();
      expect(button('Edit')).toBeNull();
      expect(button('Delete')).toBeNull();
    });

    it('draws the conflicts of a 409 with the template of the page, and sends the confirmation', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest().flush(META);
      await settle();
      await typeInto(nameInput(), 'Verdi');
      await click(q('.fmc-meta-submit'));
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush(
          { detail: 'Some clients clash.', conflicts: [{ client: 'Alfa' }, { client: 'Beta' }] },
          { status: 409, statusText: 'Conflict' },
        );
      await settle();
      expect(qa('.conflicts li').map((li) => li.textContent)).toEqual(['Alfa', 'Beta']);
      await click(q('fmc-meta-form .fmc-confirm-dialog-confirm'));
      const again = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(again.request.body).toEqual({ name: 'Verdi', confirm: true });
      again.flush({ id: 3, name: 'Verdi' });
      await settle();
      expect(toasts()).toEqual(['Saved.']);
      await answer();
    });

    it('locks the fields of the open record, and sends none of them', async () => {
      const seen: unknown[] = [];
      const two = { ...META.actions!.PUT!, status: { type: 'string', label: 'Status' } };
      await create((h) =>
        h.config.set({
          ...CONFIG,
          form: {
            lockedFields: ['status'],
            lockedFieldsFor: (record) => {
              seen.push(record?.['id'] ?? null);
              return record?.['id'] === 1 ? ['name'] : [];
            },
          },
        }),
      );
      await answer();
      await click(button('Edit', bodyRows()[0]));
      optionsRequest('api/clients/1/').flush({ actions: { PUT: two } });
      await settle();
      expect(nameInput().disabled).toBe(true);
      expect(q<HTMLInputElement>('fmc-meta-form [id$="-status"]').disabled).toBe(true);
      await click(q('.fmc-meta-cancel'));

      await click(q('.fmc-crud-new'));
      optionsRequest().flush({ actions: { POST: two } });
      await settle();
      expect(nameInput().disabled).toBe(false);
      expect(q<HTMLInputElement>('fmc-meta-form [id$="-status"]').disabled).toBe(true);
      expect(seen).toContain(1);
      expect(seen).toContain(null);
    });

    it('tells who hosts it when the open form has unsaved changes', async () => {
      await open();
      const page = fixture.debugElement.children[0].componentInstance as FmcCrudPage<Row>;
      expect(page.unsavedChanges()).toBe(false);
      await click(q('.fmc-crud-new'));
      optionsRequest().flush(META);
      await settle();
      expect(page.unsavedChanges()).toBe(false);
      await typeInto(nameInput(), 'Verdi');
      expect(page.unsavedChanges()).toBe(true);
      await click(q('.fmc-meta-cancel'));
      await click(q('.fmc-form-dialog-discard'));
      expect(page.unsavedChanges()).toBe(false);
    });

    it('hands the rows of a list to the `fmcFormRows` template of the page (U33)', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest().flush({
        actions: {
          POST: {
            contacts: {
              type: 'field',
              label: 'Contacts',
              child: {
                type: 'nested object',
                children: { email: { type: 'email', label: 'Email' } },
              },
            },
          },
        },
      });
      await settle();
      await click(q('.own-add'));
      await click(q('.own-add'));
      expect(qa('.own-row')).toHaveLength(2);
      await click(q('.fmc-meta-submit'));
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush({ contacts: [{}, { email: ['Taken.'] }] }, { status: 400, statusText: 'Bad' });
      await settle();
      expect(qa('.own-error').map((e) => e.textContent)).toEqual(['', 'Taken.']);
      expect(qa('.own-nested').map((e) => e.textContent)).toEqual(['true', 'true']);
      await click(qa('.own-up')[1]);
      expect(qa('.own-error').map((e) => e.textContent)).toEqual(['Taken.', '']);
      await click(q('.own-remove'));
      expect(qa('.own-error').map((e) => e.textContent)).toEqual(['']);
    });

    it('puts the own content of a section of the page inside the form', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest().flush(META);
      await settle();
      await typeInto(nameInput(), 'Verdi');
      expect(text('.section-extra')).toBe('Own: Verdi');
    });
  });

  describe('delete', () => {
    it('asks first, with the name of the record, and does nothing on «Cancel»', async () => {
      await open();
      await click(button('Delete', bodyRows()[0]));
      expect(confirmDialog().hasAttribute('open')).toBe(true);
      expect(text('fmc-confirm-dialog .fmc-dialog-title')).toBe('Delete client?');
      expect(confirmDialog().textContent).toContain('Rossi will be deleted.');
      // eliminare è pericoloso: il focus parte su «Annulla»
      expect(document.activeElement?.classList).toContain('fmc-confirm-dialog-cancel');
      expect(q('.fmc-confirm-dialog-confirm').classList).toContain('btn-error');
      await click(q('.fmc-confirm-dialog-cancel'));
      expect(confirmDialog().hasAttribute('open')).toBe(false);
      http.expectNone({ method: 'DELETE', url: 'api/clients/1/' });
    });

    it('deletes on 204: closes, says so with a toast and reloads the list', async () => {
      await open();
      await click(button('Delete', bodyRows()[0]));
      await click(q('.fmc-confirm-dialog-confirm'));
      // in attesa: pulsanti spenti
      expect(q<HTMLButtonElement>('.fmc-confirm-dialog-confirm').disabled).toBe(true);
      http
        .expectOne({ method: 'DELETE', url: 'api/clients/1/' })
        .flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      expect(confirmDialog().hasAttribute('open')).toBe(false);
      expect(toasts()).toEqual(['Deleted.']);
      expect(host.events.removed).toEqual([ROWS[0]]);
      await answer([ROWS[1]]);
      expect(bodyRows()).toHaveLength(1);
    });

    it('shows the detail of the server in the window on 400 (records linked), and keeps it open', async () => {
      await open();
      await click(button('Delete', bodyRows()[0]));
      await click(q('.fmc-confirm-dialog-confirm'));
      http
        .expectOne({ method: 'DELETE', url: 'api/clients/1/' })
        .flush(
          { detail: 'It cannot be deleted: 3 activities are linked.' },
          { status: 400, statusText: 'Bad request' },
        );
      await settle();
      expect(confirmDialog().hasAttribute('open')).toBe(true);
      const alert = q('.fmc-confirm-dialog-error');
      expect(alert.getAttribute('role')).toBe('alert');
      expect(alert.textContent).toContain('3 activities are linked.');
      expect(q<HTMLButtonElement>('.fmc-confirm-dialog-confirm').disabled).toBe(false);
      expect(toasts()).toEqual(['It cannot be deleted: 3 activities are linked.']);
      expect(host.events.removed).toEqual([]);
      http.expectNone((r) => r.method === 'GET' && r.url === 'api/clients/');
    });

    it('uses the text of the package when the server gives no detail', async () => {
      await open();
      await click(button('Delete', bodyRows()[0]));
      await click(q('.fmc-confirm-dialog-confirm'));
      http
        .expectOne({ method: 'DELETE', url: 'api/clients/1/' })
        .flush('boom', { status: 500, statusText: 'Server error' });
      await settle();
      expect(q('.fmc-confirm-dialog-error').textContent).toContain('could not be deleted');
    });

    it('names the record with deleteName', async () => {
      await create((h) => h.config.set({ ...CONFIG, deleteName: (r) => `client n. ${r.id}` }));
      await answer();
      await click(button('Delete', bodyRows()[1]));
      expect(confirmDialog().textContent).toContain('client n. 2 will be deleted.');
    });

    it('puts the focus on «New» when the button that opened the window is gone with its row', async () => {
      await open();
      const trigger = button('Delete', bodyRows()[0]);
      trigger.focus();
      await click(trigger);
      await click(q('.fmc-confirm-dialog-confirm'));
      http
        .expectOne({ method: 'DELETE', url: 'api/clients/1/' })
        .flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      await answer([ROWS[1]]);
      expect(trigger.isConnected).toBe(false);
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement).toBe(q('.fmc-crud-new'));
    });

    it('puts the focus on the table when there is no «New» (embedded, read only)', async () => {
      await create((h) => h.config.set({ ...CONFIG, embedded: true, canCreate: false }));
      await answer();
      const trigger = button('Delete', bodyRows()[0]);
      trigger.focus();
      await click(trigger);
      await click(q('.fmc-confirm-dialog-confirm'));
      http
        .expectOne({ method: 'DELETE', url: 'api/clients/1/' })
        .flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      await answer([ROWS[1]]);
      expect(document.activeElement).toBe(q('.fmc-table-scroll'));
    });

    it('only asks the page with externalDelete: no window and no request', async () => {
      await create((h) => h.config.set({ ...CONFIG, externalDelete: true }));
      await answer();
      await click(button('Delete', bodyRows()[1]));
      expect(host.events.remove).toEqual([ROWS[1]]);
      expect(confirmDialog().hasAttribute('open')).toBe(false);
      http.expectNone((r) => r.method === 'DELETE');
    });

    it('reload({ restoreFocus: true }) puts the focus on «New» when the button of the page is gone', async () => {
      await create((h) => h.config.set({ ...CONFIG, externalDelete: true }));
      await answer();
      const trigger = button('Delete', bodyRows()[0]);
      trigger.focus();
      const page = fixture.debugElement.children[0].componentInstance as FmcCrudPage<Row>;
      page.reload({ restoreFocus: true });
      await settle();
      await answer([ROWS[1]]);
      expect(trigger.isConnected).toBe(false);
      expect(document.activeElement).toBe(q('.fmc-crud-new'));
    });

    it('gives the focus back to the button on «Cancel», and to «New» if the row went away meanwhile', async () => {
      await open();
      const trigger = button('Delete', bodyRows()[1]);
      trigger.focus();
      await click(trigger);
      await click(q('.fmc-confirm-dialog-cancel'));
      await wait(0);
      await settle();
      expect(document.activeElement).toBe(trigger);

      const gone = button('Delete', bodyRows()[0]);
      gone.focus();
      await click(gone);
      const page = fixture.debugElement.children[0].componentInstance as FmcCrudPage<Row>;
      page.reload();
      await settle();
      await answer([ROWS[1]]);
      expect(gone.isConnected).toBe(false);
      await click(q('.fmc-confirm-dialog-cancel'));
      await wait(0);
      await settle();
      expect(document.activeElement).toBe(q('.fmc-crud-new'));
    });
  });

  describe('row actions', () => {
    const reset = (index = 0) => button('Reset access', bodyRows()[index]);

    it('asks to confirm, then POSTs to the action of the record, says so and reloads', async () => {
      await open();
      await click(reset());
      expect(text('fmc-confirm-dialog .fmc-dialog-title')).toBe('Reset access?');
      expect(confirmDialog().textContent).toContain('Reset the access of Rossi?');
      expect(text('.fmc-confirm-dialog-confirm')).toBe('Reset');
      await click(q('.fmc-confirm-dialog-confirm'));
      const post = http.expectOne({ method: 'POST', url: 'api/clients/1/mfa-reset/' });
      post.flush({});
      await settle();
      expect(confirmDialog().hasAttribute('open')).toBe(false);
      expect(toasts()).toEqual(['Access reset.']);
      await answer();
    });

    it('shows the reason of a refusal in the window', async () => {
      await open();
      await click(reset());
      await click(q('.fmc-confirm-dialog-confirm'));
      http
        .expectOne({ method: 'POST', url: 'api/clients/1/mfa-reset/' })
        .flush({ detail: 'You cannot reset yourself.' }, { status: 403, statusText: 'Forbidden' });
      await settle();
      expect(confirmDialog().hasAttribute('open')).toBe(true);
      expect(q('.fmc-confirm-dialog-error').textContent).toContain('You cannot reset yourself.');
      expect(toasts()).toEqual(['You cannot reset yourself.']);
    });

    it('POSTs at once an action without confirmation, and tells a failure with a toast', async () => {
      await open();
      await click(button('Ping', bodyRows()[1]));
      expect(confirmDialog().hasAttribute('open')).toBe(false);
      http.expectOne({ method: 'POST', url: 'api/clients/2/ping/' }).flush({});
      await settle();
      expect(toasts()).toEqual(['Done.']);
      await answer();
      await click(button('Ping', bodyRows()[0]));
      http
        .expectOne({ method: 'POST', url: 'api/clients/1/ping/' })
        .flush({ detail: 'No way.' }, { status: 400, statusText: 'Bad request' });
      await settle();
      expect(toasts()).toEqual(['Done.', 'No way.']);
    });

    it('puts the focus on «New» when the button of the action is gone with its row', async () => {
      await open();
      const trigger = reset(0);
      trigger.focus();
      await click(trigger);
      await click(q('.fmc-confirm-dialog-confirm'));
      http.expectOne({ method: 'POST', url: 'api/clients/1/mfa-reset/' }).flush({});
      await settle();
      await answer([ROWS[1]]);
      expect(trigger.isConnected).toBe(false);
      expect(document.activeElement).toBe(q('.fmc-crud-new'));
    });

    it('does the same for an action without confirmation', async () => {
      await open();
      const trigger = button('Ping', bodyRows()[0]);
      trigger.focus();
      await click(trigger);
      http.expectOne({ method: 'POST', url: 'api/clients/1/ping/' }).flush({});
      await settle();
      await answer([ROWS[1]]);
      expect(trigger.isConnected).toBe(false);
      expect(document.activeElement).toBe(q('.fmc-crud-new'));
    });

    it('only emits an action the config does not handle', async () => {
      await open();
      await click(button('Note', bodyRows()[1]));
      expect(host.events.action.map((e) => [e.action.key, e.row.id])).toEqual([['note', 2]]);
      expect(confirmDialog().hasAttribute('open')).toBe(false);
      http.expectNone((r) => r.method === 'POST');
    });

    it('does not draw an action for a row where the config hides it, and says why a disabled one is', async () => {
      await create((h) =>
        h.config.set({
          ...CONFIG,
          rowActions: [
            {
              ...CONFIG.rowActions![0],
              visible: (r) => r.id !== 2,
              disabledReason: (r) => (r.id === 1 ? 'This is you.' : null),
            },
          ],
        }),
      );
      await answer();
      expect(button('Reset access', bodyRows()[1])).toBeNull();
      expect(bodyRows()[0].querySelector('.fmc-disabled-reason')!.getAttribute('data-tip')).toBe(
        'This is you.',
      );
      expect(button('Reset access', bodyRows()[0]).disabled).toBe(true);
    });
  });

  describe('download (D50)', () => {
    let saved: { name: string; blob: Blob | null }[];
    // `URL` è globale e sopravvive al file: le finte si tolgono, o il file che gira dopo nello
    // stesso processo se le trova al posto delle funzioni vere
    const originals = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

    afterEach(() => {
      URL.createObjectURL = originals.create;
      URL.revokeObjectURL = originals.revoke;
    });

    beforeEach(() => {
      saved = [];
      URL.createObjectURL = vi.fn(() => 'blob:x') as unknown as typeof URL.createObjectURL;
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        saved.push({ name: this.download, blob: null });
      });
    });

    const downloadButton = (index = 0) =>
      bodyRows()[index].querySelector<HTMLButtonElement>('.fmc-cell-download')!;

    it('GETs the file of the record and saves it with the name the backend gives', async () => {
      await open();
      await click(downloadButton());
      const get = http.expectOne({ method: 'GET', url: 'api/clients/1/download/' });
      expect(get.request.responseType).toBe('blob');
      get.flush(new Blob(['%PDF']), {
        headers: { 'Content-Disposition': 'attachment; filename="scheda-rossi.pdf"' },
      });
      await settle();
      expect(saved.map((s) => s.name)).toEqual(['scheda-rossi.pdf']);
    });

    it('falls back to a name of the package when the backend gives none', async () => {
      await open();
      await click(downloadButton());
      http.expectOne({ method: 'GET', url: 'api/clients/1/download/' }).flush(new Blob(['x']));
      await settle();
      expect(saved.map((s) => s.name)).toEqual(['download']);
    });

    it('asks downloadPath where the file is, and does nothing when it says null', async () => {
      await create((h) =>
        h.config.set({
          ...CONFIG,
          downloadPath: (e) => (e.row.id === 1 ? `documents/${e.row.file?.id}/download/` : null),
        }),
      );
      await answer();
      await click(downloadButton(1));
      http.expectNone((r) => r.method === 'GET' && r.url.includes('download'));
      await click(downloadButton(0));
      http.expectOne({ method: 'GET', url: 'api/documents/9/download/' }).flush(new Blob(['x']), {
        headers: { 'Content-Disposition': "attachment; filename*=UTF-8''fattura%20uno.pdf" },
      });
      await settle();
      expect(saved.map((s) => s.name)).toEqual(['fattura uno.pdf']);
    });

    it('tells a failure with a toast', async () => {
      await open();
      await click(downloadButton());
      http
        .expectOne({ method: 'GET', url: 'api/clients/1/download/' })
        .error(new ProgressEvent('error'), { status: 500, statusText: 'Server error' });
      await settle();
      expect(toasts()).toEqual(['The file could not be downloaded.']);
      expect(saved).toEqual([]);
    });
  });

  describe('a row with no id', () => {
    // Mai una richiesta a `clients/undefined/`: senza id non c'è un indirizzo
    const noId = { ...row(1, 'Senza id'), id: undefined } as unknown as Row;
    const none = () => http.expectNone((r) => r.url.includes('undefined'));

    it('does not delete: the window stays open and says so', async () => {
      await open([noId, ROWS[1]]);
      await click(button('Delete', bodyRows()[0]));
      await click(q('.fmc-confirm-dialog-confirm'));
      none();
      http.expectNone((r) => r.method === 'DELETE');
      expect(confirmDialog().hasAttribute('open')).toBe(true);
      expect(q('.fmc-confirm-dialog-error').textContent).toContain('could not be deleted');
      expect(q<HTMLButtonElement>('.fmc-confirm-dialog-confirm').disabled).toBe(false);
      expect(host.events.removed).toEqual([]);
    });

    it('does not run the action of the row, with the window or without: it says so', async () => {
      await open([noId, ROWS[1]]);
      await click(button('Reset access', bodyRows()[0]));
      await click(q('.fmc-confirm-dialog-confirm'));
      http.expectNone((r) => r.method === 'POST');
      expect(q('.fmc-confirm-dialog-error').textContent).toContain('could not be completed');
      await click(q('.fmc-confirm-dialog-cancel'));
      await click(button('Ping', bodyRows()[0]));
      http.expectNone((r) => r.method === 'POST');
      expect(toasts()).toEqual(['The operation could not be completed.']);
    });

    it('does not download: it says so', async () => {
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      await open([noId, ROWS[1]]);
      await click(bodyRows()[0].querySelector<HTMLButtonElement>('.fmc-cell-download')!);
      none();
      expect(toasts()).toEqual(['The file could not be downloaded.']);
    });

    it('does not download a record whose id is `..`: it says so', async () => {
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      const dots = { ...row(1, 'Punti'), id: '..' } as unknown as Row;
      await open([dots]);
      await click(bodyRows()[0].querySelector<HTMLButtonElement>('.fmc-cell-download')!);
      http.expectNone((r) => r.method === 'GET' && r.url.includes('download'));
      expect(toasts()).toEqual(['The file could not be downloaded.']);
    });

    it('writes an id with a slash as one segment of the address', async () => {
      const odd = { ...row(1, 'Strano'), id: 'a/b' } as unknown as Row;
      await open([odd]);
      await click(button('Delete', bodyRows()[0]));
      await click(q('.fmc-confirm-dialog-confirm'));
      http
        .expectOne({ method: 'DELETE', url: 'api/clients/a%2Fb/' })
        .flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      await answer([]);
    });
  });

  describe('exceptions of the page', () => {
    it('draws the cell the page wrote, with the row and the value', async () => {
      await open();
      expect(qa('.custom-name').map((n) => n.textContent)).toEqual(['Rossi!1', 'Bianchi!2']);
    });

    it('opens the detail of a row the page wrote', async () => {
      await create((h) => h.config.set({ ...CONFIG, table: { expandable: true } }));
      await answer();
      await click(button('Show or hide details of row 1'));
      expect(text('.detail')).toBe('Detail of Rossi');
    });

    it('emits the selection of the table', async () => {
      await create((h) => h.config.set({ ...CONFIG, table: { selectable: true } }));
      await answer();
      await click(qa<HTMLInputElement>('tbody input[type="checkbox"]')[1]);
      expect(host.events.selection.at(-1)).toEqual([ROWS[1]]);
    });
  });

  describe('the outcome of an action (U10)', () => {
    const head = () => q('fmc-crud-page > fmc-message');
    const headText = () => (head()?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const silent = () =>
      TestBed.inject(FmcToastService)
        .messages()
        .map((m) => [m.summary, (m as { announce?: boolean }).announce ?? true]);
    const save = async () => {
      await click(q('.fmc-crud-new'));
      http.expectOne({ method: 'OPTIONS', url: 'api/clients/' }).flush(META);
      await settle();
      await typeInto(q<HTMLInputElement>('fmc-meta-form [id$="-name"]'), 'Verdi');
      await click(q('.fmc-meta-submit'));
      http.expectOne({ method: 'POST', url: 'api/clients/' }).flush({ id: 3, name: 'Verdi' });
      await settle();
      await answer();
    };

    it('says a save in the head of the page and with a toast, announced once', async () => {
      await open();
      await save();
      expect(headText()).toBe('Saved.');
      expect(head().querySelector('[role="status"]')!.textContent).toContain('Saved.');
      // The message is the one announced: the toast with the same words is only visual
      expect(silent()).toEqual([['Saved.', false]]);
      // The form inside the window says nothing of its own
      expect(qa('fmc-meta-form fmc-message').map((m) => m.textContent!.trim())).not.toContain(
        'Saved.',
      );
    });

    it('drops the success at the next action, and keeps an error until then', async () => {
      await open();
      await save();
      await click(button('Ping', bodyRows()[0]));
      expect(headText()).toBe('');
      http
        .expectOne({ method: 'POST', url: 'api/clients/1/ping/' })
        .flush({ detail: 'No way.' }, { status: 400, statusText: 'Bad request' });
      await settle();
      expect(head().querySelector('[role="alert"]')!.textContent).toContain('No way.');
      TestBed.inject(FmcToastService).clear();
      await settle();
      expect(headText()).toBe('No way.');
      await click(button('Delete', bodyRows()[0]));
      expect(headText()).toBe('');
      await click(q('.fmc-confirm-dialog-cancel'));
    });

    it('keeps the message through a sort, a filter or a change of page', async () => {
      await open(ROWS, 100);
      await click(button('Ping', bodyRows()[0]));
      http.expectOne({ method: 'POST', url: 'api/clients/1/ping/' }).flush({});
      await settle();
      await answer(ROWS, 100);
      await choose(statusSelect(), 'Active');
      await answer(ROWS, 100);
      expect(headText()).toBe('Done.');
    });

    it('closes the message with its X and puts the focus on «New»', async () => {
      await open();
      await save();
      const close = head().querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
      close.focus();
      await click(close);
      expect(headText()).toBe('');
      expect(document.activeElement).toBe(q('.fmc-crud-new'));
    });

    it('keeps the box of a list that cannot be loaded, with a visual toast', async () => {
      await create();
      listRequest().flush('boom', { status: 500, statusText: 'Server error' });
      await settle();
      expect(q('.fmc-crud-error').textContent).toContain('The list could not be loaded.');
      expect(silent()).toEqual([['The list could not be loaded.', false]]);
      // Not twice in the page
      expect(headText()).toBe('');
    });

    it('says the refusal of a confirmation in its window and with a visual toast', async () => {
      await open();
      await click(button('Delete', bodyRows()[0]));
      await click(q('.fmc-confirm-dialog-confirm'));
      http
        .expectOne({ method: 'DELETE', url: 'api/clients/1/' })
        .flush({ detail: 'Linked.' }, { status: 400, statusText: 'Bad request' });
      await settle();
      expect(head()).not.toBeNull();
      expect(headText()).toBe('');
      expect(silent()).toEqual([['Linked.', false]]);
    });

    it('announces the outcome once, with the toast container in the page', async () => {
      const toast = TestBed.createComponent(FmcToast);
      document.body.appendChild(toast.nativeElement);
      try {
        await open();
        await save();
        await toast.whenStable();
        const announced = Array.from(
          document.querySelectorAll('[role="status"], [role="alert"], [aria-live]'),
        )
          .flatMap((region) => Array.from(region.querySelectorAll('p')))
          .filter((p) => !p.closest('[aria-hidden="true"]') && p.textContent!.includes('Saved.'));
        expect(new Set(announced).size).toBe(1);
        expect((toast.nativeElement as HTMLElement).textContent).toContain('Saved.');
      } finally {
        toast.nativeElement.remove();
      }
    });

    it('puts the message at the head of an embedded list', async () => {
      await create((h) => h.config.set({ ...CONFIG, embedded: true }));
      await answer();
      expect(q('fmc-crud-page').firstElementChild!.tagName).toBe('FMC-MESSAGE');
    });
  });

  describe('leaving while a write is on its way', () => {
    const optionsRequest = (url = 'api/clients/1/') => http.expectOne({ method: 'OPTIONS', url });
    const messages = () =>
      TestBed.inject(FmcToastService)
        .messages()
        .map((m) => [m.severity, m.summary]);
    const confirm = () => q<HTMLButtonElement>('.fmc-confirm-dialog-confirm');
    // Only the page goes: what it asked stays on its way
    const leave = () => fixture.destroy();

    it('lets a deletion reach its end, and says it with the name of the record', async () => {
      await open();
      await click(button('Delete', bodyRows()[0]));
      await click(confirm());
      const request = http.expectOne({ method: 'DELETE', url: 'api/clients/1/' });
      leave();
      expect(request.cancelled).toBe(false);
      request.flush(null, { status: 204, statusText: 'No content' });
      expect(messages()).toEqual([['success', 'Rossi: Deleted.']]);
      expect(host.events.removed).toEqual([]);
      expect(lists()).toEqual([]);
    });

    it('tells `removedAway` of the config, only after the page is left and on success', async () => {
      const heard: Row[] = [];
      await create((h) => h.config.set({ ...CONFIG, removedAway: (gone) => heard.push(gone) }));
      await answer();
      const remove = async (index: number, id: number) => {
        await click(button('Delete', bodyRows()[index]));
        await click(confirm());
        return http.expectOne({ method: 'DELETE', url: `api/clients/${id}/` });
      };
      (await remove(0, 1)).flush(null, { status: 204, statusText: 'No content' });
      await settle();
      await answer();
      // The page was there: `(removed)` told it
      expect(heard).toEqual([]);
      const request = await remove(1, 2);
      leave();
      request.flush(null, { status: 204, statusText: 'No content' });
      expect(heard).toEqual([ROWS[1]]);
    });

    it('says the deletion also when `removedAway` of the site fails', async () => {
      const failure = new Error('site');
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const removedAway = () => {
        throw failure;
      };
      await create((h) => h.config.set({ ...CONFIG, removedAway }));
      await answer();
      await click(button('Delete', bodyRows()[0]));
      await click(confirm());
      const request = http.expectOne({ method: 'DELETE', url: 'api/clients/1/' });
      leave();
      request.flush(null, { status: 204, statusText: 'No content' });
      expect(messages()).toEqual([['success', 'Rossi: Deleted.']]);
      expect(error).toHaveBeenCalledWith(failure);
      error.mockRestore();
    });

    it('says a refused deletion with the reason of the server', async () => {
      await open();
      await click(button('Delete', bodyRows()[1]));
      await click(confirm());
      const request = http.expectOne({ method: 'DELETE', url: 'api/clients/2/' });
      leave();
      request.flush({ detail: 'Linked records.' }, { status: 400, statusText: 'x' });
      expect(messages()).toEqual([['error', 'Bianchi: Linked records.']]);
    });

    it('says the end of a row action, confirmed or not', async () => {
      await open();
      await click(button('Reset access', bodyRows()[0]));
      await click(confirm());
      await click(button('Ping', bodyRows()[1]));
      const reset = http.expectOne({ method: 'POST', url: 'api/clients/1/mfa-reset/' });
      const ping = http.expectOne({ method: 'POST', url: 'api/clients/2/ping/' });
      leave();
      expect(reset.cancelled || ping.cancelled).toBe(false);
      reset.flush({});
      ping.flush('boom', { status: 500, statusText: 'x' });
      expect(messages()).toEqual([
        ['success', 'Rossi: Access reset.'],
        ['error', 'Bianchi: The operation could not be completed.'],
      ]);
    });

    it('says nothing of the writes still away once the toasts have been cleared', async () => {
      await open();
      await click(button('Delete', bodyRows()[0]));
      await click(confirm());
      await click(button('Ping', bodyRows()[1]));
      const remove = http.expectOne({ method: 'DELETE', url: 'api/clients/1/' });
      const ping = http.expectOne({ method: 'POST', url: 'api/clients/2/ping/' });
      leave();
      TestBed.inject(FmcToastService).clear();
      remove.flush(null, { status: 204, statusText: 'No content' });
      ping.flush({});
      expect(messages()).toEqual([]);
    });

    it('names a saved record with `form.recordName`, from the values sent', async () => {
      const form = {
        recordName: (values: Readonly<Record<string, unknown>>) => `N ${values['name']}`,
      };
      await create((h) => h.config.set({ ...CONFIG, form }));
      await answer();
      await click(q('.fmc-crud-new'));
      optionsRequest('api/clients/').flush(META);
      await settle();
      await typeInto(q<HTMLInputElement>('fmc-meta-form [id$="-name"]'), 'Verdi');
      await click(q('.fmc-meta-submit'));
      const request = http.expectOne({ method: 'POST', url: 'api/clients/' });
      leave();
      request.flush({ id: 9 });
      expect(messages()).toEqual([['success', 'N Verdi: Saved.']]);
    });

    it('cancels what only reads: the list and a download', async () => {
      await open();
      await click(q('tbody .fmc-cell-download'));
      const download = http.expectOne({ method: 'GET', url: 'api/clients/1/download/' });
      await choose(statusSelect(), 'Closed');
      const list = listRequest();
      leave();
      expect([download.cancelled, list.cancelled]).toEqual([true, true]);
    });

    it('lets a save reach its end, with the name of the record and nothing more', async () => {
      await open();
      await click(button('Edit', bodyRows()[0]));
      optionsRequest().flush(META);
      await settle();
      await typeInto(q<HTMLInputElement>('fmc-meta-form [id$="-name"]'), 'Rossi SRL');
      await click(q('.fmc-meta-submit'));
      const request = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      leave();
      expect(request.cancelled).toBe(false);
      request.flush({ id: 1 });
      expect(messages()).toEqual([['success', 'Rossi: Saved.']]);
      expect(host.events.saved).toEqual([]);
    });

    it('reloads and tells the host when only the window was closed while it saved', async () => {
      await open();
      await click(q('.fmc-crud-new'));
      optionsRequest('api/clients/').flush(META);
      await settle();
      await typeInto(q<HTMLInputElement>('fmc-meta-form [id$="-name"]'), 'Verdi');
      await click(q('.fmc-meta-submit'));
      const request = http.expectOne({ method: 'POST', url: 'api/clients/' });
      // Nothing to lose: the save goes on, so Esc closes with no question
      escape(q('fmc-meta-form input'));
      await settle();
      expect(q('.fmc-form-dialog-confirm dialog[open]')).toBeNull();
      expect(q('fmc-meta-form')).toBeNull();
      expect(request.cancelled).toBe(false);
      request.flush({ id: 9 });
      await settle();
      expect(messages()).toEqual([['success', 'Verdi: Saved.']]);
      expect(host.events.saved).toEqual([{ id: 9 }]);
      await answer();
    });
  });

  describe('details of a row (canView)', () => {
    it('opens a read-only window with the columns as the table writes them', async () => {
      await create((h) => h.config.set({ ...CONFIG, canView: true }));
      await answer();
      await click(button('View', bodyRows()[0]));
      expect(text('fmc-crud-page > fmc-dialog .fmc-dialog-title')).toBe('Details of client');
      const pairs = qa('.fmc-crud-detail-item').map((item) => [
        item.querySelector('dt')?.textContent?.trim(),
        item.querySelector('dd')?.textContent?.trim(),
      ]);
      expect(pairs[0]).toEqual(['Name', 'Rossi']);
      expect(pairs[1]).toEqual(['Status', 'A']);
      // il file non si ripete nel dettaglio
      expect(pairs.map((p) => p[0])).not.toContain('File');
    });

    it('says who and when at its end, without repeating it among the rows (U40)', async () => {
      const columns: FmcCrudConfig<Row>['columns'] = [
        { key: 'name', label: 'Name' },
        { key: 'created_by', label: 'Author' },
        { key: 'created_at', label: 'Made on', type: 'datetime' },
        // An id is not a name: the stamp leaves it to the columns
        { key: 'updated_by', label: 'Editor id' },
      ];
      await create((h) => h.config.set({ ...CONFIG, canView: true, columns }));
      await answer([
        {
          ...ROWS[0],
          created_by: 'anna',
          created_at: '2026-03-05T10:30:00',
          updated_by: 7,
        } as unknown as Row,
      ]);
      await click(button('View', bodyRows()[0]));
      expect(text('fmc-crud-page > fmc-dialog fmc-record-stamp')).toContain('Created by anna on');
      expect(text('fmc-crud-page > fmc-dialog fmc-record-stamp')).not.toContain('Updated');
      expect(qa('.fmc-crud-detail-item dt').map((dt) => dt.textContent!.trim())).toEqual([
        'Name',
        'Editor id',
      ]);
    });
  });
});
