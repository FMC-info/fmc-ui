import { registerLocaleData } from '@angular/common';
import localeIt from '@angular/common/locales/it';
import { Component, LOCALE_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FmcDataTable } from './data-table';
import { fmcTableMinWidth } from './table-logic';
import { FmcCell, FmcLeadingCell, FmcRowDetail } from './table-templates';
import { FMC_TABLE_TEXTS, FMC_TABLE_TEXTS_EN } from '@fmc/ui/texts';
import type {
  FmcColumn,
  FmcDownloadEvent,
  FmcRowActionEvent,
  FmcTableOptions,
} from './table-types';

registerLocaleData(localeIt);

interface Row {
  id: number;
  name: string;
  amount: string;
  when: string;
  month: string;
  status: string;
  statusText: string;
  done: boolean;
  sent: boolean;
  doc: { id: number; filename: string } | null;
  files: { id: number; title: string }[];
  tags: string[];
  team: { name: string };
  site: string;
  logo: string;
}

const row = (id: number, name: string, extra: Partial<Row> = {}): Row => ({
  id,
  name,
  amount: '1234.5',
  when: '2026-03-05T09:07:00',
  month: '2026-03-05',
  status: 'P',
  statusText: 'Pending',
  done: true,
  sent: false,
  doc: { id: 9, filename: 'f.pdf' },
  files: [
    { id: 1, title: 'CU 2025' },
    { id: 2, title: 'CU 2024' },
  ],
  tags: ['a', 'b'],
  team: { name: 'Blue' },
  site: '/page',
  logo: '/logo.png',
  ...extra,
});

const ROWS: Row[] = [
  row(1, 'Rossi', { sent: true }),
  row(2, 'Bianchi', { doc: null, files: [], tags: [], status: 'C', statusText: 'Closed' }),
  row(3, 'Verdi'),
];

const COLUMNS: FmcColumn<Row>[] = [
  {
    key: 'name',
    label: 'Name',
    bold: true,
    sub: 'team.name',
    help: 'The family name of the client',
  },
  { key: 'amount', label: 'Amount', type: 'money' },
  {
    key: 'when',
    label: 'When',
    type: 'datetimestack',
    stateKey: 'status',
    labelKey: 'statusText',
    states: { P: 'warning', C: 'success' },
  },
  { key: 'month', label: 'Month', type: 'month' },
  {
    key: 'status',
    label: 'State',
    type: 'state',
    labelKey: 'statusText',
    states: { P: 'warning', C: 'success' },
  },
  {
    key: 'status',
    label: 'Dot',
    type: 'dot',
    labelKey: 'statusText',
    states: { P: 'warning', C: 'success' },
  },
  { key: 'done', label: 'Done', type: 'badge' },
  { key: 'site', label: 'Site', type: 'link', linkLabel: 'Open site' },
  { key: 'doc', label: 'Document', type: 'download', linkLabel: 'Get' },
  { key: 'files', label: 'Files', type: 'downloads' },
  { key: 'tags', label: 'Tags', type: 'list' },
  { key: 'logo', label: 'Logo', type: 'image' },
];

@Component({
  imports: [FmcDataTable, FmcCell, FmcRowDetail, FmcLeadingCell],
  template: `
    <fmc-data-table
      [columns]="columns()"
      [rows]="rows()"
      [options]="options()"
      [loading]="loading()"
      (view)="events.view.push($event)"
      (copyRow)="events.copy.push($event)"
      (edit)="events.edit.push($event)"
      (remove)="events.remove.push($event)"
      (rowAction)="events.action.push($event)"
      (download)="events.download.push($event)"
      (selectionChange)="events.selection.push($event)"
    >
      @if (customName()) {
        <ng-template fmcCell="name" let-row let-value="value" let-i="index">
          <button type="button" class="inner-button" (click)="innerClicks = innerClicks + 1">
            {{ value }}-{{ row.id }}-{{ i }}
          </button>
          <input class="inner-input" type="text" />
        </ng-template>
      }
      <ng-template fmcRowDetail let-row>
        <p class="detail">Detail of {{ row.name }}</p>
      </ng-template>
      @if (leading()) {
        <ng-template fmcLeadingCell let-row let-i="index">
          <span class="lead">{{ row.id }}/{{ i }}</span>
        </ng-template>
      }
    </fmc-data-table>
  `,
})
class Host {
  readonly columns = signal<FmcColumn<Row>[]>(COLUMNS);
  readonly rows = signal<Row[]>(ROWS);
  readonly options = signal<FmcTableOptions<Row>>({ label: 'Clients' });
  readonly loading = signal(false);
  readonly customName = signal(false);
  readonly leading = signal(false);
  innerClicks = 0;
  readonly events = {
    view: [] as Row[],
    copy: [] as Row[],
    edit: [] as Row[],
    remove: [] as Row[],
    action: [] as FmcRowActionEvent<Row>[],
    download: [] as FmcDownloadEvent<Row>[],
    selection: [] as Row[][],
  };
}

