import {
  fmcAddressFill,
  fmcAmountDecimals,
  fmcBuildBody,
  fmcBuildFields,
  fmcDedupeChoices,
  fmcEmptyValue,
  fmcEnabledFields,
  fmcFieldHelp,
  fmcFieldKind,
  fmcFlattenError,
  fmcHasValue,
  fmcIsoToLocal,
  fmcNumberLimits,
  fmcSameValue,
  fmcSections,
  fmcServerErrorBody,
  fmcSpan,
  fmcSplitServerErrors,
  fmcValidators,
  FMC_META_MAIN_SECTION,
  FMC_META_OTHER_SECTION,
} from './meta-logic';
import type { FmcFieldMeta, FmcFormField, FmcFormMetadata } from './meta-types';

const meta = (extra: Partial<FmcFieldMeta> = {}): FmcFieldMeta => ({
  type: 'string',
  label: 'Label',
  max_length: 50,
  ...extra,
});

/** Un campo già costruito, per le funzioni che lavorano sui campi. */
const field = (name: string, extra: Partial<FmcFormField> = {}): FmcFormField => ({
  name,
  meta: meta(),
  kind: 'text',
  required: false,
  locked: false,
  hidden: false,
  initial: '',
  secretSet: null,
  currentFile: null,
  span: 6,
  choices: [],
  ...extra,
});

describe('fmcFieldKind', () => {
  const cases: [string, string, Partial<FmcFieldMeta>, string][] = [
    ['text', 'name', { type: 'string' }, 'text'],
    [
      'string without a length is a textarea',
      'notes',
      { type: 'string', max_length: undefined },
      'textarea',
    ],
    ['lines', 'rows', { type: 'lines', max_length: undefined }, 'textarea'],
    ['email', 'mail', { type: 'email' }, 'text'],
    ['integer', 'qty', { type: 'integer' }, 'number'],
    ['decimal', 'price', { type: 'decimal' }, 'number'],
    ['boolean', 'active', { type: 'boolean' }, 'checkbox'],
    ['choices', 'kind', { type: 'choice', choices: [] }, 'select'],
    ['multiple', 'tags', { type: 'field', multiple: true, choices: [] }, 'multiselect'],
    ['date', 'day', { type: 'date' }, 'date'],
    ['datetime', 'at', { type: 'datetime' }, 'date'],
    ['time from the type', 'at', { type: 'time' }, 'time'],
    ['time from input_type', 'at', { type: 'string', input_type: 'time' }, 'time'],
    ['year on an integer', 'year', { type: 'integer', input_type: 'year' }, 'date'],
    ['file', 'doc', { type: 'file upload' }, 'file'],
    ['image', 'photo', { type: 'image upload' }, 'file'],
    ['hours', 'hours', { type: 'opening_hours' }, 'hours'],
    ['password by input_type', 'secret', { type: 'string', input_type: 'password' }, 'password'],
    ['password by name', 'password', { type: 'string' }, 'password'],
    [
      'a list with children (nested serializer)',
      'contacts',
      { type: 'field', child: { type: 'nested object', children: {} } },
      'rows',
    ],
    ['a list without children', 'codes', { type: 'list', child: { type: 'string' } }, 'text'],
    ['one nested object', 'address', { type: 'nested object', children: {} }, 'nested'],
  ];
  for (const [title, name, extra, kind] of cases) {
    it(`${title} -> ${kind}`, () => {
      expect(fmcFieldKind(name, meta(extra))).toBe(kind);
    });
  }

  it('lets the project choose the widget: options, autocomplete, address, cascade', () => {
    expect(
      fmcFieldKind('port', meta({ type: 'integer' }), { options: [{ value: 25, label: '25' }] }),
    ).toBe('select');
    expect(fmcFieldKind('fk', meta({ type: 'field', choices: [] }), { autocomplete: true })).toBe(
      'autocomplete',
    );
    expect(
      fmcFieldKind('street', meta(), {
        addressSearch: {
          suggest: () => {
            throw new Error();
          },
        },
      }),
    ).toBe('address');
    // una cascata su un campo senza scelte nei metadati
    expect(fmcFieldKind('city', meta({ type: 'integer' }), undefined, true)).toBe('select');
    // `autocomplete` senza scelte non fa una FK da un testo
    expect(fmcFieldKind('name', meta(), { autocomplete: true })).toBe('text');
  });
});

