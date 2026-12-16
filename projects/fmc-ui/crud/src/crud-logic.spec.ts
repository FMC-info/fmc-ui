import { registerLocaleData } from '@angular/common';
import localeIt from '@angular/common/locales/it';
import { FMC_TABLE_FORMATS_DEFAULT, FMC_TABLE_TEXTS_EN, type FmcColumn } from '@fmc/ui/table';
import {
  FMC_CRUD_PAGE_SIZE,
  FMC_CRUD_PAGE_SIZE_OPTIONS,
  fmcDetailRows,
  fmcErrorDetail,
  fmcFilterChoice,
  fmcFilterOptions,
  fmcFiltersChanged,
  fmcLastPage,
  fmcListErrorText,
  fmcListParams,
  fmcPageSizes,
  fmcRecordName,
  fmcSameParams,
  fmcShowPager,
  fmcTableOptions,
} from './crud-logic';
import type { FmcCrudConfig } from './crud-types';

registerLocaleData(localeIt);

describe('fmcListParams', () => {
  it('has nothing for an empty request', () => {
    expect(fmcListParams({})).toEqual({});
  });

  it('merges fixed params, external filters, own filters and defaults', () => {
    expect(
      fmcListParams({
        fixed: { kind: 'invoice' },
        external: { year: 2026 },
        filters: { search: 'ros' },
        defaults: { status: 'open' },
      }),
    ).toEqual({ kind: 'invoice', year: 2026, search: 'ros', status: 'open' });
  });

  it('drops the empty values: null, undefined and the empty string', () => {
    expect(
      fmcListParams({
        fixed: { a: '' },
        external: { b: null },
        filters: { c: undefined, d: 'x', e: 0 },
      }),
    ).toEqual({ d: 'x', e: 0 });
  });

  it('lets the fixed params win over everything, then the external filters over the own ones', () => {
    expect(
      fmcListParams({
        fixed: { type: 'fixed' },
        external: { type: 'external', year: 2026 },
        filters: { type: 'own', year: '2000', name: 'own' },
      }),
    ).toEqual({ type: 'fixed', year: 2026, name: 'own' });
  });

  it('keeps page, page_size and ordering for the page: fixed params do not cover them', () => {
    expect(
      fmcListParams({
        fixed: { kind: 'x', ordering: 'name', page: 9, page_size: 1 },
        paginated: true,
        page: 2,
        pageSize: 25,
        ordering: '-date',
      }),
    ).toEqual({ kind: 'x', ordering: '-date', page: 2, page_size: 25 });
    // senza un ordinamento della pagina, quello di `fixed` resta
    expect(fmcListParams({ fixed: { ordering: 'name' } })).toEqual({ ordering: 'name' });
  });

  it('uses a default only for a filter that was never touched, not for one that was cleared', () => {
    const defaults = { status: 'open' };
    expect(fmcListParams({ defaults, filters: {} })).toEqual({ status: 'open' });
    expect(fmcListParams({ defaults, filters: { status: '' } })).toEqual({});
    expect(fmcListParams({ defaults, filters: { status: 'closed' } })).toEqual({
      status: 'closed',
    });
  });

  it('does not let an empty value of a stronger layer hide the one of a weaker layer', () => {
    expect(fmcListParams({ external: { year: '' }, filters: { year: '2025' } })).toEqual({
      year: '2025',
    });
  });

  it('adds page and page_size only to a paginated list, with the defaults', () => {
    expect(fmcListParams({ paginated: false, page: 3, pageSize: 10 })).toEqual({});
    expect(fmcListParams({ paginated: true })).toEqual({ page: 1, page_size: FMC_CRUD_PAGE_SIZE });
    expect(fmcListParams({ paginated: true, page: 3, pageSize: 10 })).toEqual({
      page: 3,
      page_size: 10,
    });
  });

  it('adds the ordering only when there is one', () => {
    expect(fmcListParams({ ordering: '' })).toEqual({});
    expect(fmcListParams({ ordering: '-created_at', paginated: true })).toEqual({
      ordering: '-created_at',
      page: 1,
      page_size: 50,
    });
  });
});

