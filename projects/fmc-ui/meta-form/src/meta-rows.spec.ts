// Nested rows of the metadata form (U33): a sheet with its rows, saved with one request.
import { NgTemplateOutlet } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal, viewChild } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { FmcCrudApi } from '@fmc/ui/http';
import { EMPTY, Subject } from 'rxjs';
import { FmcMetaForm } from './meta-form';
import { FmcFormRows } from './meta-templates';
import type { FmcFormCell, FmcFormMetadata } from './meta-types';

const CONTACT = {
  id: { type: 'integer', label: 'ID', read_only: true },
  name: { type: 'string', label: 'Contact name', max_length: 40 },
  email: { type: 'email', label: 'Email', required: true, max_length: 100 },
  fee: { type: 'decimal', label: 'Fee', max_digits: 8, decimal_places: 2, allow_null: true },
  since: { type: 'date', label: 'Since', allow_null: true },
  primary: { type: 'boolean', label: 'Primary' },
};

const list = (label: string, children: object, extra: object = {}) => ({
  type: 'field',
  required: true,
  read_only: false,
  label,
  child: { type: 'nested object', required: true, read_only: false, children },
  ...extra,
});

const META = {
  actions: {
    POST: {
      title: { type: 'string', label: 'Title', max_length: 50 },
      contacts: list('Contacts', CONTACT),
    },
  },
} as unknown as FmcFormMetadata;

const filled = (row: Readonly<Record<string, unknown>>) => !!(row['name'] || row['email']);

const CELLS = {
  contacts: { rows: { include: filled, create: () => ({ primary: false }) } },
} as Record<string, FmcFormCell>;

const RECORD = {
  id: 5,
  title: 'Alpha',
  contacts: [
    { id: 11, name: 'Ann', email: 'ann@x.it', fee: '10.50', since: '2024-01-15', primary: true },
    { id: 12, name: 'Bob', email: 'bob@x.it', fee: null, since: null, primary: false },
    { id: 13, name: 'Cleo', email: 'cleo@x.it', fee: '7.00', since: null, primary: false },
  ],
};

@Component({
  imports: [FmcMetaForm],
  template: `
    <fmc-meta-form
      path="clients/"
      [metadata]="metadata()"
      [record]="record()"
      [prefill]="prefill()"
      [cells]="cells()"
      [lockedFields]="locked()"
      (saved)="saved.push($event)"
      (dirtyChange)="dirty.push($event)"
    />
  `,
})
class Host {
  readonly metadata = signal<FmcFormMetadata>(META);
  readonly record = signal<Record<string, unknown> | null>(RECORD);
  readonly prefill = signal<Record<string, unknown> | null>(null);
  readonly cells = signal<Record<string, FmcFormCell>>(CELLS);
  readonly locked = signal<readonly string[]>([]);
  readonly form = viewChild.required(FmcMetaForm);
  readonly saved: unknown[] = [];
  readonly dirty: boolean[] = [];
}

// The page is OnPush: its own template has to follow the form
@Component({
  imports: [FmcMetaForm, FmcFormRows, ReactiveFormsModule],
  template: `
    <fmc-meta-form path="clients/" [metadata]="metadata" [record]="record">
      <ng-template
        fmcFormRows="contacts"
        let-contacts
        let-error="error"
        let-add="add"
        let-remove="remove"
        let-canAdd="canAdd"
      >
        @for (row of contacts.controls; track row; let i = $index) {
          <div class="own-row" data-fmc-row [formGroup]="row">
            <input class="own-email" formControlName="email" />
            <span class="own-error">{{ error('[' + i + '].email') }}</span>
            <button type="button" class="own-remove" (click)="remove(i)">-</button>
          </div>
        }
        @if (canAdd) {
          <button type="button" class="fmc-meta-row-add" (click)="add()">+</button>
        }
      </ng-template>
    </fmc-meta-form>
  `,
})
class OwnRows {
  readonly metadata = META;
  readonly record = RECORD;
}