describe('fmcSpan', () => {
  it('uses the project value, between 1 and 12', () => {
    expect(fmcSpan('text', meta(), { span: 4 })).toBe(4);
    expect(fmcSpan('text', meta(), { span: 0 })).toBe(1);
    expect(fmcSpan('text', meta(), { span: 99 })).toBe(12);
    expect(fmcSpan('text', meta(), { span: 3.8 })).toBe(3);
  });

  it('defaults to half a row, a full row for wide fields and width full', () => {
    expect(fmcSpan('text', meta())).toBe(6);
    expect(fmcSpan('textarea', meta())).toBe(12);
    expect(fmcSpan('file', meta())).toBe(12);
    expect(fmcSpan('text', meta({ width: 'full' }))).toBe(12);
  });
});

describe('fmcBuildFields', () => {
  const metadata: FmcFormMetadata = {
    actions: {
      POST: {
        name: meta({ required: true, label: 'Name' }),
        id: meta({ read_only: true, type: 'integer' }),
        team_id: meta({ type: 'field', choices: [{ value: 7, display_name: 'Blue' }] }),
      },
      PUT: {
        name: meta({ required: true, label: 'Name' }),
        team_id: meta({ type: 'field', choices: [{ value: 7, display_name: 'Blue' }] }),
        extra: meta({ label: 'Only when editing' }),
      },
    },
  };

  it('skips read-only fields and keeps the order of the serializer', () => {
    const names = fmcBuildFields({ metadata, editing: false }).map((f) => f.name);
    expect(names).toEqual(['name', 'team_id']);
  });

  it('uses PUT when editing, with a fallback on POST', () => {
    expect(fmcBuildFields({ metadata, editing: true }).map((f) => f.name)).toEqual([
      'name',
      'team_id',
      'extra',
    ]);
    const onlyPost: FmcFormMetadata = { actions: { POST: metadata.actions!.POST } };
    expect(fmcBuildFields({ metadata: onlyPost, editing: true }).map((f) => f.name)).toEqual([
      'name',
      'team_id',
    ]);
  });

  it('reads the foreign key from the nested object of the record, as a string for the select', () => {
    const [, team] = fmcBuildFields({
      metadata,
      editing: true,
      record: { id: 1, name: 'A', team: { id: 7 } },
    });
    expect(team.initial).toBe('7');
  });

  it('starts a creation from the default of the metadata, and a copy from the prefill', () => {
    const withDefault: FmcFormMetadata = {
      actions: {
        POST: {
          active: meta({ type: 'boolean', initial: true }),
          qty: meta({ type: 'integer', initial: 3, max_length: undefined }),
          name: meta(),
        },
      },
    };
    const created = fmcBuildFields({ metadata: withDefault, editing: false });
    expect(created.map((f) => f.initial)).toEqual([true, 3, '']);
    const copied = fmcBuildFields({
      metadata: withDefault,
      editing: false,
      prefill: { active: false, qty: '5', name: 'Copy' },
    });
    expect(copied.map((f) => f.initial)).toEqual([false, 5, 'Copy']);
  });

  it('turns a datetime into the value of datetime-local, without the offset', () => {
    const at: FmcFormMetadata = { actions: { POST: { at: meta({ type: 'datetime' }) } } };
    const [f] = fmcBuildFields({
      metadata: at,
      editing: true,
      record: { at: '2026-06-19T14:30:00+02:00' },
    });
    expect(f.initial).toBe('2026-06-19T14:30');
    expect(fmcIsoToLocal('not a date')).toBe('not a date');
  });

  it('keeps year and month as numbers, and year-month as YYYY-MM', () => {
    const dates: FmcFormMetadata = {
      actions: {
        POST: {
          year: meta({ type: 'integer', input_type: 'year' }),
          month: meta({ type: 'date', input_type: 'year-month' }),
        },
      },
    };
    const fields = fmcBuildFields({
      metadata: dates,
      editing: true,
      record: { year: '2026', month: '2026-03-01' },
    });
    expect(fields.map((f) => f.initial)).toEqual([2026, '2026-03']);
  });

  it('recognises a write-only secret from <field>_set of the record, and never fills it', () => {
    const secret: FmcFormMetadata = {
      actions: { POST: { mail_password: meta({ required: true }) } },
    };
    const [saved] = fmcBuildFields({
      metadata: secret,
      editing: true,
      record: { mail_password: 'leaked', mail_password_set: true },
    });
    expect(saved.secretSet).toBe(true);
    expect(saved.initial).toBe('');
    expect(saved.kind).toBe('password');
    // già salvato: lasciarlo vuoto vuol dire «tienilo», quindi non è obbligatorio
    expect(saved.required).toBe(false);
    const [notSaved] = fmcBuildFields({
      metadata: secret,
      editing: true,
      record: { mail_password_set: false },
    });
    expect(notSaved.secretSet).toBe(false);
    expect(notSaved.required).toBe(true);
    const [created] = fmcBuildFields({ metadata: secret, editing: false });
    expect(created.secretSet).toBeNull();
  });

  it('does not require a password without <field>_set when editing, but does when creating', () => {
    const metadata: FmcFormMetadata = {
      actions: { POST: { token: meta({ input_type: 'password', required: true }) } },
    };
    const [editing] = fmcBuildFields({ metadata, editing: true, record: { token: 'x' } });
    expect(editing.secretSet).toBeNull();
    expect(editing.required).toBe(false);
    const [creating] = fmcBuildFields({ metadata, editing: false });
    expect(creating.required).toBe(true);
  });

  it('never fills a password field, with or without <field>_set (D38)', () => {
    const password: FmcFormMetadata = {
      actions: { POST: { token: meta({ input_type: 'password' }), password: meta() } },
    };
    const fields = fmcBuildFields({
      metadata: password,
      editing: true,
      record: { token: 'leaked', password: 'hash' },
    });
    expect(fields.map((f) => [f.kind, f.secretSet, f.initial])).toEqual([
      ['password', null, ''],
      ['password', null, ''],
    ]);
    const created = fmcBuildFields({
      metadata: { actions: { POST: { token: meta({ input_type: 'password', initial: 'x' }) } } },
      editing: false,
    });
    expect(created[0].initial).toBe('');
  });

  it('does not require a file that is already saved, and gives its address', () => {
    const doc: FmcFormMetadata = {
      actions: { POST: { logo: meta({ type: 'image upload', required: true }) } },
    };
    const [saved] = fmcBuildFields({
      metadata: doc,
      editing: true,
      record: { logo_url: '/media/logo.png' },
    });
    expect(saved.currentFile).toBe('/media/logo.png');
    expect(saved.required).toBe(false);
    expect(saved.initial).toBeNull();
    const [none] = fmcBuildFields({ metadata: doc, editing: true, record: { logo: null } });
    expect(none.required).toBe(true);
  });

  it('applies the cells: options make a select, hidden is not required, locked is marked', () => {
    const base: FmcFormMetadata = {
      actions: {
        POST: { port: meta({ type: 'integer', required: true }), code: meta({ required: true }) },
      },
    };
    const [port, code] = fmcBuildFields({
      metadata: base,
      editing: false,
      cells: {
        port: { options: [{ value: 25, label: 'SMTP' }] },
        code: { hidden: true, span: 3 },
      },
      locked: ['port'],
    });
    expect(port.kind).toBe('select');
    expect(port.choices).toEqual([{ value: 25, display_name: 'SMTP' }]);
    expect(port.locked).toBe(true);
    expect(code.hidden).toBe(true);
    expect(code.required).toBe(false);
    expect(code.span).toBe(3);
  });

  it('does not require a checkbox or a multiple choice', () => {
    const base: FmcFormMetadata = {
      actions: {
        POST: {
          ok: meta({ type: 'boolean', required: true }),
          tags: meta({ type: 'field', multiple: true, required: true, choices: [] }),
        },
      },
    };
    expect(fmcBuildFields({ metadata: base, editing: false }).map((f) => f.required)).toEqual([
      false,
      false,
    ]);
  });
});

