import { FmcLogDetail, FmcLogsPage, type FmcLogDetailData, type FmcLogRow } from '@fmc/ui/log';
import { FMC_LOG_TEXTS_EN } from '@fmc/ui/texts';
import type { Scenario } from '../scenario';
import { must, mustAll } from './helpers';

// Log data is marked: the backend already wrote it; the changes table titles come from tokens.

const FULL: FmcLogDetailData = {
  action: 'update',
  info: '‹Changed the address›',
  changes: [
    { field: 'street', label: '‹Street›', old: '‹Via Roma›', new: '‹Via Rosa›' },
    // Without a label the field name is shown, which is backend data
    { field: '‹note›', old: null, new: '‹Added›' },
    { field: 'vat', label: '‹VAT›', old: true, new: false },
    // A foreign key with the name of the record, and a hidden value
    {
      field: 'folder',
      label: '‹Folder›',
      old: 3,
      new: null,
      old_display: '‹Contracts›',
      new_display: null,
    },
    { field: 'code', label: '‹Code›', old: '[REDACTED]', new: '‹token› [REDACTED]' },
  ],
  data: { '‹key›': '‹value›', '‹link›': 4, '‹other›': { '‹a›': 1 } },
  data_display: { '‹link›': '‹Linked›' },
  data_labels: { '‹key›': '‹Key›', '‹other›.‹a›': '‹A›' },
};

const REFUSED: FmcLogDetailData = {
  action: '‹rejected›',
  reasons: [
    { field: '‹vat›', label: '‹VAT number›', code: '‹required›', message: '‹Required.›' },
    { label: '‹Invoices›', code: '‹protected›', count: 3 },
    { code: 'more', count: 2 },
  ],
};

const logDetail: Scenario = {
  component: 'FmcLogDetail',
  async run(ctx) {
    const fixture = await ctx.mount(FmcLogDetail, {
      detail: FULL,
      severity: 'I',
      message: '‹Message›',
    });
    await ctx.check('action, info, changes and data');

    fixture.componentRef.setInput('detail', REFUSED);
    fixture.componentRef.setInput('severity', 'W');
    await ctx.check('the reasons of a refusal');

    // Every known code, whose meaning is a text of the token
    fixture.componentRef.setInput('detail', {
      reasons: Object.keys(FMC_LOG_TEXTS_EN.reasonCodes).map((code) => ({ code })),
    });
    await ctx.check('the meaning of every known code');

    fixture.componentRef.setInput('detail', { changes: FULL.changes });
    fixture.componentRef.setInput('severity', 'E');
    fixture.componentRef.setInput('message', null);
    await ctx.check('changes only');

    fixture.componentRef.setInput('detail', { action: 'create' });
    await ctx.check('a creation, action only');

    fixture.componentRef.setInput('detail', { action: 'delete' });
    await ctx.check('a deletion, action only');

    fixture.componentRef.setInput('detail', {});
    await ctx.check('nothing to show');
  },
};

const row = (id: number, over: Partial<FmcLogRow> = {}): FmcLogRow => ({
  id,
  code: '‹REGCL02I›',
  domain_display: '‹Registry›',
  object_display: '‹Customers›',
  severity: 'W',
  severity_display: '‹Warning›',
  entity: '‹registry.Customer›',
  entity_display: '‹Customer›',
  object_id: '12',
  record_name: '‹Alpha›',
  action: 'delete',
  summary: '‹Summary›',
  message: '‹Message›',
  created_by: null,
  created_by_name: '',
  created_at: '2026-12-09T10:30:00',
  detail: REFUSED,
  ...over,
});

// Rows with no name of the author: the page says what kind of author it was
const ROWS: FmcLogRow[] = [
  row(1, { author_kind: 'user', created_by: 9 }),
  row(2, {
    author_kind: 'anonymous',
    detail: FULL,
    record_name: '[REDACTED]',
    message: '‹Message› [REDACTED]',
  }),
  row(3, { author_kind: 'command' }),
  row(4, { author_kind: 'system', record_name: null, object_id: '' }),
  row(5),
];

const CHOICES = {
  domains: [{ value: 'REG', label: '‹Registry›' }],
  objects: [{ value: 'CL', label: '‹Customers›' }],
  severities: [{ value: 'W', label: '‹Warning›' }],
  entities: [{ value: 'registry.Customer', label: '‹Customer›' }],
  users: [{ value: 7, label: '‹anna›' }],
};

const logsPage: Scenario = {
  component: 'FmcLogsPage',
  async run(ctx) {
    const choices = () => ctx.http.expectOne((r) => r.url === 'api/logs/choices/');
    const list = () => ctx.http.expectOne((r) => r.url === 'api/logs/');

    // Action and record id are filters only when the address sets them
    const fixture = await ctx.mount(FmcLogsPage, {
      config: { path: 'logs/' },
      initialFilters: { action: '‹delete›', object_id: '12' },
    });
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('waiting for the choices of the filters');
    choices().flush(CHOICES);
    await ctx.settle();
    list().flush({ count: ROWS.length, results: ROWS });
    await ctx.settle();
    await ctx.check('the list, with the filters');
    for (const combobox of mustAll(root, '.fmc-crud-filters [role="combobox"]')) {
      combobox.click();
      await ctx.check('the list of a filter is open');
    }
    must(root, '.fmc-crud-filters [aria-expanded="true"]').click();
    await ctx.settle();
    must<HTMLButtonElement>(root, '.fmc-expander').click();
    await ctx.check('a row open on its detail');
    fixture.destroy();

    const failed = await ctx.mount(FmcLogsPage, { config: { path: 'logs/' } });
    choices().flush({}, { status: 500, statusText: 'Error' });
    await ctx.settle();
    list().flush({ count: 0, results: [] });
    await ctx.settle();
    must(failed.nativeElement as HTMLElement, '.fmc-logs-notice');
    await ctx.check('the choices could not be loaded, and no row');
  },
};

export const logScenarios: readonly Scenario[] = [logDetail, logsPage];
