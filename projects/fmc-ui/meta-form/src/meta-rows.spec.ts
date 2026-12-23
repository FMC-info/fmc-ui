// Nested rows of the metadata form (U33): a sheet with its rows, saved with one request.
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal, viewChild } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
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

  it('empties and switches off a list whose `enableWhen` goes off', async () => {
    await create((h) =>
      h.cells.set({ contacts: { enableWhen: 'title' } } as Record<string, FmcFormCell>),
    );
    await type(el.querySelector<HTMLInputElement>('input[id$="-title"]')!, '');
    expect(rows()).toHaveLength(0);
    expect(el.querySelector('.fmc-meta-row-add')).toBeNull();
    await submit();
    const sent = request();
    expect(sent.request.body).toEqual({ title: '', contacts: [] });
    sent.flush({ id: 5 });
    await settle();
    await type(el.querySelector<HTMLInputElement>('input[id$="-title"]')!, 'Beta');
    expect(addButton()).not.toBeNull();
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
});