describe('fmcSameParams', () => {
  it('compares keys and values, not the order', () => {
    expect(fmcSameParams({ a: 1, b: 'x' }, { b: 'x', a: 1 })).toBe(true);
    expect(fmcSameParams({ a: 1 }, { a: 2 })).toBe(false);
    expect(fmcSameParams({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(fmcSameParams({}, {})).toBe(true);
  });
});

describe('fmcFiltersChanged', () => {
  it('is false when the filters are the starting ones, empty and missing being the same', () => {
    expect(fmcFiltersChanged({})).toBe(false);
    expect(fmcFiltersChanged({ search: '' })).toBe(false);
    expect(fmcFiltersChanged({ status: 'open' }, { status: 'open' })).toBe(false);
    expect(fmcFiltersChanged({}, { status: '' })).toBe(false);
  });

  it('is true when one differs, also when a default was cleared', () => {
    expect(fmcFiltersChanged({ search: 'x' })).toBe(true);
    expect(fmcFiltersChanged({ status: 'closed' }, { status: 'open' })).toBe(true);
    expect(fmcFiltersChanged({ status: '' }, { status: 'open' })).toBe(true);
    expect(fmcFiltersChanged({}, { status: 'open' })).toBe(true);
  });
});

describe('page sizes and pager', () => {
  it('lists the default sizes, and the one in use even if the config forgot it', () => {
    expect(fmcPageSizes(undefined, 50)).toEqual([...FMC_CRUD_PAGE_SIZE_OPTIONS]);
    expect(fmcPageSizes([10, 20], 20)).toEqual([10, 20]);
    expect(fmcPageSizes([100, 10], 30)).toEqual([10, 30, 100]);
  });

  it('shows the pager only when there is more than the smallest page', () => {
    expect(fmcShowPager(true, 26, [25, 50])).toBe(true);
    expect(fmcShowPager(true, 25, [25, 50])).toBe(false);
    expect(fmcShowPager(false, 500, [25, 50])).toBe(false);
    expect(fmcShowPager(true, 5, [])).toBe(false);
  });

  it('counts the last page, at least the first', () => {
    expect(fmcLastPage(0, 25)).toBe(1);
    expect(fmcLastPage(25, 25)).toBe(1);
    expect(fmcLastPage(26, 25)).toBe(2);
  });
});

describe('filter options', () => {
  it('writes the values as strings, like the query parameters', () => {
    expect(fmcFilterOptions({ options: [{ value: 3, label: 'Three' }] }, undefined)).toEqual([
      { value: '3', label: 'Three' },
    ]);
  });

  it('takes the options of the config before the loaded ones, and none if there are none', () => {
    const own = [{ value: 'a', label: 'A' }];
    const loaded = [{ value: 'b', label: 'B' }];
    expect(fmcFilterOptions({ options: own }, loaded)[0].value).toBe('a');
    expect(fmcFilterOptions({}, loaded)[0].value).toBe('b');
    expect(fmcFilterOptions({}, undefined)).toEqual([]);
  });

  it('turns a record of the endpoint into an option with optionMap, or id for value and text', () => {
    expect(fmcFilterChoice({}, { id: 7, name: 'x' })).toEqual({ value: 7, label: '7' });
    expect(
      fmcFilterChoice(
        { optionMap: (r) => ({ value: (r as { code: string }).code, label: 'C' }) },
        {
          code: 'z',
        },
      ),
    ).toEqual({ value: 'z', label: 'C' });
  });
});

interface Row {
  id: number;
  name: string;
  team: { name: string };
}

describe('fmcTableOptions', () => {
  it('names the table after the page and has edit and delete on, view and copy off', () => {
    const options = fmcTableOptions<Row>({ title: 'Clients' }, 'Nothing.');
    expect(options).toMatchObject({
      label: 'Clients',
      emptyText: 'Nothing.',
      canView: false,
      canCopy: false,
      canEdit: true,
      canDelete: true,
    });
  });

  it('keeps what the config says, the table options included', () => {
    const rowName = (row: Row) => row.name;
    const options = fmcTableOptions<Row>(
      {
        title: 'Clients',
        table: { label: 'Registry', emptyText: 'No clients.', rowName, expandable: true },
        canView: true,
        canEdit: false,
        canDelete: (row) => row.id > 1,
      },
      'Nothing.',
    );
    expect(options.label).toBe('Registry');
    expect(options.emptyText).toBe('No clients.');
    expect(options.rowName).toBe(rowName);
    expect(options.expandable).toBe(true);
    expect(options.canView).toBe(true);
    expect(options.canEdit).toBe(false);
    expect(typeof options.canDelete).toBe('function');
  });
});

describe('fmcRecordName', () => {
  const row: Row = { id: 1, name: 'Rossi', team: { name: 'Blue' } };
  const columns: FmcColumn<Row>[] = [
    { key: 'id', label: 'Id', type: 'number' },
    { key: 'name', label: 'Name' },
  ];

  it('prefers deleteName, then the name of the table, then the first text column', () => {
    expect(fmcRecordName({ columns, deleteName: (r) => `#${r.id}` }, row)).toBe('#1');
    expect(fmcRecordName({ columns, table: { rowName: (r) => r.team.name } }, row)).toBe('Blue');
    expect(fmcRecordName({ columns }, row)).toBe('Rossi');
  });

  it('is empty when there is nothing to say', () => {
    expect(fmcRecordName({ columns: [{ key: 'id', label: 'Id', type: 'number' }] }, row)).toBe('');
    expect(fmcRecordName({ columns }, { ...row, name: '' })).toBe('');
  });
});

describe('fmcErrorDetail', () => {
  it('reads the detail of a 400, 403 or 409', () => {
    for (const status of [400, 403, 409]) {
      expect(fmcErrorDetail({ status, error: { detail: 'Linked records: 3' } })).toBe(
        'Linked records: 3',
      );
    }
  });

  it('has nothing for other statuses, a missing or blank detail, or no error at all', () => {
    expect(fmcErrorDetail({ status: 500, error: { detail: 'x' } })).toBeNull();
    expect(fmcErrorDetail({ status: 400, error: { detail: '  ' } })).toBeNull();
    expect(fmcErrorDetail({ status: 400, error: { name: ['x'] } })).toBeNull();
    expect(fmcErrorDetail({ status: 400, error: null })).toBeNull();
    expect(fmcErrorDetail(null)).toBeNull();
  });
});

describe('fmcListErrorText', () => {
  const filters = [
    { key: 'status', label: 'Status' },
    { key: 'date_from', keyTo: 'date_to', label: 'When' },
  ];

  it('names the filter whose value the server refused, by its label', () => {
    expect(
      fmcListErrorText({ status: 400, error: { status: ['Not valid.'] } }, filters, 'Fail'),
    ).toBe('Status: Not valid.');
    expect(
      fmcListErrorText({ status: 400, error: { date_to: ['Bad date.'] } }, filters, 'Fail'),
    ).toBe('When: Bad date.');
  });

  it('uses the key when no filter has it, and the text as it is for detail', () => {
    expect(fmcListErrorText({ status: 400, error: { other: 'Bad.' } }, filters, 'Fail')).toBe(
      'other: Bad.',
    );
    expect(fmcListErrorText({ status: 400, error: { detail: 'Nope.' } }, filters, 'Fail')).toBe(
      'Nope.',
    );
  });

  it('joins more than one and falls back for anything else', () => {
    expect(
      fmcListErrorText(
        { status: 400, error: { status: ['A.'], date_from: ['B.'] } },
        filters,
        'Fail',
      ),
    ).toBe('Status: A. When: B.');
    expect(fmcListErrorText({ status: 500, error: { detail: 'x' } }, filters, 'Fail')).toBe('Fail');
    expect(fmcListErrorText({ status: 400, error: 'text' }, filters, 'Fail')).toBe('Fail');
    expect(fmcListErrorText({ status: 400, error: {} }, filters, 'Fail')).toBe('Fail');
    expect(fmcListErrorText(undefined, filters, 'Fail')).toBe('Fail');
  });
});

describe('fmcDetailRows', () => {
  const context = { locale: 'it', formats: FMC_TABLE_FORMATS_DEFAULT };
  const row = {
    id: 1,
    name: 'Rossi',
    amount: '1234.5',
    day: '2026-03-05',
    state: 'P',
    stateText: 'Pending',
    done: true,
    tags: ['a', 'b'],
    logo: '/logo.png',
    note: '',
  };
  const columns: FmcColumn<typeof row>[] = [
    { key: 'name', label: 'Name' },
    { key: 'logo', label: 'Logo', type: 'image' },
    { key: 'amount', label: 'Amount', type: 'money' },
    { key: 'day', label: 'Day', type: 'date' },
    { key: 'state', label: 'State', type: 'state', labelKey: 'stateText' },
    { key: 'done', label: 'Done', type: 'badge' },
    { key: 'tags', label: 'Tags', type: 'list' },
    { key: 'note', label: 'Note' },
    { key: 'note', label: 'Other note', emptyLabel: 'none' },
    { key: 'id', label: 'Id', type: 'download' },
  ];

  it('writes each column as the table does, and skips images, icons and files', () => {
    const rows = fmcDetailRows(columns, row, context, FMC_TABLE_TEXTS_EN);
    expect(rows.map((r) => r.label)).toEqual([
      'Name',
      'Amount',
      'Day',
      'State',
      'Done',
      'Tags',
      'Note',
      'Other note',
    ]);
    const value = (label: string) => rows.find((r) => r.label === label)!.value;
    expect(value('Name')).toBe('Rossi');
    expect(value('Day')).toBe('05/03/2026');
    expect(value('Amount')).toContain('1.234,50');
    expect(value('State')).toBe('Pending');
    expect(value('Done')).toBe('Yes');
    expect(value('Tags')).toBe('a, b');
  });

  it('writes an empty value as the dash, or as the emptyLabel of the column', () => {
    const rows = fmcDetailRows(columns, row, context, FMC_TABLE_TEXTS_EN);
    expect(rows.find((r) => r.label === 'Note')!.value).toBe('—');
    expect(rows.find((r) => r.label === 'Other note')!.value).toBe('none');
  });
});

// Il tipo della configurazione si controlla qui, dove il compilatore lo legge a ogni prova
describe('FmcCrudConfig', () => {
  it('is a plain object a project can write in a few lines', () => {
    const config: FmcCrudConfig<Row> = {
      title: 'Clients',
      path: 'clients/',
      singular: 'client',
      columns: [{ key: 'name', label: 'Name', sortable: true }],
    };
    expect(config.columns).toHaveLength(1);
  });
});
