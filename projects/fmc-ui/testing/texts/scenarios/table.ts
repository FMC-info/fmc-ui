import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  FmcDataTable,
  FmcLeadingCell,
  FmcRowDetail,
  type FmcColumn,
  type FmcTableOptions,
} from '@fmc/ui/table';
import type { Scenario } from '../scenario';
import { must, mustAll } from './helpers';

interface Row {
  id: number;
  name: string;
  amount: string;
  qty: number;
  when: string;
  day: string;
  month: string;
  status: string;
  statusText: string;
  done: boolean;
  doc: { id: number; filename: string } | null;
  files: { id: number; title: string }[];
  tags: string[];
  team: { name: string };
  site: string;
  logo: string;
  icon: string;
  note: string;
}

const ROWS: Row[] = [
  {
    id: 1,
    name: '‹Rossi›',
    amount: '1234.5',
    qty: 12,
    when: '2026-03-05T09:07:00',
    day: '2026-03-05',
    month: '2026-03-05',
    status: 'P',
    statusText: '‹Pending›',
    done: true,
    doc: { id: 9, filename: '‹f.pdf›' },
    files: [
      { id: 1, title: '‹CU 2025›' },
      { id: 2, title: '‹CU 2024›' },
    ],
    tags: ['‹a›', '‹b›'],
    team: { name: '‹Blue›' },
    site: '/page',
    logo: '/logo.png',
    icon: 'bell',
    note: '‹Some note›',
  },
  {
    id: 2,
    name: '‹Bianchi›',
    amount: '',
    qty: 0,
    when: '',
    day: '',
    month: '',
    status: 'C',
    statusText: '‹Closed›',
    done: false,
    doc: null,
    files: [],
    tags: [],
    team: { name: '' },
    site: '',
    logo: '',
    icon: 'x',
    note: '',
  },
];

const STATES = { P: 'warning', C: 'success' } as const;

const COLUMNS: FmcColumn<Row>[] = [
  {
    key: 'name',
    label: '‹Name›',
    bold: true,
    sub: 'team.name',
    help: '‹The family name›',
    sortable: true,
  },
  { key: 'amount', label: '‹Amount›', type: 'money', emptyLabel: '‹No amount›' },
  { key: 'qty', label: '‹Quantity›', type: 'number', suffix: '‹ h›' },
  { key: 'day', label: '‹Day›', type: 'date', emptyLabel: '‹No day›' },
  {
    key: 'when',
    label: '‹When›',
    type: 'datetimestack',
    stateKey: 'status',
    labelKey: 'statusText',
    states: STATES,
  },
  { key: 'when', label: '‹Date and time›', type: 'datetime' },
  { key: 'month', label: '‹Month›', type: 'month' },
  { key: 'status', label: '‹State›', type: 'state', labelKey: 'statusText', states: STATES },
  { key: 'status', label: '‹Dot›', type: 'dot', labelKey: 'statusText', states: STATES },
  {
    key: 'done',
    label: '‹Done›',
    type: 'badge',
    badgeNote: (row) => (row.done ? { text: '‹Old›', icon: 'info-circle', tip: '‹Why›' } : null),
  },
  { key: 'done', label: '‹Own badge›', type: 'badge', trueLabel: '‹Right›', falseLabel: '‹Wrong›' },
  { key: 'icon', label: '‹Icon›', type: 'icon' },
  { key: 'site', label: '‹Link›', type: 'link', linkLabel: '‹Open site›', emptyLabel: '‹No site›' },
  { key: 'doc', label: '‹Download›', type: 'download' },
  {
    key: 'doc',
    label: '‹Own download›',
    type: 'download',
    linkLabel: '‹Get›',
    emptyLabel: '‹No file›',
  },
  { key: 'files', label: '‹Files›', type: 'downloads', emptyLabel: '‹No files›' },
  { key: 'tags', label: '‹Tags›', type: 'list', emptyLabel: '‹No tags›' },
  { key: 'logo', label: '‹Logo›', type: 'image' },
  {
    key: 'note',
    label: '‹Formatted›',
    format: (value) => `‹${String(value)}›`,
    emptyLabel: '‹No note›',
  },
];

const PLAIN: FmcTableOptions<Row> = { label: '‹Clients›' };

const FULL: FmcTableOptions<Row> = {
  label: '‹Clients›',
  rowName: (row) => row.name,
  selectable: true,
  expandable: true,
  leadingLabel: '‹Handle›',
  canView: true,
  canCopy: true,
  canEdit: true,
  canDelete: (row) => row.id === 1,
  rowActions: [
    {
      key: 'reset',
      label: '‹Reset access›',
      tip: '‹What the reset does›',
      icon: 'shield-x',
      disabledReason: (row) => (row.id === 2 ? '‹Not allowed on a closed client›' : null),
    },
    {
      key: 'note',
      label: '‹Send note›',
      tip: (row) => `‹Writes a note to ${row.id}›`,
      icon: 'chat',
      reasonDisplay: 'text',
      disabledReason: (row) => (row.id === 2 ? '‹The client has no email›' : null),
    },
  ],
};

@Component({
  imports: [FmcDataTable, FmcRowDetail, FmcLeadingCell],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-data-table
      [columns]="columns"
      [rows]="rows()"
      [options]="options()"
      [loading]="loading()"
      [ordering]="ordering()"
    >
      <ng-template fmcRowDetail let-row
        ><p>‹Detail› {{ row.name }}</p></ng-template
      >
      <ng-template fmcLeadingCell let-row><span>‹Lead›</span></ng-template>
    </fmc-data-table>
  `,
})
class TableHost {
  protected readonly columns = COLUMNS;
  readonly rows = signal<Row[]>([]);
  readonly options = signal<FmcTableOptions<Row>>(PLAIN);
  readonly loading = signal(true);
  readonly ordering = signal('');
}

const dataTable: Scenario = {
  component: 'FmcDataTable',
  async run(ctx) {
    const fixture = await ctx.mount(TableHost);
    const host = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('loading, no rows yet');

    host.loading.set(false);
    await ctx.check('empty');
    host.options.set({ ...PLAIN, emptyText: '‹Nothing here›' });
    await ctx.check('empty, with its own text');
    host.options.set({});
    await ctx.check('no name given to the table: the default one');

    host.options.set(FULL);
    host.rows.set(ROWS);
    await ctx.check('rows: every type of column, actions with a reason, selection column');

    host.loading.set(true);
    await ctx.check('reloading, with the rows in place');
    host.loading.set(false);

    must<HTMLInputElement>(root, '.fmc-table-select input').click();
    await ctx.settle();
    must(root, 'tr.fmc-row-selected');
    await ctx.check('all rows selected');
    must<HTMLButtonElement>(root, '.fmc-expander').click();
    await ctx.settle();
    must(root, 'tr.fmc-detail-row');
    await ctx.check('a row expanded');
    mustAll<HTMLButtonElement>(root, '.fmc-table-sort')[0].click();
    host.ordering.set('name');
    await ctx.check('sorted ascending');
    host.ordering.set('-name');
    await ctx.check('sorted descending');
    host.options.set({ ...FULL, mobile: 'cards' });
    await ctx.check('cards on the phone');
  },
};

export const tableScenarios: readonly Scenario[] = [dataTable];