describe('fmcValidators', () => {
  const run = (f: FmcFormField, value: unknown) =>
    fmcValidators(f).flatMap((v) => Object.keys(v({ value } as never) ?? {}));

  it('checks required, lengths, email and limits like the backend', () => {
    expect(run(field('a', { required: true }), '')).toContain('required');
    expect(run(field('a', { meta: meta({ max_length: 3 }) }), 'abcd')).toContain('maxlength');
    expect(run(field('a', { meta: meta({ min_length: 3 }) }), 'ab')).toContain('minlength');
    expect(run(field('a', { meta: meta({ type: 'email' }) }), 'nope')).toContain('email');
    const qty = field('q', {
      kind: 'number',
      meta: meta({ type: 'integer', min_value: 1, max_value: 5 }),
    });
    expect(run(qty, 0)).toContain('min');
    expect(run(qty, 9)).toContain('max');
    expect(run(qty, 3)).toEqual([]);
  });

  it('does not apply the length of a text to a number or a select', () => {
    expect(run(field('q', { kind: 'number', meta: meta({ max_length: 1 }) }), 123)).toEqual([]);
  });

  it('takes the limits of an amount from max_digits, the stricter side winning', () => {
    const decimal = (extra: Partial<FmcFieldMeta>) =>
      fmcNumberLimits(meta({ type: 'decimal', decimal_places: 2, max_digits: 6, ...extra }));
    expect(decimal({})).toEqual({ min: -9999.99, max: 9999.99 });
    expect(decimal({ min_value: 0, max_value: 500 })).toEqual({ min: 0, max: 500 });
    expect(decimal({ max_digits: 2 })).toEqual({ min: -0.99, max: 0.99 });
    expect(decimal({ decimal_places: 0 })).toEqual({ min: -999999, max: 999999 });
    // Nothing to say: more digits than a number holds, or no decimal_places
    expect(decimal({ max_digits: 20 })).toEqual({ min: null, max: null });
    expect(decimal({ decimal_places: undefined })).toEqual({ min: null, max: null });
    expect(fmcAmountDecimals(meta({ type: 'decimal' }))).toBeNull();
    expect(fmcAmountDecimals(meta({ type: 'float', decimal_places: 2 }))).toBeNull();
    expect(fmcAmountDecimals(meta({ type: 'decimal', decimal_places: 0 }))).toBe(0);
  });
});