describe('FmcMetaForm, nested rows (U33)', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  let http: HttpTestingController;

  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  };

  const create = async (init: (h: Host) => void = () => undefined) => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    init(host);
    await settle();
  };

  const rows = () => [...el.querySelectorAll<HTMLElement>('[data-fmc-row]')];
  const field = (row: number, name: string) =>
    rows()[row].querySelector<HTMLInputElement>(`[id$="-${name}"]`)!;
  const type = async (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  const click = async (selector: string | HTMLElement) => {
    const target =
      typeof selector === 'string' ? el.querySelector<HTMLElement>(selector)! : selector;
    target.click();
    await settle();
  };
  const submit = () => click('.fmc-meta-submit');
  const addButton = () => el.querySelector<HTMLButtonElement>('.fmc-meta-row-add')!;
  const removeButton = (row: number) =>
    rows()[row].querySelector<HTMLButtonElement>('.fmc-meta-row-remove')!;
  const request = (method = 'PATCH', url = 'api/clients/5/') => http.expectOne({ method, url });
  const refuse = async (body: object, method = 'PATCH', url = 'api/clients/5/') => {
    request(method, url).flush(body, { status: 400, statusText: 'Bad request' });
    await settle();
  };
  /** The texts that describe a control: help, tooltip and error. */
  const described = (control: HTMLElement) =>
    (control.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => el.querySelector(`#${id}`)?.textContent?.trim())
      .filter(Boolean);
  const invalid = () => [...el.querySelectorAll<HTMLElement>('[aria-invalid="true"]')];
  const listError = () => el.querySelector('.fmc-meta-rows-error[role="alert"]')?.textContent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    el.remove();
  });

  it('draws a `child` with children as rows, never as a text field', async () => {
    await create();
    expect(rows()).toHaveLength(3);
    expect(el.querySelector('[id$="-contacts"] input, input[id$="-contacts"]')).toBeNull();
    expect(el.querySelector('.fmc-meta-rows > legend')!.textContent).toContain('Contacts');
    expect(field(0, 'email').value).toBe('ann@x.it');
    expect(rows()[0].querySelector('[id$="-id"]')).toBeNull();
    // Each row is a named group of the grid
    expect(rows()[1].getAttribute('role')).toBe('group');
    const title = el.querySelector(`#${rows()[1].getAttribute('aria-labelledby')}`)!;
    expect(title.textContent!.trim()).toBe('Contacts, row 2');
    expect(rows()[1].querySelector('.fmc-meta-grid')).not.toBeNull();
  });

  it('sends the rows in one body, with their id and the values converted like the other fields', async () => {
    await create();
    await submit();
    const sent = request();
    expect(sent.request.body).toEqual({
      title: 'Alpha',
      contacts: [
        { id: 11, name: 'Ann', email: 'ann@x.it', fee: 10.5, since: '2024-01-15', primary: true },
        { id: 12, name: 'Bob', email: 'bob@x.it', fee: null, since: null, primary: false },
        { id: 13, name: 'Cleo', email: 'cleo@x.it', fee: 7, since: null, primary: false },
      ],
    });
    sent.flush({ id: 5 });
  });

  it('fills the rows of a copy without their id', async () => {
    await create((h) => {
      h.record.set(null);
      h.prefill.set(RECORD);
    });
    expect(rows()).toHaveLength(3);
    await submit();
    const sent = request('POST', 'api/clients/');
    expect(sent.request.body.contacts.map((c: object) => 'id' in c)).toEqual([false, false, false]);
    expect(sent.request.body.contacts[0].email).toBe('ann@x.it');
    sent.flush({ id: 6 });
  });

  it('puts the error of `contacts[2].email` on its row, with an empty row dropped before it', async () => {
    await create();
    await click(addButton());
    // The order in the form: Ann, (empty, not sent), Bob, Cleo
    await click(removeButton(1));
    await click(removeButton(1));
    await click(addButton());
    await click(addButton());
    await type(field(2, 'email'), 'bob2@x.it');
    await click(addButton());
    await type(field(3, 'email'), 'cleo2@x.it');
    await submit();
    const sent = request();
    expect(sent.request.body.contacts.map((c: { email: string }) => c.email)).toEqual([
      'ann@x.it',
      'bob2@x.it',
      'cleo2@x.it',
    ]);
    sent.flush(
      { contacts: [{}, {}, { email: ['Already used.'] }] },
      { status: 400, statusText: 'Bad request' },
    );
    await settle();
    expect(invalid()).toEqual([field(3, 'email')]);
    expect(described(field(3, 'email'))).toContain('Already used.');
    expect(document.activeElement).toBe(field(3, 'email'));
  });

  it('keeps «Save» enabled and the values after a 400, and sends a second request', async () => {
    await create();
    await type(field(1, 'name'), 'Robert');
    await submit();
    await refuse({ contacts: [{}, { email: ['Already used.'] }, {}] });
    expect(el.querySelector<HTMLButtonElement>('.fmc-meta-submit')!.disabled).toBe(false);
    expect(field(1, 'name').value).toBe('Robert');
    expect(el.querySelector('.fmc-meta-error')!.textContent).toContain('Check the highlighted');
    await submit();
    const again = request();
    expect(again.request.body.contacts[1].name).toBe('Robert');
    again.flush({ id: 5 });
    await settle();
    expect(host.saved).toEqual([{ id: 5 }]);
    expect(invalid()).toEqual([]);
  });

  it('drops the error of a field when that field changes, not when another one does', async () => {
    await create();
    await submit();
    await refuse({ contacts: [{ email: ['Already used.'] }, { email: ['Too old.'] }, {}] });
    expect(invalid()).toHaveLength(2);
    await type(field(0, 'name'), 'Anna');
    expect(invalid()).toHaveLength(2);
    await type(field(0, 'email'), 'anna@x.it');
    expect(invalid()).toEqual([field(1, 'email')]);
  });

  it('moves the errors with their rows when a row is removed', async () => {
    await create();
    await submit();
    await refuse({
      contacts: [{ email: ['First.'] }, { email: ['Second.'] }, { email: ['Third.'] }],
    });
    await click(removeButton(0));
    expect(rows()).toHaveLength(2);
    expect(described(field(0, 'email'))).toContain('Second.');
    expect(described(field(1, 'email'))).toContain('Third.');
    await click(removeButton(1));
    expect(invalid()).toEqual([field(0, 'email')]);
    expect(el.textContent).not.toContain('Third.');
  });

  it('writes the error of the whole list under it, and takes it away when the list changes', async () => {
    await create();
    await submit();
    await refuse({ contacts: ['Two contacts at most.'] });
    expect(listError()).toContain('Two contacts at most.');
    await click(removeButton(2));
    expect(listError()).toBeUndefined();
  });

  it('reads the object forms of a list error of DRF', async () => {
    await create();
    await submit();
    await refuse({ contacts: { '2': { email: ['Third.'] } } });
    expect(described(field(2, 'email'))).toContain('Third.');
    await submit();
    await refuse({ contacts: { non_field_errors: ['Send at least four.'] } });
    expect(listError()).toContain('Send at least four.');
  });

  it('never loses an error: what has no place goes to the general message with its labels', async () => {
    await create();
    await submit();
    await refuse({ contacts: [{}, { id: ['Unknown row.'] }] });
    expect(el.querySelector('.fmc-meta-error')!.textContent).toContain(
      'Contacts, row 2: ID: Unknown row.',
    );
  });

  it('is dirty when only a row changes, or is added', async () => {
    await create();
    expect(host.form().dirty()).toBe(false);
    await type(field(2, 'name'), 'Clea');
    expect(host.form().dirty()).toBe(true);
    host.record.set({ ...RECORD });
    await settle();
    expect(host.form().dirty()).toBe(false);
    await click(addButton());
    expect(host.form().dirty()).toBe(true);
    expect(host.dirty).toEqual([true, false, true]);
  });

  it('does not block the save for the empty rows it does not send', async () => {
    await create();
    await click(addButton());
    await submit();
    const sent = request();
    expect(sent.request.body.contacts).toHaveLength(3);
    sent.flush({ id: 5 });
    await settle();
    expect(invalid()).toEqual([]);
  });

  it('moves the focus and says so when a row is added or removed', async () => {
    await create();
    await click(addButton());
    expect(document.activeElement).toBe(field(3, 'name'));
    const status = () => el.querySelector('.fmc-meta-rows [role="status"]')!.textContent!.trim();
    expect(status()).toBe('Contacts, row 4 added.');
    await click(removeButton(3));
    expect(document.activeElement).toBe(field(2, 'name'));
    expect(status()).toBe('Contacts, row 4 removed.');
    await click(removeButton(2));
    await click(removeButton(1));
    await click(removeButton(0));
    expect(document.activeElement).toBe(addButton());
    expect(addButton().getAttribute('aria-label')).toBe('Add to Contacts');
  });

  it('keeps the limits of the rows: max_length of the list, canRemove of the page', async () => {
    await create((h) => {
      h.metadata.set({
        actions: { POST: { contacts: list('Contacts', CONTACT, { max_length: 3 }) } },
      } as unknown as FmcFormMetadata);
      h.cells.set({
        contacts: {
          rows: { canRemove: (row: Record<string, unknown>) => row['id'] !== 11 },
        },
      } as Record<string, FmcFormCell>);
    });
    expect(el.querySelector('.fmc-meta-row-add')).toBeNull();
    expect(removeButton(0)).toBeNull();
    await click(removeButton(1));
    expect(addButton()).not.toBeNull();
  });

  it('draws a locked list without buttons and never sends it', async () => {
    await create((h) => h.locked.set(['contacts']));
    expect(field(0, 'email').disabled).toBe(true);
    expect(el.querySelector('.fmc-meta-row-add, .fmc-meta-row-remove')).toBeNull();
    await submit();
    const sent = request();
    expect(sent.request.body).toEqual({ title: 'Alpha' });
    sent.flush({ id: 5 });
  });

  it('does not draw nor send a list that the record does not have', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await create((h) => h.record.set({ id: 5, title: 'Alpha' }));
    expect(el.querySelector('.fmc-meta-rows')).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('contacts'));
    await submit();
    const sent = request();
    expect(sent.request.body).toEqual({ title: 'Alpha' });
    sent.flush({ id: 5 });
    warn.mockRestore();
  });

  it('skips a single nested object, with a warning, instead of drawing a text field', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await create((h) => {
      h.metadata.set({
        actions: {
          POST: {
            title: { type: 'string', label: 'Title', max_length: 50 },
            address: { type: 'nested object', label: 'Address', children: {} },
          },
        },
      } as unknown as FmcFormMetadata);
      h.record.set({ id: 5, title: 'Alpha', address: { city: 'Roma' } });
    });
    expect(el.querySelector('[id$="-address"]')).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('address'));
    await submit();
    const sent = request();
    expect(sent.request.body).toEqual({ title: 'Alpha' });
    sent.flush(
      { address: { city: ['Unknown city.'] } },
      { status: 400, statusText: 'Bad request' },
    );
    await settle();
    // Not drawn, so in the general message, with its label
    expect(el.querySelector('.fmc-meta-error')!.textContent).toContain('Address: Unknown city.');
    warn.mockRestore();
  });

  it('draws rows inside rows, with the error on the row of the second level', async () => {
    const jobs = {
      id: { type: 'integer', label: 'ID', read_only: true },
      note: { type: 'string', label: 'Note', max_length: 50 },
    };
    await create((h) => {
      h.cells.set({});
      h.metadata.set({
        actions: { POST: { visits: list('Visits', { jobs: list('Jobs', jobs) }) } },
      } as unknown as FmcFormMetadata);
      h.record.set({
        id: 5,
        visits: [
          { id: 1, jobs: [{ id: 2, note: 'a' }] },
          {
            id: 3,
            jobs: [
              { id: 4, note: 'b' },
              { id: 6, note: 'c' },
            ],
          },
        ],
      });
    });
    const note = (value: string) =>
      [...el.querySelectorAll<HTMLInputElement>('input[id$="-note"]')].find(
        (i) => i.value === value,
      )!;
    await submit();
    const sent = request();
    expect(sent.request.body.visits[1]).toEqual({
      id: 3,
      jobs: [
        { id: 4, note: 'b' },
        { id: 6, note: 'c' },
      ],
    });
    sent.flush(
      { visits: [{}, { jobs: [{}, { note: ['Too short.'], non_field_errors: ['Twice.'] }] }] },
      { status: 400, statusText: 'Bad request' },
    );
    await settle();
    expect(invalid()).toEqual([note('c')]);
    expect(described(note('c'))).toContain('Too short.');
    expect(el.textContent).toContain('Twice.');
    // The first visit goes away: the errors of the second one follow it
    await click(removeButton(0));
    expect(invalid()).toEqual([note('c')]);
  });

  it('sends the rows in a FormData with the names DRF reads, when there is a file', async () => {
    await create((h) => {
      h.metadata.set({
        actions: {
          POST: {
            logo: { type: 'file upload', label: 'Logo' },
            contacts: list('Contacts', CONTACT),
          },
        },
      } as unknown as FmcFormMetadata);
    });
    const file = new File(['x'], 'a.txt');
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    await submit();
    const sent = request();
    const body = sent.request.body as FormData;
    expect(body.get('contacts[0]id')).toBe('11');
    expect(body.get('contacts[0]email')).toBe('ann@x.it');
    expect(body.get('contacts[0]fee')).toBe('10.5');
    expect(body.get('contacts[1]fee')).toBe('');
    expect(body.get('contacts[2]primary')).toBe('false');
    expect(body.get('logo')).toBeInstanceOf(File);
    sent.flush({ id: 5 });
  });

  it('does not send a list emptied together with a file: FormData cannot say it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await create((h) => {
      h.metadata.set({
        actions: {
          POST: {
            logo: { type: 'file upload', label: 'Logo' },
            contacts: list('Contacts', CONTACT),
          },
        },
      } as unknown as FmcFormMetadata);
    });
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'a.txt')],
      configurable: true,
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 3; i++) await click(removeButton(0));
    await submit();
    http.expectNone({ method: 'PATCH', url: 'api/clients/5/' });
    expect(listError()).toContain('Contacts cannot be saved together with a file.');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('takes the id of the new rows from the answer, so a second save does not create them again', async () => {
    await create();
    await click(addButton());
    await type(field(3, 'email'), 'new@x.it');
    await submit();
    request().flush({ id: 5, contacts: [{ id: 11 }, { id: 12 }, { id: 13 }, { id: 14 }] });
    await settle();
    await submit();
    const again = request();
    expect(again.request.body.contacts[3].id).toBe(14);
    again.flush({ id: 5 });
  });

  // A saved row or a new one as the server writes it back: decimals as text, empty as null
  const stored = (id: number, email: string, extra: object = {}) => ({
    id,
    name: '',
    email,
    fee: null,
    since: null,
    primary: false,
    ...extra,
  });
  const ann = stored(11, 'ann@x.it', {
    name: 'Ann',
    fee: '10.50',
    since: '2024-01-15',
    primary: true,
  });
  const bob = stored(12, 'bob@x.it', { name: 'Bob' });
  const cleo = stored(13, 'cleo@x.it', { name: 'Cleo', fee: '7.00' });

  const addContact = async (email: string, name = '') => {
    await click(addButton());
    const row = rows().length - 1;
    await type(field(row, 'email'), email);
    if (name) await type(field(row, 'name'), name);
  };
  /** Saves, answers `body`, saves again and gives the rows of the second body. */
  const saveTwice = async (body: object) => {
    await submit();
    request().flush(body);
    await settle();
    await submit();
    const again = request();
    again.flush({ id: 5 });
    await settle();
    return again.request.body.contacts as { id?: number; email: string }[] | undefined;
  };
  const idsByEmail = (contacts: { id?: number; email: string }[]) =>
    contacts.map((c) => [c.email, c.id]);

  it('gives each new row its own id when the answer comes in another order', async () => {
    await create();
    await addContact('zed@x.it', 'Zed');
    await addContact('alan@x.it', 'Alan');
    const second = await saveTwice({
      id: 5,
      contacts: [
        ann,
        bob,
        cleo,
        stored(15, 'alan@x.it', { name: 'Alan' }),
        stored(14, 'zed@x.it', { name: 'Zed' }),
      ],
    });
    expect(idsByEmail(second!)).toEqual([
      ['ann@x.it', 11],
      ['bob@x.it', 12],
      ['cleo@x.it', 13],
      ['zed@x.it', 14],
      ['alan@x.it', 15],
    ]);
  });

  it('finds a new row that the answer puts before the saved ones', async () => {
    await create();
    await addContact('aaa@x.it');
    const second = await saveTwice({
      id: 5,
      contacts: [stored(14, 'aaa@x.it'), ann, bob, cleo],
    });
    expect(idsByEmail(second!)).toEqual([
      ['ann@x.it', 11],
      ['bob@x.it', 12],
      ['cleo@x.it', 13],
      ['aaa@x.it', 14],
    ]);
  });

  it('rebuilds the list from the answer when two new rows cannot be told apart', async () => {
    await create();
    await addContact('twin@x.it');
    await addContact('twin@x.it');
    const second = await saveTwice({
      id: 5,
      contacts: [stored(14, 'twin@x.it'), ann, stored(15, 'twin@x.it'), bob, cleo],
    });
    expect(idsByEmail(second!)).toEqual([
      ['twin@x.it', 14],
      ['ann@x.it', 11],
      ['twin@x.it', 15],
      ['bob@x.it', 12],
      ['cleo@x.it', 13],
    ]);
    expect(rows()).toHaveLength(5);
    expect(field(0, 'email').value).toBe('twin@x.it');
    expect(host.form().dirty()).toBe(false);
  });

  it('shows what the server stored when it wrote a new row differently', async () => {
    await create();
    await addContact('New@X.it');
    const second = await saveTwice({ id: 5, contacts: [ann, bob, cleo, stored(14, 'new@x.it')] });
    expect(field(3, 'email').value).toBe('new@x.it');
    expect(second![3]).toMatchObject({ id: 14, email: 'new@x.it' });
  });

  it('does not send again a list whose new rows the answer does not give back, and says so', async () => {
    await create();
    await addContact('new@x.it');
    const second = await saveTwice({ id: 5 });
    expect(second).toBeUndefined();
    const said = el.querySelector('.fmc-meta-rows-stale')!.textContent;
    expect(said).toContain('Contacts');
    expect(said).toContain('Reload');
    expect(el.querySelector('.fmc-meta-rows [role="status"]')!.textContent).toContain('Reload');
    expect(rows()).toHaveLength(4);
    expect(field(3, 'email').disabled).toBe(true);
    expect(el.querySelector('.fmc-meta-row-add, .fmc-meta-row-remove')).toBeNull();
  });

  it('keeps sending the saved rows when the answer has no list', async () => {
    await create();
    const second = await saveTwice({ id: 5 });
    expect(second!.map((c) => c.id)).toEqual([11, 12, 13]);
    expect(el.querySelector('.fmc-meta-rows-stale')).toBeNull();
  });

  it('does not guess the id of two new rows from an answer with the ids alone', async () => {
    await create();
    await addContact('zed@x.it');
    await addContact('alan@x.it');
    const second = await saveTwice({
      id: 5,
      contacts: [{ id: 11 }, { id: 12 }, { id: 13 }, { id: 14 }, { id: 15 }],
    });
    expect(second).toBeUndefined();
    expect(el.querySelector('.fmc-meta-rows-stale')).not.toBeNull();
  });

  it('gives the ids of the rows inside a row by their values too', async () => {
    const jobs = {
      id: { type: 'integer', label: 'ID', read_only: true },
      note: { type: 'string', label: 'Note', max_length: 50 },
    };
    await create((h) => {
      h.cells.set({});
      h.metadata.set({
        actions: { POST: { visits: list('Visits', { jobs: list('Jobs', jobs) }) } },
      } as unknown as FmcFormMetadata);
      h.record.set({ id: 5, visits: [{ id: 1, jobs: [] }] });
    });
    const inner = () => el.querySelector<HTMLButtonElement>('.fmc-meta-row .fmc-meta-row-add')!;
    const notes = () => [...el.querySelectorAll<HTMLInputElement>('input[id$="-note"]')];
    await click(inner());
    await type(notes()[0], 'b');
    await click(inner());
    await type(notes()[1], 'a');
    await submit();
    request().flush({
      id: 5,
      visits: [
        {
          id: 1,
          jobs: [
            { id: 8, note: 'a' },
            { id: 9, note: 'b' },
          ],
        },
      ],
    });
    await settle();
    await submit();
    const again = request();
    expect(again.request.body.visits[0].jobs).toEqual([
      { id: 9, note: 'b' },
      { id: 8, note: 'a' },
    ]);
    again.flush({ id: 5 });
  });

  const KEYED = {
    id: { type: 'integer', label: 'ID', read_only: true },
    name: { type: 'string', label: 'Name', max_length: 40 },
    key: { type: 'string', label: 'Key', input_type: 'password', required: true, max_length: 40 },
  };

  for (const [what, extra] of [
    ['a password', {}],
    ['a secret that the answer says is saved', { key_set: true }],
  ] as const) {
    it(`does not ask again in a saved row for ${what}`, async () => {
      await create((h) => {
        h.cells.set({});
        h.metadata.set({
          actions: { POST: { contacts: list('Contacts', KEYED) } },
        } as unknown as FmcFormMetadata);
        h.record.set({ id: 5, contacts: [] });
      });
      await click(addButton());
      await type(field(0, 'name'), 'a');
      await type(field(0, 'key'), 's3cret');
      await submit();
      request().flush({ id: 5, contacts: [{ id: 1, name: 'a', ...extra }] });
      await settle();
      expect(field(0, 'key').value).toBe('');
      expect(field(0, 'key').getAttribute('aria-required')).toBeNull();
      await submit();
      const again = request();
      expect(again.request.body.contacts).toEqual([{ id: 1, name: 'a' }]);
      again.flush({ id: 5 });
    });
  }

  it('compares a list emptied with a file with the rows of the last save', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await create((h) => {
      h.metadata.set({
        actions: {
          POST: {
            logo: { type: 'file upload', label: 'Logo' },
            contacts: list('Contacts', CONTACT),
          },
        },
      } as unknown as FmcFormMetadata);
      h.record.set({ id: 5, contacts: [] });
    });
    await addContact('a@x.it');
    await submit();
    request().flush({ id: 5, contacts: [stored(21, 'a@x.it')] });
    await settle();
    await click(removeButton(0));
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'a.txt')],
      configurable: true,
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    await submit();
    http.expectNone({ method: 'PATCH', url: 'api/clients/5/' });
    expect(listError()).toContain('Contacts cannot be saved together with a file.');
    warn.mockRestore();
  });

  it('blocks the save for a row that is sent and not valid, not for the one left empty', async () => {
    await create();
    await click(addButton());
    await click(addButton());
    await type(field(4, 'name'), 'No address');
    await submit();
    http.expectNone({ method: 'PATCH', url: 'api/clients/5/' });
    expect(invalid()).toEqual([field(4, 'email')]);
    expect(document.activeElement).toBe(field(4, 'email'));
  });

  it('gives a new row the initial values of the metadata, then those of `create`', async () => {
    await create((h) => {
      h.metadata.set({
        actions: {
          POST: {
            contacts: list('Contacts', {
              name: { type: 'string', label: 'Name', max_length: 40, initial: 'Office' },
              email: { type: 'email', label: 'Email' },
            }),
          },
        },
      } as unknown as FmcFormMetadata);
      h.cells.set({
        contacts: { rows: { create: () => ({ email: 'a@x.it' }), addLabel: 'Add a contact' } },
      } as Record<string, FmcFormCell>);
      h.record.set({ id: 5, contacts: [] });
    });
    expect(addButton().textContent!.trim()).toBe('Add a contact');
    expect(addButton().getAttribute('aria-label')).toBeNull();
    await click(addButton());
    expect(field(0, 'name').value).toBe('Office');
    expect(field(0, 'email').value).toBe('a@x.it');
  });

  const GATED = {
    contacts: {
      enableWhen: 'title',
      rows: { cells: { fee: { enableWhen: 'primary' } } },
    },
  } as Record<string, FmcFormCell>;
  const title = () => el.querySelector<HTMLInputElement>('input[id$="-title"]')!;

  it('switches off a list whose `enableWhen` goes off: the rows stay, their key is not sent', async () => {
    await create((h) => h.cells.set(GATED));
    await type(title(), '');
    expect(rows()).toHaveLength(3);
    expect(field(0, 'email').disabled).toBe(true);
    expect(el.querySelector('.fmc-meta-row-add, .fmc-meta-row-remove')).toBeNull();
    await submit();
    const sent = request();
    expect(sent.request.body).toEqual({ title: '' });
    sent.flush({ id: 5 });
    await settle();
    await type(title(), 'Beta');
    expect(addButton()).not.toBeNull();
    expect(field(0, 'email').disabled).toBe(false);
    // The rules inside each row hold again
    expect(field(0, 'fee').disabled).toBe(false);
    expect(field(1, 'fee').disabled).toBe(true);
    await submit();
    const again = request();
    expect(again.request.body.contacts.map((c: { id: number }) => c.id)).toEqual([11, 12, 13]);
    again.flush({ id: 5 });
  });

  it('keeps the rows of a record opened with the list switched off', async () => {
    await create((h) => {
      h.cells.set(GATED);
      h.record.set({ ...RECORD, title: '' });
    });
    expect(rows()).toHaveLength(3);
    expect(field(0, 'email').disabled).toBe(true);
    await submit();
    const sent = request();
    expect(sent.request.body).toEqual({ title: '' });
    sent.flush({ id: 5 });
  });

  it('sends an empty list for a switched off list of a new record: there is nothing to keep', async () => {
    await create((h) => {
      h.cells.set(GATED);
      h.record.set(null);
    });
    await submit();
    const sent = request('POST', 'api/clients/');
    expect(sent.request.body).toEqual({ title: '', contacts: [] });
    sent.flush({ id: 6 });
  });

  it('applies `enableWhen` inside each row, and shows the columns of `cells`', async () => {
    await create((h) =>
      h.cells.set({
        contacts: {
          rows: { cells: { fee: { enableWhen: 'primary', span: 4, suffix: 'EUR' } } },
        },
      } as Record<string, FmcFormCell>),
    );
    expect(field(0, 'fee').disabled).toBe(false);
    expect(field(1, 'fee').disabled).toBe(true);
    expect(field(0, 'fee').closest<HTMLElement>('.fmc-meta-cell')!.style.cssText).toContain('4');
    expect(rows()[0].querySelector('.fmc-amount-suffix')!.textContent).toBe('EUR');
  });

  it('lets the page draw the rows with `fmcFormRows`: same controls, errors, add and remove', async () => {
    const own = TestBed.createComponent(OwnRows);
    el = own.nativeElement as HTMLElement;
    document.body.appendChild(el);
    const wait = async () => {
      for (let i = 0; i < 3; i++) {
        own.detectChanges();
        await own.whenStable();
      }
    };
    const emails = () => [...el.querySelectorAll<HTMLInputElement>('.own-email')];
    const errors = () => [...el.querySelectorAll('.own-error')].map((e) => e.textContent);
    await wait();
    expect(el.querySelector('.fmc-meta-row')).toBeNull();
    expect(emails().map((i) => i.value)).toEqual(['ann@x.it', 'bob@x.it', 'cleo@x.it']);
    el.querySelector<HTMLButtonElement>('.fmc-meta-submit')!.click();
    await wait();
    request().flush(
      { contacts: [{}, {}, { email: ['Taken.'] }] },
      { status: 400, statusText: 'Bad request' },
    );
    await wait();
    expect(errors()).toEqual(['', '', 'Taken.']);
    el.querySelector<HTMLButtonElement>('.own-remove')!.click();
    await wait();
    expect(errors()).toEqual(['', 'Taken.']);
    el.querySelector<HTMLButtonElement>('.fmc-meta-row-add')!.click();
    await wait();
    expect(emails()).toHaveLength(3);
    expect(el.querySelector('.fmc-meta-rows [role="status"]')!.textContent).toContain(
      'row 3 added',
    );
  });

  // A saved row not sent is a row deleted: `include` only drops the rows still to be created

  const optionalEmail = {
    actions: {
      POST: {
        contacts: list('Contacts', {
          ...CONTACT,
          email: { type: 'email', label: 'Email', max_length: 100 },
        }),
      },
    },
  } as unknown as FmcFormMetadata;

  const emptyRow = async (row: number) => {
    await type(field(row, 'name'), '');
    await type(field(row, 'email'), '');
  };
  const noRequest = () => http.expectNone({ method: 'PATCH', url: 'api/clients/5/' });

  it('checks a saved row emptied, instead of leaving it out to be deleted', async () => {
    await create();
    await emptyRow(1);
    expect(rows()[1].hasAttribute('data-fmc-skipped')).toBe(false);
    await submit();
    noRequest();
    expect(invalid()).toEqual([field(1, 'email')]);
    expect(document.activeElement).toBe(field(1, 'email'));
    expect(el.querySelector('fmc-message [role="status"]')?.textContent?.trim() ?? '').toBe('');
  });

  it('sends a saved row emptied that nothing is asked of, with its id', async () => {
    await create((h) => h.metadata.set(optionalEmail));
    await emptyRow(1);
    await submit();
    const sent = request();
    expect(sent.request.body.contacts).toHaveLength(3);
    expect(sent.request.body.contacts[1]).toMatchObject({ id: 12, name: '', email: '' });
    sent.flush({ id: 5 });
  });

  it('keeps a saved row that cannot be removed, whatever `include` says', async () => {
    await create((h) =>
      h.cells.set({
        contacts: {
          rows: {
            include: filled,
            min: 3,
            canRemove: (row: Record<string, unknown>) => !row['primary'],
          },
        },
      } as Record<string, FmcFormCell>),
    );
    await emptyRow(0);
    expect(removeButton(0)).toBeNull();
    await submit();
    noRequest();
    expect(invalid()).toEqual([field(0, 'email')]);
  });

  it('stops the save for a half written value that `include` reads in a saved row', async () => {
    await create((h) =>
      h.cells.set({
        contacts: { rows: { include: (row: Record<string, unknown>) => !!row['fee'] } },
      } as Record<string, FmcFormCell>),
    );
    await type(field(0, 'fee'), 'abc');
    await submit();
    noRequest();
    expect(invalid()).toEqual([field(0, 'fee')]);
  });

  it('sends the emptied rows of the server also when the rows have no `id`', async () => {
    const { id: _id, email: _email, ...plain } = CONTACT;
    await create((h) => {
      h.metadata.set({
        actions: { POST: { contacts: list('Contacts', plain) } },
      } as unknown as FmcFormMetadata);
      h.cells.set({
        contacts: { rows: { include: (row: Record<string, unknown>) => !!row['name'] } },
      } as Record<string, FmcFormCell>);
      h.record.set({ id: 5, contacts: [{ name: 'Ann' }] });
    });
    await click(addButton());
    await type(field(1, 'name'), 'New');
    await submit();
    request().flush({ id: 5 });
    await settle();
    // Both are on the server now
    await type(field(0, 'name'), '');
    await type(field(1, 'name'), '');
    await submit();
    const sent = request();
    expect(sent.request.body.contacts.map((c: { name: string }) => c.name)).toEqual(['', '']);
    sent.flush({ id: 5 });
  });

  it('never lets a row vanish: an answer with fewer rows leaves them shown, no longer sent', async () => {
    await create();
    const second = await saveTwice({ id: 5, contacts: [ann, bob] });
    expect(second).toBeUndefined();
    expect(rows()).toHaveLength(3);
    expect(field(2, 'email').value).toBe('cleo@x.it');
    expect(field(2, 'email').disabled).toBe(true);
    expect(el.querySelector('.fmc-meta-rows-stale')!.textContent).toContain('Reload');
  });

  it('does the same when the rows missing are those inside a row of a rebuilt list', async () => {
    const jobs = {
      id: { type: 'integer', label: 'ID', read_only: true },
      note: { type: 'string', label: 'Note', max_length: 50 },
    };
    await create((h) => {
      h.cells.set({});
      h.metadata.set({
        actions: { POST: { visits: list('Visits', { jobs: list('Jobs', jobs) }) } },
      } as unknown as FmcFormMetadata);
      h.record.set({
        id: 5,
        visits: [
          {
            id: 1,
            jobs: [
              { id: 2, note: 'a' },
              { id: 4, note: 'b' },
            ],
          },
        ],
      });
    });
    const notes = () =>
      [...el.querySelectorAll<HTMLInputElement>('input[id$="-note"]')].map((i) => i.value);
    // Two empty visits cannot be told apart: the list would be rebuilt from the answer
    const add = () =>
      [...el.querySelectorAll<HTMLButtonElement>('.fmc-meta-row-add')].at(-1) as HTMLElement;
    await click(add());
    await click(add());
    await submit();
    request().flush({
      id: 5,
      visits: [
        { id: 1, jobs: [{ id: 2, note: 'a' }] },
        { id: 7, jobs: [] },
        { id: 8, jobs: [] },
      ],
    });
    await settle();
    expect(notes()).toEqual(['a', 'b']);
    expect(el.querySelector('.fmc-meta-rows-stale')).not.toBeNull();
    await submit();
    const again = request();
    expect(again.request.body).not.toHaveProperty('visits');
    again.flush({ id: 5 });
  });

  it('keeps a saved inner row emptied, whatever `include` of its list says', async () => {
    const jobs = {
      id: { type: 'integer', label: 'ID', read_only: true },
      note: { type: 'string', label: 'Note', max_length: 50 },
    };
    const noted = (row: Readonly<Record<string, unknown>>) => !!row['note'];
    await create((h) => {
      h.cells.set({
        visits: { rows: { cells: { jobs: { rows: { include: noted } } } } },
      } as Record<string, FmcFormCell>);
      h.metadata.set({
        actions: { POST: { visits: list('Visits', { jobs: list('Jobs', jobs) }) } },
      } as unknown as FmcFormMetadata);
      h.record.set({ id: 5, visits: [{ id: 1, jobs: [{ id: 2, note: 'a' }] }] });
    });
    await type(el.querySelector<HTMLInputElement>('input[id$="-note"]')!, '');
    await submit();
    const sent = request();
    expect(sent.request.body.visits[0].jobs).toEqual([{ id: 2, note: '' }]);
    sent.flush({ id: 5 });
  });

  // A save that stops says so, also when there is nothing to show it on

  const general = () => el.querySelector('.fmc-meta-error[role="alert"]')?.textContent?.trim();

  it('says why the save stops when the wrong value is in a field not drawn', async () => {
    await create((h) =>
      h.cells.set({
        contacts: {
          rows: {
            include: filled,
            cells: { email: { hidden: true } },
            create: () => ({ email: 'nope' }),
          },
        },
      } as Record<string, FmcFormCell>),
    );
    await click(addButton());
    await submit();
    noRequest();
    expect(general()).toBe('Check the highlighted fields.');
    await click(removeButton(3));
    await submit();
    request().flush({ id: 5 });
    await settle();
    expect(general()).toBeUndefined();
  });

  it('says it too when the only errors on screen are those of a row that is not sent', async () => {
    await create((h) => {
      h.cells.set({ ...CELLS, title: { hidden: true } });
      h.record.set({ ...RECORD, title: 'x'.repeat(60) });
    });
    await click(addButton());
    // Left empty and touched: it asks its email, and is not sent
    field(3, 'email').dispatchEvent(new Event('blur'));
    await settle();
    await submit();
    noRequest();
    expect(general()).toBe('Check the highlighted fields.');
    expect(document.activeElement).not.toBe(field(3, 'email'));
  });

  // A request that ends with no answer and no error (an interceptor that returns EMPTY)

  it('is usable again after a request that ends with nothing', async () => {
    await create();
    const api = vi.spyOn(TestBed.inject(FmcCrudApi), 'update').mockReturnValue(EMPTY);
    await submit();
    expect(host.form().saving()).toBe(false);
    expect(el.querySelector('[inert]')).toBeNull();
    await submit();
    expect(api).toHaveBeenCalledTimes(2);
    expect(host.saved).toEqual([]);
  });

  it('gives the focus back and closes the confirmation when it ends with nothing', async () => {
    await create();
    const answer = new Subject<never>();
    const api = vi.spyOn(TestBed.inject(FmcCrudApi), 'update').mockReturnValue(answer);
    const email = field(1, 'email');
    email.focus();
    host.form().submit();
    await settle();
    email.blur();
    answer.complete();
    await settle();
    expect(host.form().saving()).toBe(false);
    expect(document.activeElement).toBe(email);
    api.mockRestore();
    await submit();
    request().flush({ detail: 'Sure?' }, { status: 409, statusText: 'Conflict' });
    await settle();
    vi.spyOn(TestBed.inject(FmcCrudApi), 'update').mockReturnValue(EMPTY);
    await click('.fmc-confirm-dialog-confirm');
    expect(host.form().saving()).toBe(false);
    expect(el.querySelector('dialog[open]')).toBeNull();
  });

  // The field that had the focus may be gone or off after the save: never to the body

  const saveFrom = async (held: HTMLElement, answer: object) => {
    held.focus();
    host.form().submit();
    await settle();
    held.blur();
    request().flush(answer);
    await settle();
  };

  it('takes the focus to the message of a list that asks to reload', async () => {
    await create();
    await addContact('new@x.it');
    await saveFrom(field(3, 'email'), { id: 5 });
    expect(document.activeElement).toBe(el.querySelector('.fmc-meta-rows-stale'));
  });

  it('takes the focus to the first field when the one that had it has been rebuilt', async () => {
    await create();
    await addContact('twin@x.it');
    await addContact('twin@x.it');
    await saveFrom(field(3, 'email'), {
      id: 5,
      contacts: [stored(14, 'twin@x.it'), ann, stored(15, 'twin@x.it'), bob, cleo],
    });
    expect(document.activeElement).toBe(el.querySelector('input[id$="-title"]'));
  });

  it('says that it is saving, in a live region outside what is inert', async () => {
    await create();
    const status = () => el.querySelector('.fmc-meta-saving[role="status"]')!;
    expect(status().textContent!.trim()).toBe('');
    await submit();
    expect(status().textContent!.trim()).toBe('Saving…');
    expect(status().closest('[inert]')).toBeNull();
    request().flush({ id: 5 });
    await settle();
    expect(status().textContent!.trim()).toBe('');
  });

  it('counts a default that only the field refuses from the next change of the list', async () => {
    await create((h) =>
      h.cells.set({
        contacts: { rows: { include: filled, create: () => ({ fee: '1.234' }) } },
      } as Record<string, FmcFormCell>),
    );
    await click(addButton());
    expect(rows()[3].hasAttribute('data-fmc-skipped')).toBe(true);
    await type(field(0, 'name'), 'Anna');
    expect(rows()[3].hasAttribute('data-fmc-skipped')).toBe(false);
  });

  // A new row with something written that is not a value is not an empty row

  for (const [what, name, text] of [
    ['an amount', 'fee', 'abc'],
    ['a date', 'since', '31/02/2026'],
  ] as const) {
    it(`checks a new row that holds only ${what} written wrong, and goes there`, async () => {
      await create((h) => h.metadata.set(optionalEmail));
      await click(addButton());
      await type(field(3, name), text);
      expect(rows()[3].hasAttribute('data-fmc-skipped')).toBe(false);
      await submit();
      noRequest();
      expect(invalid()).toEqual([field(3, name)]);
      expect(document.activeElement).toBe(field(3, name));
    });
  }

  it('leaves out again a new row whose wrong text has been emptied', async () => {
    await create();
    await click(addButton());
    await type(field(3, 'fee'), 'abc');
    await type(field(3, 'fee'), '');
    expect(rows()[3].hasAttribute('data-fmc-skipped')).toBe(true);
    await submit();
    const sent = request();
    expect(sent.request.body.contacts).toHaveLength(3);
    sent.flush({ id: 5 });
  });

  it('does not take for empty a new row whose inner row holds a wrong text', async () => {
    const jobs = {
      id: { type: 'integer', label: 'ID', read_only: true },
      day: { type: 'date', label: 'Day', allow_null: true },
    };
    const visits = {
      title: { type: 'string', label: 'Visit', max_length: 50 },
      jobs: list('Jobs', jobs),
    };
    const titled = (row: Readonly<Record<string, unknown>>) => !!row['title'];
    await create((h) => {
      h.cells.set({ visits: { rows: { include: titled } } } as Record<string, FmcFormCell>);
      h.metadata.set({
        actions: { POST: { visits: list('Visits', visits) } },
      } as unknown as FmcFormMetadata);
      h.record.set({ id: 5, visits: [] });
    });
    await click(addButton());
    await click(el.querySelector<HTMLElement>('.fmc-meta-row .fmc-meta-row-add')!);
    const day = el.querySelector<HTMLInputElement>('input[id$="-day"]')!;
    await type(day, '31/02/2026');
    await submit();
    noRequest();
    expect(document.activeElement).toBe(day);
  });

  // What is written while a save is away would be lost: nothing takes it

  const controls = () => [
    ...el.querySelectorAll<HTMLElement>('.fmc-meta-form :is(input, textarea, [role="combobox"])'),
  ];
  const inert = () => controls().every((control) => !!control.closest('[inert]'));

  it('takes no change while a save is away, and takes them again after it', async () => {
    await create();
    expect(el.querySelector('[inert]')).toBeNull();
    await submit();
    expect(controls().length).toBeGreaterThan(10);
    expect(inert()).toBe(true);
    await refuse({ contacts: [{ email: ['Taken.'] }] });
    expect(el.querySelector('[inert]')).toBeNull();
    await submit();
    request().flush({ detail: 'Sure?' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(el.querySelector('[inert]')).toBeNull();
    await click('.fmc-confirm-dialog-confirm');
    expect(inert()).toBe(true);
    request().flush({ id: 5 });
    await settle();
    expect(el.querySelector('[inert]')).toBeNull();
  });

  for (const [what, answer] of [
    ['a save', async () => request().flush({ id: 5 })],
    ['a failure', async () => request().flush('', { status: 500, statusText: 'Error' })],
    [
      'a conflict left there',
      async () => {
        request().flush({ detail: 'Sure?' }, { status: 409, statusText: 'Conflict' });
        await settle();
        await click('.fmc-confirm-dialog-cancel');
      },
    ],
  ] as const) {
    it(`gives the focus back to the field it was sent from, after ${what}`, async () => {
      await create();
      const email = field(1, 'email');
      email.focus();
      host.form().submit();
      await settle();
      // What a browser does with the focus inside an inert part, and jsdom does not
      email.blur();
      await answer();
      await settle();
      expect(document.activeElement).toBe(email);
    });
  }

  it('sends the same rows again when a 409 is confirmed', async () => {
    await create();
    await submit();
    const first = request();
    const body = first.request.body;
    first.flush({ detail: 'Sure?' }, { status: 409, statusText: 'Conflict' });
    await settle();
    await click('.fmc-confirm-dialog-confirm');
    const again = request();
    expect(again.request.body).toEqual({ ...body, confirm: true });
    again.flush({ id: 5 });
  });

  it('hides the title of a list from the eye only, with no help, when the page asks it', async () => {
    await create((h) => {
      h.metadata.set({
        actions: { POST: { contacts: list('Contacts', CONTACT, { help_text: 'Who to call' }) } },
      } as unknown as FmcFormMetadata);
      h.cells.set({ contacts: { rows: { labelHidden: true } } } as Record<string, FmcFormCell>);
    });
    const fieldset = el.querySelector('.fmc-meta-rows')!;
    expect(fieldset.querySelector('legend')!.classList).toContain('fmc-field-label-hidden');
    expect(el.textContent).not.toContain('Who to call');
    expect(fieldset.getAttribute('aria-describedby')).toBeNull();
    const name = el.querySelector(`#${fieldset.getAttribute('aria-labelledby')}`)!;
    expect(name.textContent!.trim()).toContain('Contacts');
  });
});