// Il ResizeObserver non c'è in jsdom: un falso che ricorda le sue richiamate e un layout finto
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly observe = vi.fn();
  readonly disconnect = vi.fn();
  constructor(readonly callback: () => void) {
    FakeResizeObserver.instances.push(this);
  }
}

describe('@fmc/ui/table, FmcDataTable', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;

  const root = () => fixture.nativeElement as HTMLElement;
  const q = <E extends Element = HTMLElement>(selector: string, from: ParentNode = root()) =>
    from.querySelector(selector) as E;
  const qa = <E extends Element = HTMLElement>(selector: string, from: ParentNode = root()) =>
    Array.from(from.querySelectorAll(selector)) as E[];
  const dataRows = () => qa<HTMLTableRowElement>('tbody tr.fmc-table-row');
  const flat = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();

  async function update(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function setup(options: FmcTableOptions<Row> = { label: 'Clients' }): Promise<void> {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'it' }] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    host.options.set(options);
    await update();
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    FakeResizeObserver.instances = [];
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    delete proto['scrollWidth'];
    delete proto['clientWidth'];
  });

  describe('structure and names', () => {
    it('renders a named region around the table, and names it once', async () => {
      await setup({ label: 'Clients' });
      const region = q('.fmc-table-scroll');
      expect(region.getAttribute('role')).toBe('region');
      expect(region.getAttribute('aria-label')).toBe('Clients');
      // lo stesso nome sulla tabella si annuncerebbe due volte
      expect(q('table').hasAttribute('aria-label')).toBe(false);
      expect(q('table').hasAttribute('aria-labelledby')).toBe(false);
      expect(qa('thead th').every((th) => th.getAttribute('scope') === 'col')).toBe(true);
    });

    it('keeps the region out of the Tab order when the table fits, but reachable from code', async () => {
      await setup({ label: 'Clients' });
      const region = q('.fmc-table-scroll');
      expect(region.getAttribute('tabindex')).toBe('-1');
      // il focus ci arriva da codice (chi ospita la tabella lo rimette dopo un'eliminazione)
      document.body.appendChild(root());
      try {
        const table = fixture.debugElement.query(By.directive(FmcDataTable))
          .componentInstance as FmcDataTable<Row>;
        table.focus();
        expect(document.activeElement).toBe(region);
      } finally {
        root().remove();
      }
    });

    it('falls back to the default name when the options have none', async () => {
      await setup({});
      expect(q('.fmc-table-scroll').getAttribute('aria-label')).toBe('Table');
    });

    it('takes the name and the other texts from the texts token', async () => {
      TestBed.configureTestingModule({
        providers: [
          { provide: LOCALE_ID, useValue: 'it' },
          { provide: FMC_TABLE_TEXTS, useValue: { ...FMC_TABLE_TEXTS_EN, empty: 'Nessun dato.' } },
        ],
      });
      fixture = TestBed.createComponent(Host);
      fixture.componentInstance.rows.set([]);
      await update();
      expect(flat(q('.fmc-table-empty').textContent)).toBe('Nessun dato.');
    });

    it('sets the minimum width of the table from its columns', async () => {
      await setup();
      expect(q('table').style.getPropertyValue('--fmc-table-min')).toBe(
        `${fmcTableMinWidth(COLUMNS)}px`,
      );
    });

    it('adds the width of the action, selection and expansion columns', async () => {
      await setup({ canEdit: true, canDelete: true, selectable: true, expandable: true });
      expect(q('table').style.getPropertyValue('--fmc-table-min')).toBe(
        `${fmcTableMinWidth(COLUMNS, { actions: 2, selectable: true, expander: true })}px`,
      );
    });

    it('shows the empty text, the options text first', async () => {
      await setup({ emptyText: 'No clients yet.' });
      host.rows.set([]);
      await update();
      expect(flat(q('.fmc-table-empty').textContent)).toBe('No clients yet.');
      expect(q('.fmc-table-empty td').getAttribute('colspan')).toBe(String(COLUMNS.length));
    });

    it('shows the wait with no rows, and marks the region busy over the rows it has', async () => {
      await setup();
      host.rows.set([]);
      host.loading.set(true);
      await update();
      expect(q('.fmc-table-empty .loading')).not.toBeNull();
      expect(q('.fmc-table-scroll').getAttribute('aria-busy')).toBe('true');
      expect(flat(q('[role="status"]').textContent)).toBe('Loading…');

      host.rows.set(ROWS);
      await update();
      expect(q('.fmc-table-empty')).toBeNull();
      expect(q('tbody').classList).toContain('fmc-table-busy');
      expect(dataRows().length).toBe(3);

      host.loading.set(false);
      await update();
      expect(q('.fmc-table-scroll').hasAttribute('aria-busy')).toBe(false);
      expect(flat(q('[role="status"]').textContent)).toBe('');
    });
  });

  describe('a mark beside a badge (badgeNote)', () => {
    const TIP = 'Changed after it was sent';
    const note = (item: Row) =>
      item.sent ? { text: 'Outdated', icon: 'info-circle', tip: TIP, below: true } : null;
    const noted = (column: Partial<FmcColumn<Row>>): FmcColumn<Row>[] => [
      {
        key: 'status',
        label: 'State',
        type: 'state',
        labelKey: 'statusText',
        states: { P: 'warning', C: 'success' },
        ...column,
      },
    ];
    const cell = (index: number) => q('td', dataRows()[index]);
    const show = async (columns: FmcColumn<Row>[], options: FmcTableOptions<Row> = {}) => {
      await setup(options);
      host.columns.set(columns);
      await update();
    };

    it.each<[string, Partial<FmcColumn<Row>>]>([
      ['a state', {}],
      ['a yes/no badge', { key: 'done', type: 'badge' }],
      ['the badge under a date', { key: 'when', type: 'datetimestack', stateKey: 'status' }],
    ])('draws it beside %s, only in the rows that have one', async (_what, column) => {
      await show(noted({ ...column, badgeNote: note }));
      const mark = q('.fmc-badge-note', cell(0));
      expect(flat(mark.textContent)).toBe('Outdated');
      expect(q('i.bi-info-circle', mark).getAttribute('aria-hidden')).toBe('true');
      expect(mark.classList).toContain('fmc-badge-note-info');
      expect(q('.fmc-badge-noted', cell(0)).classList).toContain('fmc-badge-noted-below');
      expect(q('.fmc-badge-noted > .badge', cell(0))).not.toBeNull();
      expect(mark.getAttribute('tabindex')).toBe('0');
      expect(cell(1).querySelector('.fmc-badge-noted')).toBeNull();
    });

    it.each([
      ['a text and a sentence', { text: 'Outdated', tip: TIP }, `Outdated: ${TIP}`],
      ['an icon and a sentence', { icon: 'clock', tip: TIP }, TIP],
    ])('is a stop of Tab with a name with %s', async (_what, given, name) => {
      await show(noted({ badgeNote: () => given }));
      const mark = q('.fmc-badge-note', cell(0));
      expect(mark.getAttribute('tabindex')).toBe('0');
      expect(mark.getAttribute('role')).toBe('img');
      expect(mark.getAttribute('aria-label')).toBe(name);
      // Said once: no second copy beside the mark, no description on it
      expect(cell(0).querySelector('.sr-only')).toBeNull();
      expect(mark.hasAttribute('aria-description')).toBe(false);
    });

    it.each([
      ['a text alone', { text: 'Outdated' }],
      ['an icon alone', { icon: 'clock' }],
    ])('is plain content and no stop of Tab with %s', async (_what, given) => {
      await show(noted({ badgeNote: () => given }));
      const mark = q('.fmc-badge-note', cell(0));
      expect(mark.hasAttribute('tabindex')).toBe(false);
      expect(mark.hasAttribute('role')).toBe(false);
      expect(mark.hasAttribute('aria-label')).toBe(false);
      expect(flat(mark.textContent)).toBe('text' in given ? given.text : '');
    });

    it('leaves the cell as it was where there is no note', async () => {
      await show(noted({}));
      const plain = cell(1).innerHTML;
      host.columns.set(noted({ badgeNote: note }));
      await update();
      // Only the comments of the template engine differ
      const clean = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '');
      expect(clean(cell(1).innerHTML)).toBe(clean(plain));
    });

    it('takes an icon alone and a colour, with no bubble, stop of Tab or line of its own', async () => {
      await show(noted({ badgeNote: () => ({ icon: 'clock', variant: 'warning' as const }) }));
      const mark = q('.fmc-badge-note', cell(0));
      expect(mark.classList).toContain('fmc-badge-note-warning');
      expect(mark.hasAttribute('tabindex')).toBe(false);
      expect(mark.hasAttribute('data-fmc-no-toggle')).toBe(false);
      expect(cell(0).querySelector('.sr-only')).toBeNull();
      expect(q('.fmc-badge-noted', cell(0)).classList).not.toContain('fmc-badge-noted-below');
    });

    it('does not open the row when the mark with a bubble is clicked', async () => {
      await show(noted({ badgeNote: note }), { expandable: true });
      q('.fmc-badge-note', dataRows()[0]).click();
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
    });
  });

  describe('cells by type, with the it locale', () => {
    beforeEach(async () => {
      await setup();
    });

    const cells = () => qa('td', dataRows()[0]);

    it('writes money, the date with the time under it and the month', () => {
      const by = (label: string) => cells().find((td) => td.dataset['label'] === label)!;
      // Fra cifre e simbolo c'è uno spazio che non va a capo
      expect(flat(by('Amount').textContent).replace(/\s/g, ' ')).toBe('1.234,50 €');
      expect(flat(by('Month').textContent)).toBe('mar 2026');
      const [date, time] = qa('span', by('When'));
      expect(date.textContent).toBe('05/03/2026');
      expect(time.textContent).toBe('09:07');
    });

    it('shows the state as a badge with the colour of its code, and the dot as colour plus text', () => {
      const [state] = qa(
        '.badge',
        cells().find((td) => td.dataset['label'] === 'State')!,
      );
      expect(state.classList).toContain('fmc-badge-warning');
      expect(state.classList).toContain('badge');
      expect(flat(state.textContent)).toBe('Pending');
      const dotCell = cells().find((td) => td.dataset['label'] === 'Dot')!;
      expect(q('.fmc-dot', dotCell).classList).toContain('fmc-dot-warning');
      expect(q('.fmc-dot', dotCell).getAttribute('aria-hidden')).toBe('true');
      expect(flat(q('.sr-only', dotCell).textContent)).toBe('Pending');
    });

    it('shows the state under the date as a badge', () => {
      const when = cells().find((td) => td.dataset['label'] === 'When')!;
      expect(flat(q('.badge', when).textContent)).toBe('Pending');
      expect(q('.badge', when).classList).toContain('fmc-badge-warning');
    });

    it('shows a yes/no badge, a link, a list, the second text and an image', () => {
      const by = (label: string) => cells().find((td) => td.dataset['label'] === label)!;
      expect(flat(by('Done').textContent)).toBe('Yes');
      expect(q('.fmc-badge-success', by('Done'))).not.toBeNull();
      expect(q<HTMLAnchorElement>('a', by('Site')).getAttribute('href')).toBe('/page');
      expect(flat(q('a', by('Site')).textContent)).toBe('Open site');
      expect(qa('div > div', by('Tags')).map((d) => d.textContent)).toEqual(['a', 'b']);
      expect(q('strong', by('Name')).textContent).toBe('Rossi');
      expect(flat(q('.fmc-cell-muted', by('Name')).textContent)).toBe('Blue');
      expect(q<HTMLImageElement>('img', by('Logo')).getAttribute('alt')).toBe('');
    });

    it('shows a dash where a download or a list has nothing', () => {
      const second = qa('td', dataRows()[1]);
      const by = (label: string) => second.find((td) => td.dataset['label'] === label)!;
      expect(flat(by('Document').textContent)).toBe('—');
      expect(q('button', by('Document'))).toBeNull();
      expect(flat(by('Files').textContent)).toBe('—');
      expect(flat(by('Tags').textContent)).toBe('—');
    });

    it('gives the head the same alignment as the cells', () => {
      const heads = qa('thead th');
      const amount = heads.find((th) => th.textContent?.includes('Amount'))!;
      expect(amount.classList).toContain('text-right');
      const money = cells().find((td) => td.dataset['label'] === 'Amount')!;
      expect(money.classList).toContain('text-right');
      expect(money.classList).toContain('whitespace-nowrap');
    });
  });

  describe('custom cells, leading cell and row class', () => {
    it('lets fmcCell replace the cell of a column, with the row, the value and the position', async () => {
      await setup();
      host.customName.set(true);
      await update();
      const first = qa<HTMLButtonElement>('.inner-button');
      expect(first.map((b) => flat(b.textContent))).toEqual([
        'Rossi-1-0',
        'Bianchi-2-1',
        'Verdi-3-2',
      ]);
      // La colonna dopo non cambia
      expect(flat(qa('td', dataRows()[0])[1].textContent).replace(/\s/g, ' ')).toBe('1.234,50 €');
    });

    it('adds a leading cell, with a hidden name in the header', async () => {
      await setup({ leadingLabel: 'Order' });
      host.leading.set(true);
      await update();
      expect(flat(q('thead th.fmc-table-leading .sr-only').textContent)).toBe('Order');
      expect(qa('tbody td.fmc-table-leading .lead').map((l) => flat(l.textContent))).toEqual([
        '1/0',
        '2/1',
        '3/2',
      ]);
      expect(q('.fmc-detail-row')).toBeNull();
      expect(qa('thead th').length).toBe(COLUMNS.length + 1);
    });

    it('adds the classes the options give to a row', async () => {
      await setup({ rowClass: (r) => (r.sent ? 'line-through' : null) });
      expect(dataRows().map((r) => r.classList.contains('line-through'))).toEqual([
        true,
        false,
        false,
      ]);
    });

    it('alternates the rows by position', async () => {
      await setup();
      expect(dataRows().map((r) => r.classList.contains('fmc-row-striped'))).toEqual([
        false,
        true,
        false,
      ]);
    });
  });

  describe('responsive modes', () => {
    it('puts the label of the column on every cell, for the cards', async () => {
      await setup({ mobile: 'cards' });
      expect(q('table').classList).toContain('fmc-table-cards');
      const labels = qa('td', dataRows()[0]).map((td) => td.dataset['label']);
      expect(labels).toEqual(COLUMNS.map((c) => c.label));
    });

    it('scrolls by default, without the cards class', async () => {
      await setup();
      expect(q('table').classList).not.toContain('fmc-table-cards');
    });
  });

  describe('row actions and the reason of a disabled one (UI65)', () => {
    const OPTIONS: FmcTableOptions<Row> = {
      rowActions: [
        {
          key: 'send',
          label: 'Send',
          icon: 'send',
          variant: 'primary',
          disabledReason: (r) => (r.sent ? 'Already sent, it cannot be sent again' : null),
        },
        {
          key: 'resend',
          label: 'Send again',
          icon: 'arrow-repeat',
          reasonDisplay: 'text',
          disabledReason: (r) => (r.sent ? null : 'Nothing to send again'),
        },
        { key: 'hidden', label: 'Hidden', icon: 'x', visible: (r) => r.id === 2 },
      ],
      canView: true,
      canCopy: true,
      canEdit: true,
      canDelete: true,
    };

    beforeEach(async () => {
      await setup(OPTIONS);
    });

    const actionsOf = (index: number) => q('td.fmc-table-actions', dataRows()[index]);

    it('puts a disabled action in a container with the tip, focusable, and keeps the button disabled', () => {
      const tip = q('span.tooltip.fmc-disabled-reason', actionsOf(0));
      expect(tip.getAttribute('data-tip')).toBe('Already sent, it cannot be sent again');
      expect(tip.getAttribute('tabindex')).toBe('0');
      const button = q<HTMLButtonElement>('button', tip);
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('aria-label')).toBe('Send');
    });

    it('also writes the reason in a hidden text that the button points to', () => {
      const tip = q('span.tooltip', actionsOf(0));
      const button = q('button', tip);
      const id = button.getAttribute('aria-describedby')!;
      expect(id).toBeTruthy();
      const hidden = q(`#${id}`, root());
      expect(hidden.classList).toContain('sr-only');
      expect(hidden.textContent).toBe('Already sent, it cannot be sent again');
      expect(tip.contains(hidden)).toBe(true);
    });

    it('gives every disabled action its own id, rows and actions apart', () => {
      const ids = qa('.sr-only[id], .fmc-disabled-reason[id]', root()).map((e) => e.id);
      expect(ids.length).toBeGreaterThanOrEqual(3);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('never relies on the title: no title anywhere in the table', () => {
      expect(qa('[title]').length).toBe(0);
    });

    it('shows the reason as visible text next to the button when asked, linked with aria-describedby', () => {
      const cell = actionsOf(1);
      const text = q('.fmc-disabled-reason:not(.tooltip)', cell);
      expect(text.textContent).toBe('Nothing to send again');
      expect(text.classList).not.toContain('sr-only');
      const button = q<HTMLButtonElement>('button[aria-describedby]', cell);
      expect(button.getAttribute('aria-describedby')).toBe(text.id);
      expect(button.disabled).toBe(true);
      expect(q('.tooltip', cell)).toBeNull();
    });

    it('draws an enabled action as a plain button with no tip and no description', () => {
      const cell = actionsOf(1);
      const button = qa<HTMLButtonElement>('button', cell).find(
        (b) => b.getAttribute('aria-label') === 'Send',
      )!;
      expect(button.disabled).toBe(false);
      expect(button.hasAttribute('aria-describedby')).toBe(false);
      expect(button.closest('.tooltip')).toBeNull();
    });

    it('hides an action where visible() says no', () => {
      const labels = (index: number) =>
        qa('button', actionsOf(index)).map((b) => b.getAttribute('aria-label'));
      expect(labels(0)).not.toContain('Hidden');
      expect(labels(1)).toContain('Hidden');
    });

    it('emits nothing for a disabled action, and the row with the action for an enabled one', () => {
      qa<HTMLButtonElement>('button', actionsOf(0))[0].click();
      expect(host.events.action.length).toBe(0);

      const enabled = qa<HTMLButtonElement>('button', actionsOf(1)).find(
        (b) => b.getAttribute('aria-label') === 'Send',
      )!;
      enabled.click();
      expect(host.events.action.length).toBe(1);
      expect(host.events.action[0].row).toBe(ROWS[1]);
      expect(host.events.action[0].action.key).toBe('send');
    });

    it('draws the own actions in order and emits the row', () => {
      const labels = qa('button', actionsOf(2)).map((b) => b.getAttribute('aria-label'));
      expect(labels).toEqual(['Send', 'Send again', 'View', 'Copy', 'Edit', 'Delete']);
      for (const name of ['View', 'Copy', 'Edit', 'Delete']) {
        qa<HTMLButtonElement>('button', actionsOf(2))
          .find((b) => b.getAttribute('aria-label') === name)!
          .click();
      }
      expect(host.events.view).toEqual([ROWS[2]]);
      expect(host.events.copy).toEqual([ROWS[2]]);
      expect(host.events.edit).toEqual([ROWS[2]]);
      expect(host.events.remove).toEqual([ROWS[2]]);
    });

    it('has no actions column when there is nothing to do', async () => {
      host.options.set({});
      await update();
      expect(q('th.fmc-table-actions')).toBeNull();
      expect(qa('td.fmc-table-actions').length).toBe(0);
    });

    it('lets a predicate decide per row whether an own action exists', async () => {
      host.options.set({ canEdit: (r) => r.id !== 2 });
      await update();
      expect(qa('button[aria-label="Edit"]').length).toBe(2);
    });

    it('keeps an own edit or delete the row cannot do, disabled, with its reason like any other action', async () => {
      host.options.set({
        canEdit: true,
        canDelete: (r) => r.id !== 3,
        editDisabledReason: (r) => (r.id === 1 ? 'Only a superuser' : null),
        deleteDisabledReason: () => 'It is you',
      });
      await update();
      const edit = q<HTMLButtonElement>('button[aria-label="Edit"]', actionsOf(0));
      expect(edit.disabled).toBe(true);
      expect(edit.closest('.tooltip')?.getAttribute('data-tip')).toBe('Only a superuser');
      expect(q(`#${edit.getAttribute('aria-describedby')}`, root()).textContent).toBe(
        'Only a superuser',
      );
      edit.click();
      expect(host.events.edit).toEqual([]);

      const free = q<HTMLButtonElement>('button[aria-label="Edit"]', actionsOf(1));
      expect(free.disabled).toBe(false);
      expect(q<HTMLButtonElement>('button[aria-label="Delete"]', actionsOf(1)).disabled).toBe(true);
      // A reason does not bring back a button that `canDelete` hides
      expect(q('button[aria-label="Delete"]', actionsOf(2))).toBeNull();
    });
  });

  describe('opening the detail of a row', () => {
    const OPTIONS: FmcTableOptions<Row> = {
      expandable: true,
      canEdit: true,
      rowName: (r) => r.name,
    };

    it('always has a button with aria-expanded, so the click on the row is never the only way', async () => {
      await setup(OPTIONS);
      const buttons = qa('button.fmc-expander');
      expect(buttons.length).toBe(3);
      expect(buttons.every((b) => b.getAttribute('aria-expanded') === 'false')).toBe(true);
      expect(buttons[0].getAttribute('aria-label')).toBe('Show or hide details of row Rossi');

      buttons[0].click();
      await update();
      expect(qa('button.fmc-expander')[0].getAttribute('aria-expanded')).toBe('true');
      const detail = q('.fmc-detail-row');
      expect(flat(detail.textContent)).toBe('Detail of Rossi');
      expect(qa('button.fmc-expander')[0].getAttribute('aria-controls')).toBe(detail.id);
      expect(qa('button.fmc-expander')[1].hasAttribute('aria-controls')).toBe(false);

      qa('button.fmc-expander')[0].click();
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
      expect(qa('button.fmc-expander')[0].getAttribute('aria-expanded')).toBe('false');
    });

    it('opens and closes the row with a click on a cell, one row at a time by default', async () => {
      await setup(OPTIONS);
      qa('td', dataRows()[0])[2].click();
      await update();
      expect(qa('.fmc-detail-row').length).toBe(1);
      expect(flat(q('.fmc-detail-row').textContent)).toBe('Detail of Rossi');
      expect(dataRows()[0].classList).toContain('fmc-row-expanded');

      qa('td', dataRows()[1])[2].click();
      await update();
      expect(qa('.fmc-detail-row').length).toBe(1);
      expect(flat(q('.fmc-detail-row').textContent)).toBe('Detail of Bianchi');
      expect(dataRows()[0].classList).not.toContain('fmc-row-expanded');

      qa('td', dataRows()[1])[2].click();
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
    });

    it('keeps several rows open in multiple mode', async () => {
      await setup({ ...OPTIONS, expandMode: 'multiple' });
      qa('td', dataRows()[0])[2].click();
      qa('td', dataRows()[1])[2].click();
      await update();
      expect(qa('.fmc-detail-row').map((r) => flat(r.textContent))).toEqual([
        'Detail of Rossi',
        'Detail of Bianchi',
      ]);
      qa('td', dataRows()[0])[2].click();
      await update();
      expect(qa('.fmc-detail-row').length).toBe(1);
    });

    it('does not open from the actions, the selection, a link, a button or a field', async () => {
      await setup({ ...OPTIONS, selectable: true });
      host.customName.set(true);
      await update();
      const first = dataRows()[0];
      q('.fmc-table-actions', first).click();
      q('.fmc-table-actions button', first).click();
      q('.fmc-table-select', first).click();
      q('.fmc-table-select input', first).click();
      q('.inner-button', first).click();
      q('.inner-input', first).click();
      // jsdom non naviga: il clic sul link si ferma qui, dopo che la riga lo ha visto
      const link = q('a', first);
      link.addEventListener('click', (event) => event.preventDefault());
      link.click();
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
      expect(host.innerClicks).toBe(1);
      expect(host.events.edit).toEqual([ROWS[0]]);
    });

    it('opens it from the expand button only once per click', async () => {
      await setup(OPTIONS);
      qa('button.fmc-expander')[2].click();
      await update();
      expect(qa('.fmc-detail-row').length).toBe(1);
    });

    it('opens only the rows that expandableWhen allows, and clicking the others does nothing', async () => {
      await setup({ ...OPTIONS, expandableWhen: (r) => r.id !== 2 });
      expect(qa('button.fmc-expander').length).toBe(2);
      expect(dataRows()[1].classList).not.toContain('fmc-row-expandable');
      qa('td', dataRows()[1])[2].click();
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
    });

    it('closes the rows that leave the table', async () => {
      await setup(OPTIONS);
      qa('td', dataRows()[0])[2].click();
      await update();
      host.rows.set([ROWS[1], ROWS[2]]);
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
      host.rows.set(ROWS);
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
    });

    it('does not make rows expandable without the option', async () => {
      await setup({});
      expect(q('button.fmc-expander')).toBeNull();
      qa('td', dataRows()[0])[2].click();
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
    });
  });

  describe('selection', () => {
    const OPTIONS: FmcTableOptions<Row> = {
      selectable: true,
      selectableRow: (r) => r.id !== 3,
      rowName: (r) => r.name,
    };
    const header = () => q<HTMLInputElement>('thead .fmc-table-select input');
    const boxes = () => qa<HTMLInputElement>('tbody .fmc-table-select input');
    const last = () => host.events.selection[host.events.selection.length - 1];

    it('names the boxes, and leaves out the rows that cannot be chosen', async () => {
      await setup(OPTIONS);
      expect(header().getAttribute('aria-label')).toBe('Select all rows');
      expect(boxes().map((b) => b.getAttribute('aria-label'))).toEqual([
        'Select row Rossi',
        'Select row Bianchi',
      ]);
      expect(qa('tbody .fmc-table-select')[2].querySelector('input')).toBeNull();
    });

    it('emits the chosen rows and shows the header as partly or fully checked', async () => {
      await setup(OPTIONS);
      boxes()[0].click();
      await update();
      expect(last()).toEqual([ROWS[0]]);
      expect(header().checked).toBe(false);
      expect(header().indeterminate).toBe(true);
      expect(dataRows()[0].classList).toContain('fmc-row-selected');

      boxes()[1].click();
      await update();
      expect(last()).toEqual([ROWS[0], ROWS[1]]);
      expect(header().checked).toBe(true);
      expect(header().indeterminate).toBe(false);

      boxes()[0].click();
      await update();
      expect(last()).toEqual([ROWS[1]]);
    });

    it('chooses all the eligible rows and then none, from the header', async () => {
      await setup(OPTIONS);
      header().click();
      await update();
      expect(last()).toEqual([ROWS[0], ROWS[1]]);
      expect(boxes().every((b) => b.checked)).toBe(true);
      header().click();
      await update();
      expect(last()).toEqual([]);
      expect(boxes().some((b) => b.checked)).toBe(false);
    });

    it('drops the rows that leave the table from the selection, and says so', async () => {
      await setup(OPTIONS);
      boxes()[0].click();
      boxes()[1].click();
      await update();
      host.rows.set([ROWS[1], ROWS[2]]);
      await update();
      expect(last()).toEqual([ROWS[1]]);
    });

    it('clears the selection on request', async () => {
      await setup(OPTIONS);
      boxes()[0].click();
      await update();
      fixture.debugElement.query(By.directive(FmcDataTable)).componentInstance.clearSelection();
      await update();
      expect(last()).toEqual([]);
      expect(boxes()[0].checked).toBe(false);
    });

    it('has no selection column without the option', async () => {
      await setup({});
      expect(q('.fmc-table-select')).toBeNull();
    });
  });

  describe('downloads', () => {
    it('emits the row, the column and the document of a download', async () => {
      await setup();
      const cell = qa('td', dataRows()[0]).find((td) => td.dataset['label'] === 'Document')!;
      q('button', cell).click();
      expect(host.events.download.length).toBe(1);
      const event = host.events.download[0];
      expect(event.row).toBe(ROWS[0]);
      expect(event.column.key).toBe('doc');
      expect(event.doc).toEqual({ id: 9, filename: 'f.pdf' });
      expect(flat(q('button', cell).textContent)).toBe('Get');
    });

    it('draws a button for every document, named by its title, and emits the chosen one', async () => {
      await setup();
      const cell = qa('td', dataRows()[0]).find((td) => td.dataset['label'] === 'Files')!;
      const buttons = qa<HTMLButtonElement>('button', cell);
      expect(buttons.map((b) => flat(b.textContent))).toEqual(['CU 2025', 'CU 2024']);
      buttons[1].click();
      expect(host.events.download[0].doc).toEqual({ id: 2, title: 'CU 2024' });
      expect(host.events.download[0].column.key).toBe('files');
    });

    it('does not open the row when a download is clicked', async () => {
      await setup({ expandable: true });
      const cell = qa('td', dataRows()[0]).find((td) => td.dataset['label'] === 'Document')!;
      q('button', cell).click();
      await update();
      expect(q('.fmc-detail-row')).toBeNull();
    });
  });

  describe('the twin scroll bar', () => {
    function layout(scrollWidth: number, clientWidth: number): void {
      Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
        configurable: true,
        get: () => scrollWidth,
      });
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
        configurable: true,
        get: () => clientWidth,
      });
    }
    const notify = () => FakeResizeObserver.instances.forEach((o) => o.callback());

    it('is not there when everything fits, and never needs a ResizeObserver to render', async () => {
      // jsdom non ha ResizeObserver: la tabella si disegna lo stesso
      await setup();
      expect(q('.fmc-table-proxy')).toBeNull();
      expect(dataRows().length).toBe(3);
    });

    it('shows up when there is something to scroll, as wide as the table, and goes away again', async () => {
      vi.stubGlobal('ResizeObserver', FakeResizeObserver);
      layout(1000, 1000);
      await setup();
      expect(FakeResizeObserver.instances.length).toBe(1);
      expect(q('.fmc-table-proxy')).toBeNull();
      // Ci sta tutta: la regione non è una sosta in più per la tastiera
      expect(q('.fmc-table-scroll').getAttribute('tabindex')).toBe('-1');

      layout(1200, 400);
      notify();
      await update();
      const proxy = q('.fmc-table-proxy');
      expect(proxy).not.toBeNull();
      expect(proxy.getAttribute('aria-hidden')).toBe('true');
      expect(q('.fmc-table-proxy-rail', proxy).style.width).toBe('1200px');
      // La barra del contenitore sta nascosta, ma con qualcosa da scorrere la regione è nel Tab
      expect(q('.fmc-table-scroll').getAttribute('tabindex')).toBe('0');

      layout(400, 400);
      notify();
      await update();
      expect(q('.fmc-table-proxy')).toBeNull();
      expect(q('.fmc-table-scroll').getAttribute('tabindex')).toBe('-1');
    });

    it('measures once even without a ResizeObserver, so a wide table is still reachable', async () => {
      layout(1200, 400);
      await setup();
      expect(q('.fmc-table-scroll').getAttribute('tabindex')).toBe('0');
      expect(q('.fmc-table-proxy')).not.toBeNull();
    });

    it('stops watching when the table is destroyed', async () => {
      vi.stubGlobal('ResizeObserver', FakeResizeObserver);
      layout(500, 500);
      await setup();
      const [observer] = FakeResizeObserver.instances;
      fixture.destroy();
      expect(observer.disconnect).toHaveBeenCalled();
    });
  });
});