describe('fmcSections', () => {
  const fields = ['name', 'vat', 'street', 'city', 'note'].map((n) => field(n));
  const groups = [
    { key: 'main', label: 'General', fields: ['name', 'vat'] },
    { key: 'place', label: 'Address', fields: ['street', 'city', 'ghost'] },
  ];

  it('makes one section per group, in the order of the group, with the notes', () => {
    const sections = fmcSections(fields, groups, { place: 'Used for invoices.' });
    expect(sections.map((s) => [s.key, s.label, s.note, s.fields.map((f) => f.name)])).toEqual([
      ['main', 'General', null, ['name', 'vat']],
      ['place', 'Address', 'Used for invoices.', ['street', 'city']],
      [FMC_META_OTHER_SECTION, null, null, ['note']],
    ]);
  });

  it('puts a field in one group only', () => {
    const twice = [
      { key: 'a', label: 'A', fields: ['name'] },
      { key: 'b', label: 'B', fields: ['name', 'vat'] },
    ];
    const sections = fmcSections(fields.slice(0, 2), twice);
    expect(sections.map((s) => s.fields.map((f) => f.name))).toEqual([['name'], ['vat']]);
  });

  it('is a single section without groups, and drops groups with nothing to draw', () => {
    const [only] = fmcSections(fields, undefined);
    expect(only.key).toBe(FMC_META_MAIN_SECTION);
    expect(only.label).toBeNull();
    expect(only.fields).toHaveLength(5);
    const hidden = fields.map((f) =>
      f.name === 'name' || f.name === 'vat' ? { ...f, hidden: true } : f,
    );
    expect(fmcSections(hidden, groups).map((s) => s.key)).toEqual([
      'place',
      FMC_META_OTHER_SECTION,
    ]);
  });

  it('keeps a group without fields when the page gives it content', () => {
    const sections = fmcSections(
      [],
      [{ key: 'rows', label: 'Rows', fields: [] }],
      {},
      new Set(['rows']),
    );
    expect(sections.map((s) => s.key)).toEqual(['rows']);
    expect(fmcSections([], [{ key: 'rows', label: 'Rows', fields: [] }])).toEqual([]);
  });
});