const JOB = {
  note: { type: 'string', label: 'Note', max_length: 20 },
};
const VISIT = {
  title: { type: 'string', label: 'Visit', max_length: 20 },
  jobs: list('Jobs', JOB),
};

// A sheet drawn by the page: rows that move, rows added with values, lists inside them
@Component({
  imports: [FmcMetaForm, FmcFormRows, ReactiveFormsModule, NgTemplateOutlet],
  template: `
    <fmc-meta-form
      path="clients/"
      [metadata]="metadata"
      [record]="record"
      [cells]="cells"
      (dirtyChange)="dirty.push($event)"
    >
      <ng-template
        fmcFormRows="visits"
        let-visits
        let-error="error"
        let-add="add"
        let-move="move"
        let-nested="nested"
      >
        @for (row of visits.controls; track row; let i = $index) {
          <div class="visit" data-fmc-row [formGroup]="row">
            <input class="title" formControlName="title" />
            <span class="title-error">{{ error('[' + i + '].title') }}</span>
            <button type="button" class="up" [disabled]="i === 0" (click)="move(i, i - 1)">
              u
            </button>
            <button type="button" class="down" (click)="move(i, i + 1)">d</button>
            @if (nested(i, 'jobs'); as jobs) {
              <ng-container
                [ngTemplateOutlet]="jobs.template"
                [ngTemplateOutletContext]="jobs.context"
              />
            }
          </div>
        }
        <button
          type="button"
          class="add-visit"
          (click)="add({ title: 'Copy', jobs: [{ note: 'from add' }] })"
        >
          +
        </button>
      </ng-template>
      <ng-template fmcFormRows="visits.jobs" let-jobs let-error="error" let-add="add">
        @for (row of jobs.controls; track row; let j = $index) {
          <div class="job" data-fmc-row [formGroup]="row">
            <input class="note" formControlName="note" />
            <span class="note-error">{{ error('[' + j + '].note') }}</span>
          </div>
        }
        <button type="button" class="add-job" (click)="add()">+</button>
      </ng-template>
    </fmc-meta-form>
  `,
})
class Sheet {
  readonly metadata = {
    actions: { POST: { visits: list('Visits', VISIT) } },
  } as unknown as FmcFormMetadata;
  readonly record = {
    id: 5,
    visits: [
      { title: 'One', jobs: [{ note: 'a' }] },
      { title: 'Two', jobs: [] },
      { title: 'Three', jobs: [{ note: 'c' }] },
    ],
  };
  readonly cells = {
    visits: {
      rows: {
        cells: {
          title: { check: (value: unknown) => (value === 'bad' ? 'Not this.' : null) },
        },
      },
    },
  } as unknown as Record<string, FmcFormCell>;
  readonly dirty: boolean[] = [];
  readonly form = viewChild.required(FmcMetaForm);
}

