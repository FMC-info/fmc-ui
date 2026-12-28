import { FmcServerErrors } from './server-errors';

const FIELDS = [
  'name',
  'tags',
  'contacts[].name',
  'contacts[].email',
  'visits[].jobs[].price',
  'address.city',
];
const LABELS = {
  contacts: 'Contacts',
  'contacts[].id': 'ID',
  visits: 'Visits',
};

const read = (body: unknown) => new FmcServerErrors(body, { fields: FIELDS, labels: LABELS });

describe('FmcServerErrors', () => {
  it('reads the native format of DRF, at any depth, with the index of the row sent', () => {
    const errors = read({
      name: ['Required.'],
      contacts: [{}, {}, { email: ['Not valid.', 'Too long.'] }],
      visits: [{}, { jobs: [{ price: ['Too low.'] }] }],
      address: { city: ['Unknown.'] },
    });
    expect(errors.at('name')).toBe('Required.');
    expect(errors.at('contacts[2].email')).toBe('Not valid. Too long.');
    expect(errors.at('contacts[1].email')).toBeNull();
    expect(errors.at('visits[1].jobs[0].price')).toBe('Too low.');
    expect(errors.at('address.city')).toBe('Unknown.');
    expect(errors.general).toEqual([]);
    expect(errors.size).toBe(4);
  });

  it('reads the errors of a list and of a row, in every form DRF gives them', () => {
    expect(read({ contacts: ['At most two.'] }).list('contacts')).toBe('At most two.');
    expect(read({ contacts: { non_field_errors: ['Not a list.'] } }).list('contacts')).toBe(
      'Not a list.',
    );
    expect(read({ contacts: 'Wrong.' }).list('contacts')).toBe('Wrong.');
    expect(read({ contacts: { '2': { email: ['Bad.'] } } }).at('contacts[2].email')).toBe('Bad.');
    expect(read({ contacts: [{}, { non_field_errors: ['Twice.'] }] }).row('contacts', 1)).toBe(
      'Twice.',
    );
    expect(read({ contacts: [{}, ['Twice.']] }).row('contacts', 1)).toBe('Twice.');
  });

  it('gives a simple field everything below it, as fmcSplitServerErrors does', () => {
    expect(read({ tags: { '0': ['Not a tag.'] } }).at('tags')).toBe('Not a tag.');
  });

  it('never loses an error: what has no place is general, with a readable label', () => {
    const errors = read({
      detail: 'Not allowed.',
      non_field_errors: ['Dates overlap.'],
      other: ['Nope.'],
      contacts: [{}, { id: ['Unknown row.'] }],
    });
    expect(errors.general).toEqual([
      'Not allowed.',
      'Dates overlap.',
      'other: Nope.',
      'Contacts 2: ID: Unknown row.',
    ]);
    expect(errors.size).toBe(0);
    expect(read('Broken.').general).toEqual(['Broken.']);
    expect(read(['Broken.']).general).toEqual(['Broken.']);
    expect(read(null).general).toEqual([]);
    expect(read({ contacts: {} }).general).toEqual([]);
  });

  it('moves the errors from the rows sent to the rows of the form, outer lists first', () => {
    const errors = read({ visits: [{}, { jobs: [{}, { price: ['Too low.'] }] }] })
      .mapRows('visits', [0, 2])
      .mapRows('visits[2].jobs', [1, 3]);
    expect(errors.at('visits[2].jobs[3].price')).toBe('Too low.');
    expect(errors.at('visits[1].jobs[1].price')).toBeNull();
  });

  it('keeps as general an error on a row that was not sent', () => {
    const errors = read({ contacts: [{}, { email: ['Bad.'] }] }).mapRows('contacts', [0]);
    expect(errors.size).toBe(0);
    expect(errors.general).toEqual(['Contacts 2: email: Bad.']);
  });

  it('moves the messages with a row that moves, up and down', () => {
    const errors = read({
      contacts: [{ email: ['First.'] }, { email: ['Second.'] }, { email: ['Third.'] }],
    });
    const at = (moved: typeof errors) => [0, 1, 2].map((i) => moved.at(`contacts[${i}].email`));
    expect(at(errors.moveRow('contacts', 0, 2))).toEqual(['Second.', 'Third.', 'First.']);
    expect(at(errors.moveRow('contacts', 2, 0))).toEqual(['Third.', 'First.', 'Second.']);
    expect(at(errors)).toEqual(['First.', 'Second.', 'Third.']);
  });

  it('drops the error of one path, and shifts the rows when one is removed, without changing', () => {
    const errors = read({
      contacts: [{ email: ['First.'] }, { email: ['Second.'] }, { email: ['Third.'] }],
    });
    const without = errors.without('contacts[0].email');
    expect(without.at('contacts[0].email')).toBeNull();
    expect(errors.at('contacts[0].email')).toBe('First.');
    const removed = errors.removeRow('contacts', 1);
    expect(removed.at('contacts[0].email')).toBe('First.');
    expect(removed.at('contacts[1].email')).toBe('Third.');
    expect(removed.at('contacts[2].email')).toBeNull();
    expect(errors.without('nothing')).toBe(errors);
  });

  it('writes the row of a general message as the page asks', () => {
    const errors = new FmcServerErrors(
      { contacts: [{ id: ['Unknown.'] }] },
      { fields: FIELDS, labels: LABELS, rowLabel: (label, row) => `${label}, row ${row}` },
    );
    expect(errors.general).toEqual(['Contacts, row 1: ID: Unknown.']);
  });
});