describe('fmcEnabledFields', () => {
  it('turns a field on when the other has a value', () => {
    const cells = { port: { enableWhen: 'use_smtp' } };
    expect(fmcEnabledFields(cells, { use_smtp: true })).toEqual({ port: true });
    expect(fmcEnabledFields(cells, { use_smtp: false })).toEqual({ port: false });
    expect(fmcEnabledFields(cells, { use_smtp: '' })).toEqual({ port: false });
    expect(fmcEnabledFields(cells, { use_smtp: null })).toEqual({ port: false });
    expect(fmcEnabledFields(cells, { use_smtp: [] })).toEqual({ port: false });
    // lo zero è un valore
    expect(fmcEnabledFields(cells, { use_smtp: 0 })).toEqual({ port: true });
  });

  it('turns a field on when the other has the given value, compared as text', () => {
    const cells = { vat: { enableWhen: { field: 'kind', equals: 2 } } };
    expect(fmcEnabledFields(cells, { kind: '2' })).toEqual({ vat: true });
    expect(fmcEnabledFields(cells, { kind: '3' })).toEqual({ vat: false });
    expect(fmcEnabledFields(cells, { kind: null })).toEqual({ vat: false });
  });

  it('ignores the cells without a rule', () => {
    expect(fmcEnabledFields({ a: { span: 3 } }, {})).toEqual({});
  });

  it('has the empty value of each kind', () => {
    expect(fmcEmptyValue('checkbox')).toBe(false);
    expect(fmcEmptyValue('multiselect')).toEqual([]);
    expect(fmcEmptyValue('text')).toBe('');
    expect(fmcEmptyValue('select')).toBeNull();
    expect(fmcHasValue(' ')).toBe(true);
  });
});

