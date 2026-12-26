import { DeferBlockState } from '@angular/core/testing';
import { FmcCrudPage, type FmcCrudConfig } from '@fmc/ui/crud';
import type { FmcFormMetadata } from '@fmc/ui/meta-form';
import { chooseOption, optionLabels } from '@fmc/ui/testing';
import type { Scenario, ScenarioContext } from '../scenario';
import { captureDownloads, must, mustAll, typeInto } from './helpers';

interface Row {
  id: number;
  name: string;
  status: string;
  file: { id: number; filename: string } | null;
}

const ROWS: Row[] = [
  { id: 1, name: '‹Rossi›', status: '‹Active›', file: { id: 9, filename: '‹f.pdf›' } },
  { id: 2, name: '‹Bianchi›', status: '‹Closed›', file: null },
];

const CONFIG: FmcCrudConfig<Row> = {
  title: '‹Clients›',
  subtitle: '‹The registry›',
  path: 'clients/',
  singular: '‹client›',
  paginated: true,
  pageSize: 25,
  canView: true,
  canCopy: true,
  columns: [
    { key: 'name', label: '‹Name›', sortable: true },
    { key: 'status', label: '‹Status›' },
    { key: 'file', label: '‹File›', type: 'download' },
  ],
  filters: [
    { key: 'search', label: '‹Search›' },
    { key: 'free', label: '‹Free›', type: 'search' },
    {
      key: 'kind',
      label: '‹Kind›',
      type: 'select',
      options: [
        { value: 'a', label: '‹Alpha›' },
        { value: 'b', label: '‹Beta›' },
      ],
    },
    { key: 'day', label: '‹Day›', type: 'date' },
    { key: 'from', label: '‹Created›', type: 'datetime-range', keyTo: 'to' },
  ],
  rowActions: [
    {
      key: 'reset',
      label: '‹Reset access›',
      icon: 'shield-x',
      tip: '‹What the reset does›',
      action: 'mfa-reset',
      confirm: { title: '‹Reset access?›', message: '‹Reset the access of {name}›', danger: true },
    },
    { key: 'ping', label: '‹Ping›', tip: '‹What the ping does›', icon: 'bell', action: 'ping' },
    { key: 'note', label: '‹Note›', tip: '‹What the note does›', icon: 'chat' },
  ],
};

const METADATA: FmcFormMetadata = {
  actions: {
    POST: { name: { type: 'string', required: true, label: '‹Name›', max_length: 50 } },
    PUT: { name: { type: 'string', required: true, label: '‹Name›', max_length: 50 } },
  },
};

const isList = (r: { method: string; url: string }) =>
  r.method === 'GET' && r.url === 'api/clients/';

function server(ctx: ScenarioContext) {
  return {
    async list(rows: Row[], count = rows.length): Promise<void> {
      ctx.http.expectOne(isList).flush({ count, results: rows });
      await ctx.settle();
    },
    async failList(): Promise<void> {
      ctx.http.expectOne(isList).flush('boom', { status: 500, statusText: 'Server error' });
      await ctx.settle();
    },
    async refuse(
      match: { method: string; url: string },
      body: object | Blob,
      status = 400,
    ): Promise<void> {
      ctx.http.expectOne(match).flush(body, { status, statusText: 'Refused' });
      await ctx.settle();
    },
  };
}

