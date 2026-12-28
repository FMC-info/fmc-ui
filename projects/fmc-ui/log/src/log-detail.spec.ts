import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FMC_LOG_TEXTS, FMC_LOG_TEXTS_EN } from '@fmc/ui/texts';
import { FmcLogDetail, FmcLogDetailData, hasFmcLogDetail } from './log-detail';

describe('@fmc/ui/log', () => {
  const render = (detail: FmcLogDetailData, inputs: Record<string, unknown> = {}) => {
    const fixture = TestBed.createComponent(FmcLogDetail);
    fixture.componentRef.setInput('detail', detail);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('names the action with the texts, with the colour of the severity, and no raw info', () => {
    const host = render({ action: 'update', info: 'Contratto #4' }, { type: 'W' });
    const tag = host.querySelector('.fmc-log-action')!;
    expect(tag.textContent?.trim()).toBe('Updated');
    expect(tag.classList).toContain('badge-warning');
    expect(host.textContent).not.toContain('Contratto #4');
    expect(host.textContent).not.toContain('update');
  });

  it('names only what was done to a record, and writes no other action', () => {
    const named: Record<string, string> = {
      create: 'Created',
      update: 'Updated',
      m2m_add: 'Updated',
      m2m_remove: 'Updated',
      m2m_clear: 'Updated',
      delete: 'Deleted',
    };
    for (const [action, label] of Object.entries(named)) {
      const host = render({ action });
      expect(host.querySelector('.fmc-log-action')?.textContent?.trim(), action).toBe(label);
    }
    for (const action of ['rejected', 'login', 'bulk', 'legacy', 'constructor', '']) {
      const host = render({ action, info: 'raw text' });
      expect(host.querySelector('.fmc-log-head'), action).toBeNull();
      expect(host.textContent?.trim(), action).toBe('');
    }
  });

  it('shows the message of the row at the top as plain text, above everything else', () => {
    const host = render(
      { action: 'update', info: 'Contratto #4', changes: [{ field: 'a', old: 1, new: 2 }] },
      { message: 'Contract updated by <b>Mario</b>' },
    );
    const message = host.querySelector('.fmc-log-message')!;
    expect(message.textContent).toBe('Contract updated by <b>Mario</b>');
    expect(message.querySelector('b')).toBeNull();
    const all = Array.from(host.querySelector('.fmc-log-detail')!.children);
    expect(all[0]).toBe(message);
    // Niente di ciò che c'era viene tolto
    expect(host.querySelector('.fmc-log-action')).not.toBeNull();
    expect(host.querySelector('.fmc-log-changes')).not.toBeNull();
  });

  it('shows nothing extra without a message, or with an empty one', () => {
    for (const inputs of [{}, { message: null }, { message: '' }]) {
      const host = render({ action: 'create' }, inputs);
      expect(host.querySelector('.fmc-log-message')).toBeNull();
    }
  });

  it('gives every severity its badge, info for an unknown or missing one', () => {
    const expected: Record<string, string> = {
      I: 'badge-info',
      W: 'badge-warning',
      E: 'badge-error',
      C: 'badge-error',
      S: 'badge-neutral',
      F: 'badge-neutral',
      X: 'badge-info',
      '': 'badge-info',
    };
    for (const [type, badge] of Object.entries(expected)) {
      const host = render({ action: 'create' }, { type });
      const classes = host.querySelector('.fmc-log-action')!.classList;
      expect(classes, type).toContain(badge);
      expect(classes).toContain('badge-soft');
    }
  });

  it('lists the changes with label (or field), old and new, dashes for empty values', () => {
    const host = render(
      {
        changes: [
          { field: 'price', label: 'Prezzo', old: 10, new: 12 },
          { field: 'notes', old: null, new: '[REDACTED]' },
        ],
      },
      { fieldLabel: 'Campo', oldLabel: 'Prima', newLabel: 'Dopo' },
    );
    const heads = [...host.querySelectorAll('thead th')].map((t) => t.textContent);
    expect(heads).toEqual(['Campo', 'Prima', 'Dopo']);
    const rows = [...host.querySelectorAll('tbody tr')].map((r) =>
      [...r.children].map((c) => c.textContent),
    );
    expect(rows).toEqual([
      ['Prezzo', '10', '12'],
      ['notes', '—', 'Hidden'],
    ]);
    expect(host.querySelector('tbody th')?.getAttribute('scope')).toBe('row');
    expect(host.querySelector('table')?.getAttribute('aria-label')).toBe('Changes');
  });

  it('names each value of a change, for the stacked rows of a phone', () => {
    const host = render(
      { changes: [{ field: 'a', old: 1, new: 2 }] },
      { oldLabel: 'Prima', newLabel: 'Dopo' },
    );
    expect(host.querySelector('.fmc-log-old')?.getAttribute('data-label')).toBe('Prima');
    expect(host.querySelector('.fmc-log-new')?.getAttribute('data-label')).toBe('Dopo');
  });

  it('shows the snapshot as a list of keys and values', () => {
    const host = render({ data: { name: 'Alpha', tags: ['a', 'b'], email: '' } });
    const rows = [...host.querySelectorAll('.fmc-log-data-row')].map((r) => [
      r.querySelector('dt')?.textContent,
      r.querySelector('dd')?.textContent,
    ]);
    expect(rows).toEqual([
      ['name', 'Alpha'],
      ['tags', 'a, b'],
      ['email', '—'],
    ]);
  });

  // A row copied from the old register, before the API removed the automatic fields (L31)
  const OLD_ROW: FmcLogDetailData = {
    action: 'update',
    changes: [
      { field: 'city', label: 'City', old: 'Como', new: 'Milano' },
      { field: 'updated_at', label: 'Updated at', old: '2025-01-01', new: '2025-02-01' },
      { field: 'updated_by_id', old: 1, new: 2 },
      { field: 'created_by_name', old: 'a', new: 'b' },
    ],
    data: {
      id: 128,
      name: 'Alpha',
      created_by: 3,
      created_at: '2025-01-01',
      updated_by_id: 4,
      updated_by_name: 'anna',
    },
  };

  it('hides the automatic fields of an old row from the changes and from the copy', () => {
    const host = render(OLD_ROW);
    const changed = [...host.querySelectorAll('tbody th')].map((th) => th.textContent);
    expect(changed).toEqual(['City']);
    const copied = [...host.querySelectorAll('.fmc-log-data-row > dt')].map((dt) => dt.textContent);
    // The id of a deleted record stays: it is how the record is found again (L31)
    expect(copied).toEqual(['id', 'name']);
  });

  it('draws no empty table when only automatic fields changed, and has nothing to open', () => {
    const only: FmcLogDetailData = {
      changes: [{ field: 'updated_at', old: 1, new: 2 }],
      data: { created_at: '2025-01-01' },
    };
    const host = render(only);
    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelector('.fmc-log-data')).toBeNull();
    expect(hasFmcLogDetail(only)).toBe(false);
  });

  it('names the keys of the copy with data_labels, the key itself without one', () => {
    const host = render({
      data: { name: 'Alpha', vat: '1' },
      data_labels: { name: 'Company name' },
    });
    const copied = [...host.querySelectorAll('.fmc-log-data-row > dt')].map((dt) => dt.textContent);
    expect(copied).toEqual(['Company name', 'vat']);
  });

  it('shows nested objects and lists as readable lists, not as JSON', () => {
    const host = render({
      data: {
        address: { street: 'Via Roma', active: true, note: null },
        rows: [{ kind: 'a' }, { kind: 'b' }],
        empty: [],
      },
    });
    expect(host.textContent).not.toMatch(/[{}[\]"]/);
    const nested = [...host.querySelectorAll('.fmc-log-object-row')].map((row) => [
      row.querySelector('dt')?.textContent,
      row.querySelector('dd')?.textContent,
    ]);
    expect(nested).toEqual([
      ['street', 'Via Roma'],
      ['active', 'Yes'],
      ['note', '—'],
      ['kind', 'a'],
      ['kind', 'b'],
    ]);
    expect(host.querySelectorAll('.fmc-log-list > li')).toHaveLength(2);
  });

  it('shows the reasons of an anomaly: field, message, code and the count of linked records', () => {
    const rejected: FmcLogDetailData = {
      action: 'rejected',
      reasons: [
        { field: 'contacts.0.email', label: 'Contacts › #1 › Email', code: 'invalid' },
        { field: 'vat', message: 'This field is required.', code: 'required' },
        { label: 'Invoices', code: 'protected', count: 3 },
        { code: 'more', count: 2 },
      ],
    };
    const host = render(rejected);
    const items = [...host.querySelectorAll('.fmc-log-reason')].map((li) =>
      [...li.children].map((child) => child.textContent),
    );
    expect(items).toEqual([
      ['Contacts › #1 › Email', 'Invalid value'],
      ['vat', 'This field is required.', 'Missing required value'],
      ['Invoices', 'Linked records: 3', 'Deletion blocked by linked records'],
      ['Other reasons not listed: 2'],
    ]);
    expect(host.querySelector('.fmc-log-title')?.textContent).toBe('Reasons');
    expect(hasFmcLogDetail(rejected)).toBe(true);
  });

  it('reads the codes of the VAT number with the names of fmc-django 0.9.0, not the old ones', () => {
    const host = render({
      reasons: [
        { code: 'invalid_vat_number' },
        { code: 'vat_number_check_digit' },
        { code: 'invalid_partita_iva' },
      ],
    });
    const texts = [...host.querySelectorAll('.fmc-log-reason')].map((li) => li.textContent?.trim());

    expect(texts).toEqual([
      'Invalid VAT number',
      'Wrong check digit of the VAT number',
      'invalid_partita_iva',
    ]);
  });

  it('shows a code it does not know as it is, also one named like a property of objects', () => {
    const host = render({ reasons: [{ code: 'my_project_rule' }, { code: 'constructor' }] });
    const codes = [...host.querySelectorAll('code.fmc-log-reason-code')];
    expect(codes.map((code) => code.textContent)).toEqual(['my_project_rule', 'constructor']);
  });

  it('writes a value that looks like HTML as text', () => {
    const host = render({
      data: { note: '<b>x</b>' },
      reasons: [{ message: '<i>y</i>', code: 'invalid' }],
    });
    expect(host.querySelector('b, i:not(.bi)')).toBeNull();
    expect(host.textContent).toContain('<b>x</b>');
  });

  it('takes the colour from severity, and from type, its old name, without it', () => {
    const badge = (inputs: Record<string, unknown>) =>
      render({ action: 'update' }, inputs).querySelector('.fmc-log-action')!.classList;
    expect(badge({ severity: 'E' })).toContain('badge-error');
    expect(badge({ type: 'W' })).toContain('badge-warning');
    expect(badge({ severity: 'E', type: 'W' })).toContain('badge-error');
  });

  it('writes dates and dates with time in ISO in the format of the page', () => {
    // Without a zone the time is the one written; with a zone it is read in that of the machine
    const zoned = new Date('2026-12-25T10:00:00+01:00');
    const two = (n: number) => String(n).padStart(2, '0');
    const local =
      `${two(zoned.getMonth() + 1)}/${two(zoned.getDate())}/${zoned.getFullYear()} ` +
      `${two(zoned.getHours())}:${two(zoned.getMinutes())}`;
    const host = render({
      changes: [
        { field: 'due', old: '2027-03-31', new: '2026-12-25T10:00:00+01:00' },
        { field: 'at', old: '2026-12-25T23:05:59.123456', new: '2026-12-25 08:30' },
      ],
      data: { days: ['2027-01-02', '2027-02-03'], nested: { day: '2027-03-31' } },
    });
    const cells = [...host.querySelectorAll('tbody td')].map((td) => td.textContent?.trim());
    // No locale in the test: the American order
    expect(cells).toEqual(['03/31/2027', local, '12/25/2026 23:05', '12/25/2026 08:30']);
    const copied = [...host.querySelectorAll('.fmc-log-data-row > dd')].map((dd) => dd.textContent);
    expect(copied[0]?.trim()).toBe('01/02/2027, 02/03/2027');
    expect(host.querySelector('.fmc-log-object dd')?.textContent?.trim()).toBe('03/31/2027');
  });

  it('writes them day first in an Italian page', () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'it' }] });
    const host = render({ data: { valid_from: '2027-03-31', at: '2026-12-25T10:00' } });
    const values = [...host.querySelectorAll('.fmc-log-data-row > dd')].map((dd) =>
      dd.textContent?.trim(),
    );
    expect(values).toEqual(['31/03/2027', '25/12/2026 10:00']);
  });

  it('leaves as it is what is not a date', () => {
    const texts = [
      '2026-02-31',
      '2026-13-01T10:00',
      '2026-12-25T25:00',
      '2026-12',
      '25/12/2026',
      'Visit of 2026-12-25',
      '2026-12-25T10:00:00 and more',
      '20261225',
    ];
    const host = render({ data: Object.fromEntries(texts.map((text, i) => [`k${i}`, text])) });
    const values = [...host.querySelectorAll('.fmc-log-data-row > dd')].map((dd) =>
      dd.textContent?.trim(),
    );
    expect(values).toEqual(texts);
  });

  const copiedValues = (data: Record<string, unknown>) =>
    [...render({ data }).querySelectorAll('.fmc-log-data-row > dd')].map((dd) =>
      dd.textContent?.trim(),
    );

  it('writes decimals with the mark of the page: numbers, and texts of two decimals', () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'it' }] });
    const host = render({
      changes: [
        { field: 'amount', old: '1234.50', new: '-0.05' },
        { field: 'rate', old: 22.5, new: 4 },
      ],
      data: { rows: ['1.00', 2.25], nested: { vat: '22.00' } },
    });
    const cells = [...host.querySelectorAll('tbody td')].map((td) => td.textContent?.trim());
    expect(cells).toEqual(['1234,50', '-0,05', '22,5', '4']);
    expect(host.querySelector('.fmc-log-data-row > dd')?.textContent?.trim()).toBe('1,00, 2,25');
    expect(host.querySelector('.fmc-log-object dd')?.textContent?.trim()).toBe('22,00');
  });

  it('leaves as they are integers and texts that may not be amounts', () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'it' }] });
    // Codes, postcodes, invoice numbers, versions, addresses of a machine, sentences
    const texts = [
      '00100',
      '007.50',
      '00.50',
      '001/2026',
      '2026.1',
      '3.1',
      '1.234',
      '45.1234567',
      '62.01.00',
      '192.168.10.12',
      '1234.50 EUR',
      '.50',
      '1.50\n',
    ];
    const data = Object.fromEntries(texts.map((text, i) => [`k${i}`, text]));
    expect(copiedValues(data)).toEqual(texts.map((text) => text.trim()));
    expect(copiedValues({ id: 1234567, year: 2026 })).toEqual(['1234567', '2026']);
  });

  it('keeps the point in a page that writes it', () => {
    expect(copiedValues({ amount: '1234.50', rate: 22.5 })).toEqual(['1234.50', '22.5']);
  });

  const cells = (host: HTMLElement) =>
    [...host.querySelectorAll('tbody td')].map((td) => td.textContent?.trim());
  const copiedRows = (host: HTMLElement) =>
    [...host.querySelectorAll('.fmc-log-data-row')].map((row) => [
      row.querySelector(':scope > dt')?.textContent,
      row.querySelector(':scope > dd')?.textContent?.trim(),
    ]);

  it('writes the name of a linked record with its id, and a record that is gone once', () => {
    const host = render({
      changes: [
        { field: 'folder', old: 3, new: 12, old_display: 'Contracts', new_display: '#12' },
        // A name is written as it is, also when it looks like an amount or a date
        { field: 'rate', old: null, new: 'R1', old_display: null, new_display: '2026-12-25' },
      ],
    });
    expect(cells(host)).toEqual(['Contracts (#3)', '#12', '—', '2026-12-25 (#R1)']);
    expect(host.querySelector('.fmc-log-id')?.textContent).toBe('(#3)');
    expect(host.querySelectorAll('.fmc-log-id')).toHaveLength(2);
  });

  it('writes the value as it is without a name: empty side, hand-written text, old backend', () => {
    const host = render({
      changes: [
        { field: 'a', old: 'north', new: null, old_display: null, new_display: null },
        { field: 'b', old: 3, new: 12 },
      ],
      data: { folder: 3 },
    });
    expect(cells(host)).toEqual(['north', '—', '3', '12']);
    expect(copiedRows(host)).toEqual([['folder', '3']]);
    expect(host.querySelector('.fmc-log-id')).toBeNull();
  });

  it('writes the linked records of the copy with their names', () => {
    const host = render({
      data: { folder: 3, owner: 9, note: 'x', constructor: 'y' },
      data_display: { folder: 'Contracts', owner: '#9' },
    });
    expect(copiedRows(host)).toEqual([
      ['folder', 'Contracts (#3)'],
      ['owner', '#9'],
      ['note', 'x'],
      ['constructor', 'y'],
    ]);
  });

  it('names nested keys with their dotted labels, in objects and in lists', () => {
    const host = render({
      data: {
        documents: [{ type: 'a', constructor: 'b' }],
        meta: { owner: { name: 'c' } },
        type: 'd',
      },
      data_labels: {
        documents: 'Removed documents',
        'documents.type': 'Type',
        'meta.owner': 'Owner',
        'meta.owner.name': 'Name',
      },
    });
    const nested = [...host.querySelectorAll('.fmc-log-object-row > dt')].map(
      (dt) => dt.textContent,
    );
    expect(nested).toEqual(['Type', 'constructor', 'Owner', 'Name']);
    expect(copiedRows(host).map(([label]) => label)).toEqual(['Removed documents', 'meta', 'type']);
  });

  it('says a hidden value with the text of the token, apart from a real value', () => {
    const host = render({
      changes: [{ field: 'a', old: '[REDACTED]', new: 'Hidden', new_display: null }],
      data: { tax: '[REDACTED]', keys: ['x', '[REDACTED]'] },
    });
    const hidden = host.querySelector('.fmc-log-old .fmc-log-redacted')!;
    expect(hidden.textContent).toBe('Hidden');
    expect(hidden.querySelector('i')?.getAttribute('aria-hidden')).toBe('true');
    // A real value that reads the same is not drawn like it
    expect(host.querySelector('.fmc-log-new .fmc-log-redacted')).toBeNull();
    // A list with a hidden item is not joined: the item keeps its look
    expect(host.querySelectorAll('.fmc-log-list > li')).toHaveLength(2);
    expect(host.querySelectorAll('.fmc-log-redacted')).toHaveLength(3);
    expect(host.textContent).not.toContain('[REDACTED]');
  });

  it('replaces the hidden parts inside a sentence, a name and a reason', () => {
    const host = render(
      {
        changes: [
          {
            field: 'a',
            old: 1,
            new: 'key [REDACTED] and [REDACTED]',
            old_display: 'Box [REDACTED]',
          },
        ],
        data: { nested: { url: 'ftp://[REDACTED]@host' } },
        reasons: [{ label: 'Mail [REDACTED]', message: '[REDACTED] is not valid' }],
      },
      { message: 'Login [REDACTED] refused' },
    );
    expect(host.querySelector('.fmc-log-message')?.textContent).toBe('Login Hidden refused');
    expect(cells(host)).toEqual(['Box Hidden (#1)', 'key Hidden and Hidden']);
    expect(host.querySelector('.fmc-log-object dd')?.textContent?.trim()).toBe('ftp://Hidden@host');
    expect(host.querySelector('.fmc-log-reason-field')?.textContent).toBe('Mail Hidden');
    expect(host.querySelector('.fmc-log-reason-message')?.textContent).toBe('Hidden is not valid');
    expect(host.querySelector('.fmc-log-redacted')).toBeNull();
  });

  it('takes the text of a hidden value from the token of the project', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: FMC_LOG_TEXTS, useValue: { ...FMC_LOG_TEXTS_EN, redacted: 'Nascosto' } },
      ],
    });
    const host = render({ data: { tax: '[REDACTED]' } });
    expect(host.querySelector('.fmc-log-redacted')?.textContent).toBe('Nascosto');
  });

  it('says whether there is something to open', () => {
    expect(hasFmcLogDetail(null)).toBe(false);
    expect(hasFmcLogDetail({ action: 'login', info: 'ok' })).toBe(false);
    expect(hasFmcLogDetail({ changes: [], data: {} })).toBe(false);
    expect(hasFmcLogDetail({ changes: [{ field: 'a', old: 1, new: 2 }] })).toBe(true);
    expect(hasFmcLogDetail({ data: { a: 1 } })).toBe(true);
  });
});