describe('fmcBuildBody', () => {
  it('sends JSON with the values of the fields, as the backend wants them', () => {
    const fields = [
      field('name'),
      field('active', { kind: 'checkbox' }),
      field('team_id', { kind: 'select', choices: [{ value: 7, display_name: 'Blue' }] }),
      field('tags', {
        kind: 'multiselect',
        choices: [
          { value: 1, display_name: 'a' },
          { value: 2, display_name: 'b' },
        ],
      }),
      field('qty', { kind: 'number' }),
    ];
    const { body, multipart } = fmcBuildBody(fields, {
      name: 'Rossi',
      active: true,
      team_id: '7',
      tags: ['2', '1'],
      qty: 4,
    });
    expect(multipart).toBe(false);
    // la select manda il valore originale del backend (un id numerico resta numero)
    expect(body).toEqual({ name: 'Rossi', active: true, team_id: 7, tags: [2, 1], qty: 4 });
  });

  it('omits an empty number, date or choice, unless the backend takes null', () => {
    const fields = [
      field('qty', { kind: 'number' }),
      field('qty_null', { kind: 'number', meta: meta({ allow_null: true }) }),
      field('day', { kind: 'date' }),
      field('team_id', { kind: 'select' }),
      field('team_null', { kind: 'select', meta: meta({ allow_null: true }) }),
      field('note'),
    ];
    const { body } = fmcBuildBody(fields, {
      qty: null,
      qty_null: null,
      day: null,
      team_id: null,
      team_null: '',
      note: '',
    });
    // un testo vuoto si manda: è il modo di svuotarlo
    expect(body).toEqual({ qty_null: null, team_null: null, note: '' });
  });

  it('never sends a locked field, or one the caller skips', () => {
    const fields = [field('a', { locked: true }), field('b'), field('c')];
    const { body } = fmcBuildBody(fields, { a: '1', b: '2', c: '3' }, { skip: new Set(['c']) });
    expect(body).toEqual({ b: '2' });
  });

  it('leaves a secret out when empty, and sends it when written', () => {
    const secret = field('mail_password', { kind: 'password', secretSet: true });
    expect(fmcBuildBody([secret], { mail_password: '' }).body).toEqual({});
    expect(fmcBuildBody([secret], { mail_password: 'new' }).body).toEqual({ mail_password: 'new' });
  });

  it('never sends an empty password, with or without <field>_set, and sends it when written', () => {
    const password = field('token', { kind: 'password', secretSet: null });
    expect(fmcBuildBody([password], { token: '' }).body).toEqual({});
    expect(fmcBuildBody([password], { token: null }).body).toEqual({});
    expect(fmcBuildBody([password], { token: 'new' }).body).toEqual({ token: 'new' });
  });

  it('writes no key for an empty list in FormData (a limit of DRF on a multipart PATCH)', () => {
    const fields = [field('tags', { kind: 'multiselect' }), field('logo', { kind: 'file' })];
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    const { body } = fmcBuildBody(fields, { tags: [], logo: file });
    expect((body as FormData).has('tags')).toBe(false);
    // in JSON la lista vuota parte
    expect(fmcBuildBody(fields, { tags: [], logo: null }).body).toEqual({ tags: [] });
  });

  it('adds the day to a year-month on a date field', () => {
    const month = field('month', {
      kind: 'date',
      meta: meta({ type: 'date', input_type: 'year-month' }),
    });
    expect(fmcBuildBody([month], { month: '2026-03' }).body).toEqual({ month: '2026-03-01' });
    const plain = field('year', {
      kind: 'date',
      meta: meta({ type: 'integer', input_type: 'year' }),
    });
    expect(fmcBuildBody([plain], { year: 2026 }).body).toEqual({ year: 2026 });
  });

  it('is JSON while there is no file, and FormData as soon as there is one (D13)', () => {
    const fields = [
      field('name'),
      field('logo', { kind: 'file' }),
      field('tags', { kind: 'multiselect' }),
    ];
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    const json = fmcBuildBody(fields, { name: 'A', logo: null, tags: ['1'] });
    expect(json.multipart).toBe(false);
    expect(json.body).toEqual({ name: 'A', tags: ['1'] });

    const multi = fmcBuildBody(fields, { name: 'A', logo: file, tags: ['1', '2'] });
    expect(multi.multipart).toBe(true);
    const data = multi.body as FormData;
    expect(data.get('name')).toBe('A');
    expect(data.getAll('tags')).toEqual(['1', '2']);
    expect(data.get('logo')).toBeInstanceOf(File);
  });

  it('asks to remove a saved file with null in JSON and an empty text in multipart', () => {
    const logo = field('logo', { kind: 'file' });
    expect(fmcBuildBody([logo], { logo: '' }).body).toEqual({ logo: null });
    const file = new File(['x'], 'a.pdf');
    const multi = fmcBuildBody([logo, field('doc', { kind: 'file' })], { logo: '', doc: file });
    expect((multi.body as FormData).get('logo')).toBe('');
  });

  it('sends opening hours as an object in JSON and as text in multipart', () => {
    const hours = field('hours', { kind: 'hours' });
    const week = { monday: { all_day: true, intervals: [] } };
    expect(fmcBuildBody([hours], { hours: week }).body).toEqual({ hours: week });
    const multi = fmcBuildBody([hours, field('logo', { kind: 'file' })], {
      hours: week,
      logo: new File(['x'], 'a.png'),
    });
    expect((multi.body as FormData).get('hours')).toBe(JSON.stringify(week));
  });

  it('adds the confirmation after a 409, in JSON and in multipart', () => {
    expect(fmcBuildBody([field('a')], { a: 'x' }, { confirm: true }).body).toEqual({
      a: 'x',
      confirm: true,
    });
    const multi = fmcBuildBody(
      [field('a'), field('logo', { kind: 'file' })],
      { a: 'x', logo: new File(['x'], 'a.png') },
      { confirm: true },
    );
    expect((multi.body as FormData).get('confirm')).toBe('true');
    expect(fmcBuildBody([field('a')], { a: 'x' }).body).not.toHaveProperty('confirm');
  });

  it('writes the rows of a list in FormData, and says which list it cannot carry', () => {
    const tags = field('tags', { kind: 'multiselect', initial: [] });
    const list = field('contacts', { kind: 'rows', initial: [{ id: 1 }] });
    const fields = [list, field('logo', { kind: 'file' })];
    const file = new File(['x'], 'a.png');
    const row = (values: Record<string, unknown>) => ({ id: 1, fields: [tags], values });
    const one = fmcBuildBody(fields, { contacts: [row({ tags: ['a'] })], logo: file });
    expect((one.body as FormData).get('contacts[0]tags')).toBe('a');
    expect(one.unsent).toBeUndefined();
    // DRF would keep only the last value of a multiple choice inside a row
    const two = fmcBuildBody(fields, { contacts: [row({ tags: ['a', 'b'] })], logo: file });
    expect(two.unsent).toEqual(['contacts']);
    // In JSON nothing is lost
    expect(fmcBuildBody(fields, { contacts: [] })).toEqual({
      body: { contacts: [] },
      multipart: false,
    });
  });
});