describe('FmcMetaForm, rows drawn by the page (U33)', () => {
  let fixture: ComponentFixture<Sheet>;
  let el: HTMLElement;
  let http: HttpTestingController;

  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  };
  const all = <E extends HTMLElement = HTMLElement>(selector: string) =>
    [...el.querySelectorAll<HTMLElement>(selector)] as E[];
  const titles = () => all<HTMLInputElement>('.title').map((i) => i.value);
  const notes = () =>
    all('.visit').map((v) =>
      [...v.querySelectorAll<HTMLInputElement>('.note')].map((i) => i.value),
    );
  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };
  const type = async (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  const submit = () => click(el.querySelector<HTMLElement>('.fmc-meta-submit')!);
  const request = () => http.expectOne({ method: 'PATCH', url: 'api/clients/5/' });
  // Of the outer list: those of the lists inside the rows come before it in the page
  const status = () =>
    el.querySelector('.fmc-meta-rows')!.querySelector(':scope > [role="status"]')!.textContent!;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Sheet);
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await settle();
  });

  afterEach(() => {
    http.verify();
    el.remove();
  });

  it('moves a row with what is inside it, sends the new order and is then modified', async () => {
    expect(fixture.componentInstance.form().dirty()).toBe(false);
    await click(all('.down')[0]);
    expect(titles()).toEqual(['Two', 'One', 'Three']);
    expect(notes()).toEqual([[], ['a'], ['c']]);
    expect(fixture.componentInstance.dirty).toEqual([true]);
    await submit();
    const sent = request();
    expect(sent.request.body.visits.map((v: { title: string }) => v.title)).toEqual([
      'Two',
      'One',
      'Three',
    ]);
    sent.flush({ id: 5 });
  });

  it('makes the messages of the server follow the rows that move', async () => {
    await submit();
    request().flush(
      {
        visits: [{ title: ['First.'] }, {}, { title: ['Third.'], jobs: [{ note: ['Deep.'] }] }],
      },
      { status: 400, statusText: 'x' },
    );
    await settle();
    const errors = () => all('.title-error').map((e) => e.textContent);
    expect(errors()).toEqual(['First.', '', 'Third.']);
    await click(all('.up')[2]);
    expect(errors()).toEqual(['First.', 'Third.', '']);
    expect(all('.visit')[1].querySelector('.note-error')!.textContent).toBe('Deep.');
    await click(all('.down')[0]);
    expect(errors()).toEqual(['Third.', 'First.', '']);
  });

  it('says the move, and keeps the focus on the button or gives it to the row', async () => {
    const down = all<HTMLButtonElement>('.down')[0];
    down.focus();
    await click(down);
    expect(status()).toBe('Visits, row 1 moved to position 2.');
    expect(document.activeElement).toBe(down);
    // At the top the button that moved the row is off: to the first field of the row
    const up = all<HTMLButtonElement>('.up')[1];
    up.focus();
    await click(up);
    expect(document.activeElement).toBe(all('.title')[0]);
  });

  it('does nothing for a move out of the list', async () => {
    await click(all('.down')[2]);
    expect(titles()).toEqual(['One', 'Two', 'Three']);
    expect(fixture.componentInstance.form().dirty()).toBe(false);
  });

  it('adds a row with the values given, its inner rows included', async () => {
    await click(el.querySelector<HTMLElement>('.add-visit')!);
    expect(titles()).toEqual(['One', 'Two', 'Three', 'Copy']);
    expect(notes()[3]).toEqual(['from add']);
    await submit();
    const sent = request();
    expect(sent.request.body.visits[3]).toEqual({ title: 'Copy', jobs: [{ note: 'from add' }] });
    sent.flush({ id: 5 });
  });

  it('lets the page place the list inside a row: it adds, announces and focuses', async () => {
    const second = all('.visit')[1];
    await click(second.querySelector<HTMLElement>('.add-job')!);
    expect(notes()).toEqual([['a'], [''], ['c']]);
    expect(document.activeElement).toBe(second.querySelector('.note'));
    expect(second.querySelector('.fmc-meta-rows [role="status"]')!.textContent).toContain(
      'Jobs, row 1 added.',
    );
  });

  it('shows on a row of the page the message of the `check` of its field', async () => {
    await type(all<HTMLInputElement>('.title')[1], 'bad');
    await submit();
    expect(all('.title-error').map((e) => e.textContent)).toEqual(['', 'Not this.', '']);
  });
});