const crudPage: Scenario = {
  component: 'FmcCrudPage',
  // To show the period filter whose code does not arrive
  manualDeferBlocks: true,
  async run(ctx) {
    const api = server(ctx);

    let fixture = await ctx.mount(FmcCrudPage, { config: CONFIG });
    await ctx.check('loading the list');
    await api.failList();
    await ctx.check('the list could not be loaded');
    fixture.destroy();

    fixture = await ctx.mount(FmcCrudPage, {
      config: { ...CONFIG, collapsibleFilters: true, defaultFilters: { kind: 'a' } },
    });
    await api.list(ROWS);
    await ctx.check('the filters closed behind a button, one set');
    must<HTMLButtonElement>(
      fixture.nativeElement as HTMLElement,
      '.fmc-crud-filters-toggle',
    ).click();
    await ctx.settle();
    await ctx.check('the filters opened');
    fixture.destroy();

    fixture = await ctx.mount(FmcCrudPage, { config: CONFIG });
    await api.list([]);
    await ctx.check('an empty list');
    fixture.destroy();

    fixture = await ctx.mount(FmcCrudPage, {
      config: { ...CONFIG, filters: [{ key: 'month', label: '‹Period›', type: 'period' }] },
    });
    await api.list([]);
    const [picker] = await fixture.getDeferBlocks();
    await picker.render(DeferBlockState.Error);
    await ctx.check('the period filter could not be loaded');
    fixture.destroy();

    fixture = await ctx.mount(FmcCrudPage, { config: CONFIG });
    const root = fixture.nativeElement as HTMLElement;
    const row = (index: number) => mustAll(root, 'tbody tr.fmc-table-row')[index];
    // Same order the page draws them: configured actions, then its own
    const actions = (index: number) =>
      mustAll<HTMLButtonElement>(row(index), 'button.fmc-row-action');
    const ACTION = { reset: 0, ping: 1, note: 2, view: 3, copy: 4, edit: 5, delete: 6 };
    await api.list(ROWS, 600);
    await ctx.check('the list: filters with «Reset» off, rows, actions, paginator');

    const filter = must(root, '.fmc-crud-filters [role="combobox"]');
    filter.click();
    await ctx.check('the list of a filter is open');
    // The first choice after the empty entry
    chooseOption(filter, optionLabels(filter)[1]);
    await ctx.settle();
    await api.list(ROWS, 600);
    await ctx.check('a filter is set: «Reset» is on');

    typeInto(must<HTMLInputElement>(root, '.fmc-paginator-goto-input'), '999');
    must<HTMLButtonElement>(root, '.fmc-paginator-goto-button').click();
    await ctx.check('the page jump refused a page out of range');

    must<HTMLButtonElement>(root, '.fmc-crud-new').click();
    await ctx.settle();
    ctx.http.expectOne({ method: 'OPTIONS', url: 'api/clients/' }).flush(METADATA);
    await ctx.settle();
    must(root, '.fmc-form-dialog dialog[open] .fmc-meta-form');
    await ctx.check('the form in a dialog');
    typeInto(must<HTMLInputElement>(root, '[id$="-name"]'), '‹Rossi SRL›');
    await ctx.settle();
    must<HTMLButtonElement>(root, '.fmc-meta-cancel').click();
    await ctx.settle();
    must(root, '.fmc-form-dialog-confirm dialog[open]');
    await ctx.check('closing a form with changes: «close without saving?»');
    must<HTMLButtonElement>(root, '.fmc-form-dialog-keep').click();
    must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
    await ctx.settle();
    await api.refuse({ method: 'POST', url: 'api/clients/' }, { name: ['‹Already used›'] });
    await ctx.check('the server refused the form');
    must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
    await ctx.settle();
    ctx.http.expectOne({ method: 'POST', url: 'api/clients/' }).flush({ id: 9 });
    await ctx.settle();
    await api.list(ROWS, 600);
    await ctx.check('saved: the dialog is closed and a toast says so');

    actions(0)[ACTION.edit].click();
    await ctx.settle();
    ctx.http.expectOne({ method: 'OPTIONS', url: 'api/clients/1/' }).flush(METADATA);
    await ctx.settle();
    must(root, '.fmc-form-dialog dialog[open] .fmc-meta-form');
    await ctx.check('the form to edit a record');
    must<HTMLButtonElement>(root, '.fmc-meta-cancel').click();
    await ctx.settle();

    actions(0)[ACTION.view].click();
    await ctx.settle();
    must(root, 'dialog[open] .fmc-crud-detail-item');
    await ctx.check('the detail dialog');
    mustAll<HTMLButtonElement>(root, '.fmc-dialog-close').at(-1)?.click();
    await ctx.settle();

    actions(0)[ACTION.delete].click();
    await ctx.settle();
    must(root, 'fmc-confirm-dialog dialog[open]');
    await ctx.check('asking to delete');
    const deletion = { method: 'DELETE', url: 'api/clients/1/' };
    must<HTMLButtonElement>(root, '.fmc-confirm-dialog-confirm').click();
    await ctx.check('deleting');
    await api.refuse(deletion, { detail: '‹Linked records›' });
    await ctx.check('the server refused the deletion, with a detail');
    must<HTMLButtonElement>(root, '.fmc-confirm-dialog-confirm').click();
    await ctx.settle();
    await api.refuse(deletion, {});
    await ctx.check('the server refused the deletion, with no detail');
    must<HTMLButtonElement>(root, '.fmc-confirm-dialog-confirm').click();
    await ctx.settle();
    ctx.http.expectOne(deletion).flush(null, { status: 204, statusText: 'No content' });
    await ctx.settle();
    await api.list(ROWS, 600);
    await ctx.check('deleted: a toast says so');

    actions(0)[ACTION.reset].click();
    await ctx.settle();
    must(root, 'fmc-confirm-dialog dialog[open]');
    await ctx.check('an action that asks for confirmation');
    const reset = { method: 'POST', url: 'api/clients/1/mfa-reset/' };
    must<HTMLButtonElement>(root, '.fmc-confirm-dialog-confirm').click();
    await ctx.settle();
    await api.refuse(reset, {}, 500);
    await ctx.check('the action failed, in the confirmation dialog');
    must<HTMLButtonElement>(root, '.fmc-confirm-dialog-confirm').click();
    await ctx.settle();
    ctx.http.expectOne(reset).flush({});
    await ctx.settle();
    await api.list(ROWS, 600);
    await ctx.check('the action is done: a toast says so');

    actions(0)[ACTION.ping].click();
    await ctx.settle();
    await api.refuse({ method: 'POST', url: 'api/clients/1/ping/' }, {}, 500);
    await ctx.check('an action without confirmation failed: an error toast');

    must<HTMLButtonElement>(row(0), '.fmc-cell-download').click();
    await ctx.settle();
    await api.refuse({ method: 'GET', url: 'api/clients/1/download/' }, new Blob(['x']), 500);
    await ctx.check('the download failed: an error toast');

    // The server sends no file name: the package supplies it
    const downloads = captureDownloads();
    try {
      must<HTMLButtonElement>(row(0), '.fmc-cell-download').click();
      await ctx.settle();
      ctx.http.expectOne({ method: 'GET', url: 'api/clients/1/download/' }).flush(new Blob(['x']));
      await ctx.settle();
      if (!downloads.names.length) throw new Error('the file was not downloaded');
      for (const name of downloads.names) ctx.message('downloaded', 'name of the file', name);
    } finally {
      downloads.restore();
    }
  },
};

export const crudScenarios: readonly Scenario[] = [crudPage];