describe('fmcSplitServerErrors', () => {
  const drawn = new Set(['name', 'hours']);
  const labels = { vat: 'VAT number' };

  it('puts the error of a drawn field on that field', () => {
    const out = fmcSplitServerErrors({ name: ['Required.', 'Too short.'] }, drawn, labels);
    expect(out.byField).toEqual({ name: 'Required. Too short.' });
    expect(out.general).toEqual([]);
  });

  it('puts detail, non_field_errors and fields that are not drawn in the general message', () => {
    const out = fmcSplitServerErrors(
      {
        detail: 'Not allowed.',
        non_field_errors: ['Overlap.'],
        vat: ['Invalid.'],
        other: ['Bad.'],
      },
      drawn,
      labels,
    );
    expect(out.byField).toEqual({});
    expect(out.general).toEqual([
      'Not allowed.',
      'Overlap.',
      'VAT number: Invalid.',
      'other: Bad.',
    ]);
  });

  it('keeps the nested errors of the fields that want them as they are', () => {
    const out = fmcSplitServerErrors(
      { hours: { friday: ['Closes before it opens.'] } },
      drawn,
      labels,
      new Set(['hours']),
    );
    expect(out.nested).toEqual({ hours: { friday: ['Closes before it opens.'] } });
    expect(out.byField).toEqual({});
    // senza il campo nei nidificati, diventa un testo
    expect(fmcSplitServerErrors({ hours: { friday: ['x'] } }, drawn).byField).toEqual({
      hours: 'x',
    });
  });

  it('copes with a body that is not an object', () => {
    expect(fmcSplitServerErrors('Server error', drawn).general).toEqual(['Server error']);
    expect(fmcSplitServerErrors(null, drawn).general).toEqual([]);
    expect(fmcSplitServerErrors(['a', 'b'], drawn).general).toEqual(['a b']);
  });

  describe('fmcServerErrorBody', () => {
    it('gives the body of a 400 that is a plain object or a list of messages', () => {
      expect(fmcServerErrorBody(400, { name: ['x'] })).toEqual({ name: ['x'] });
      expect(fmcServerErrorBody(400, ['Not valid.'])).toEqual(['Not valid.']);
      expect(fmcServerErrorBody(400, 'text')).toBeNull();
      expect(fmcServerErrorBody(400, null)).toBeNull();
    });

    it('gives only the textual detail of the other 4xx', () => {
      expect(fmcServerErrorBody(403, { detail: 'No.', name: ['x'] })).toEqual({ detail: 'No.' });
      expect(fmcServerErrorBody(404, { detail: 'Not found.' })).toEqual({ detail: 'Not found.' });
      expect(fmcServerErrorBody(403, { name: ['x'] })).toBeNull();
      expect(fmcServerErrorBody(403, { detail: ['x'] })).toBeNull();
      expect(fmcServerErrorBody(404, '<html>Not found</html>')).toBeNull();
    });

    it('never gives the body of a network failure, a 5xx or a success', () => {
      expect(fmcServerErrorBody(0, new ProgressEvent('error'))).toBeNull();
      expect(fmcServerErrorBody(400, new ProgressEvent('error'))).toBeNull();
      expect(fmcServerErrorBody(502, '<html></html>')).toBeNull();
      expect(fmcServerErrorBody(500, { detail: 'Traceback' })).toBeNull();
      expect(fmcServerErrorBody(200, { name: ['x'] })).toBeNull();
      expect(fmcServerErrorBody(undefined, { name: ['x'] })).toBeNull();
    });
  });

  it('flattens lists and objects into a text', () => {
    expect(fmcFlattenError([{ a: ['x'] }, 'y', null])).toBe('x y');
    expect(fmcFlattenError(42)).toBe('42');
  });
});

describe('fmcAddressFill', () => {
  const suggestion = {
    label: 'Via Roma 10, 22100 Como (Como)',
    street: 'Via Roma',
    street_number: '10',
    city: 'Como',
    postal_code: '22100',
    province_name: 'Como',
  };
  const fields = [
    field('street'),
    field('street_number'),
    field('city'),
    field('postal_code'),
    field('province', {
      kind: 'select',
      choices: [
        { value: 'CO', display_name: 'Cómo' },
        { value: 'MI', display_name: 'Milano' },
      ],
    }),
    field('notes'),
  ];

  it('fills the fields with the same name as the keys, and never the label', () => {
    expect(fmcAddressFill(suggestion, fields)).toEqual({
      street: 'Via Roma',
      street_number: '10',
      city: 'Como',
      postal_code: '22100',
    });
  });

  it('follows the map of the project, and finds a choice by its text without accents', () => {
    const out = fmcAddressFill(suggestion, fields, {
      street: 'street',
      province_name: 'province',
      city: 'city',
    });
    expect(out).toEqual({ street: 'Via Roma', province: 'CO', city: 'Como' });
    // nessuna scelta con quel testo: il campo resta com'era
    expect(
      fmcAddressFill({ ...suggestion, province_name: 'Roma' }, fields, {
        province_name: 'province',
      }),
    ).toEqual({});
  });

  it('empties the number of a street, never touches locked or switched-off fields', () => {
    const out = fmcAddressFill(
      { ...suggestion, street_number: '' },
      fields.map((f) => (f.name === 'city' ? { ...f, locked: true } : f)),
      undefined,
      new Set(['postal_code']),
    );
    expect(out).toEqual({ street: 'Via Roma', street_number: '' });
  });
});

describe('fmcSameValue', () => {
  it('compares values, lists and objects by content, and a file by identity', () => {
    expect(fmcSameValue('a', 'a')).toBe(true);
    expect(fmcSameValue(null, null)).toBe(true);
    expect(fmcSameValue('a', 'b')).toBe(false);
    expect(fmcSameValue(null, '')).toBe(false);
    expect(fmcSameValue(['1', '2'], ['1', '2'])).toBe(true);
    expect(fmcSameValue(['1'], ['1', '2'])).toBe(false);
    expect(fmcSameValue({ monday: { all_day: true } }, { monday: { all_day: true } })).toBe(true);
    const file = new File(['x'], 'a.png');
    expect(fmcSameValue(file, file)).toBe(true);
    expect(fmcSameValue(file, new File(['x'], 'a.png'))).toBe(false);
  });
});

describe('small helpers', () => {
  it('removes duplicate choices by value', () => {
    expect(fmcDedupeChoices([{ value: 1 }, { value: '1' }, { value: 2 }])).toEqual([
      { value: 1 },
      { value: 2 },
    ]);
  });

  it('moves the help of a saved secret into the bubble', () => {
    const secret = field('p', {
      secretSet: true,
      meta: meta({ help_text: 'Used to send mail.', tooltip: 'Tip' }),
    });
    expect(fmcFieldHelp(secret, 'Saved.')).toEqual({
      help: 'Saved.',
      tooltip: 'Tip\nUsed to send mail.',
    });
    const plain = field('p', { meta: meta({ help_text: 'Help' }) });
    expect(fmcFieldHelp(plain, 'Saved.')).toEqual({ help: 'Help', tooltip: null });
  });
});
