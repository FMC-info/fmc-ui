import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FmcToastService } from '@fmc/ui/feedback';
import { FmcAddressField, FmcFileField, type FmcAddressSuggestion } from '@fmc/ui/form';
import { chooseOption, optionLabels, setDateField } from '@fmc/ui/testing';
import { FmcUnsavedChanges } from '@fmc/ui/unsaved-changes';
import { of } from 'rxjs';
import { FmcMetaForm } from './meta-form';
import { FmcConflicts, FmcFormSection } from './meta-templates';
import type {
  FmcFieldDependency,
  FmcFormCell,
  FmcFormMetadata,
  FmcFormGroupMeta,
  FmcFormOwnPassword,
  FmcRecordNameOf,
  FmcSavedAway,
} from './meta-types';

@Component({
  imports: [FmcMetaForm, FmcFormSection, FmcConflicts],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-meta-form
      [path]="path()"
      [recordId]="recordId()"
      [metadata]="metadata()"
      [record]="record()"
      [prefill]="prefill()"
      [cells]="cells()"
      [dependencies]="dependencies()"
      [groupNotes]="notes()"
      [lockedFields]="locked()"
      [focusFirst]="focusFirst()"
      [hideActions]="hideActions()"
      [submitLabel]="submitLabel()"
      [ownPassword]="ownPassword()"
      [toast]="toast()"
      [savedAway]="savedAway()"
      [recordName]="recordName()"
      (saved)="saved.push($event)"
      (cancelled)="cancelledCount = cancelledCount + 1"
      (dirtyChange)="dirty.push($event)"
    >
      @if (after()) {
        <div fmcAfterFields id="after-rows">
          <input id="after-input" type="text" />
        </div>
      }
      <ng-template fmcFormSection="place" let-form>
        <p id="place-extra">Own content, name: {{ form.get('name')?.value }}</p>
      </ng-template>
      <ng-template fmcConflicts let-conflicts="conflicts" let-detail="detail">
        <ul id="conflicts">
          @for (c of conflicts; track $index) {
            <li>{{ c.client }}</li>
          }
        </ul>
      </ng-template>
    </fmc-meta-form>
  `,
})
class Host {
  readonly path = signal<string | null>('clients/');
  readonly recordId = signal<number | null>(null);
  readonly metadata = signal<FmcFormMetadata | null>(null);
  readonly record = signal<Record<string, unknown> | null>(null);
  readonly prefill = signal<Record<string, unknown> | null>(null);
  readonly cells = signal<Record<string, FmcFormCell>>({});
  readonly dependencies = signal<readonly FmcFieldDependency[]>([]);
  readonly notes = signal<Record<string, string>>({});
  readonly locked = signal<readonly string[]>([]);
  readonly focusFirst = signal(false);
  readonly hideActions = signal(false);
  readonly submitLabel = signal<string | null>(null);
  readonly ownPassword = signal<FmcFormOwnPassword | null>(null);
  readonly toast = signal(true);
  readonly after = signal(false);
  readonly savedAway = signal<FmcSavedAway | null>(null);
  readonly recordName = signal<string | FmcRecordNameOf | null>(null);
  readonly form = viewChild.required(FmcMetaForm);
  readonly saved: unknown[] = [];
  readonly dirty: boolean[] = [];
  cancelledCount = 0;
}

const META: FmcFormMetadata = {
  actions: {
    POST: {
      name: {
        type: 'string',
        required: true,
        label: 'Name',
        max_length: 50,
        help_text: 'Legal name',
      },
      email: { type: 'email', label: 'Email', max_length: 100 },
      active: { type: 'boolean', label: 'Active' },
      street: { type: 'string', label: 'Street', max_length: 100 },
      street_number: { type: 'string', label: 'Number', max_length: 10 },
      city: { type: 'string', label: 'City', max_length: 60 },
    },
  },
};

const GROUPS: FmcFormGroupMeta[] = [
  { key: 'main', label: 'General', fields: ['name', 'email', 'active'] },
  { key: 'place', label: 'Address', fields: ['street', 'street_number', 'city'] },
];

const actions = (
  fields: NonNullable<FmcFormMetadata['actions']>['POST'],
  groups?: FmcFormGroupMeta[],
): FmcFormMetadata => ({ actions: { POST: fields }, ...(groups ? { form_groups: groups } : {}) });

describe('FmcMetaForm', () => {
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
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  /** Crea la pagina; `init` imposta gli input prima del primo disegno. */
  const create = async (init: (h: Host) => void = () => undefined) => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    init(host);
    await settle();
  };

  /** Rispondere a OPTIONS fa comparire il form. */
  const answerOptions = async (meta: FmcFormMetadata, url = 'api/clients/') => {
    http.expectOne({ method: 'OPTIONS', url }).flush(meta);
    await settle();
  };

  const control = (name: string) => el.querySelector<HTMLInputElement>(`[id$="-${name}"]`)!;
  const type = async (name: string, value: string) => {
    const input = control(name);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  const submit = async () => {
    el.querySelector<HTMLButtonElement>('.fmc-meta-submit')!.click();
    await settle();
  };
  const alertText = () => el.querySelector('.fmc-meta-error[role="alert"]')?.textContent?.trim();
  const described = (name: string) => {
    const ids = (control(name).getAttribute('aria-describedby') ?? '').split(' ');
    return ids.map((id) => el.querySelector(`#${id}`)?.textContent?.trim()).filter(Boolean);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('metadata', () => {
    it('asks OPTIONS for the creation and draws a field for each writable one', async () => {
      await create();
      expect(el.querySelector('.fmc-meta-loading')).not.toBeNull();
      await answerOptions({
        actions: {
          POST: { ...META.actions!.POST!, id: { type: 'integer', label: 'Id', read_only: true } },
        },
      });
      expect(el.querySelector('.fmc-meta-loading')).toBeNull();
      const labels = [...el.querySelectorAll('.fmc-field-label')].map((l) =>
        l.textContent!.replace('*', '').trim(),
      );
      expect(labels).toEqual(['Name', 'Email', 'Active', 'Street', 'Number', 'City']);
      // obbligatorio: asterisco visibile e aria-required sul controllo
      expect(el.querySelector('.fmc-field-required')).not.toBeNull();
      expect(control('name').getAttribute('aria-required')).toBe('true');
      expect(control('email').getAttribute('aria-required')).toBeNull();
      // uno stesso set di sezioni: senza form_groups nessun gruppo
      expect(el.querySelector('fieldset.fmc-field-group')).toBeNull();
    });

    it('asks the detail OPTIONS when editing, and uses the PUT fields', async () => {
      await create((h) => {
        h.recordId.set(5);
        h.record.set({ id: 5, name: 'Rossi', only_on_edit: 'x' });
      });
      await answerOptions(
        {
          actions: {
            POST: { name: { type: 'string', label: 'Name', max_length: 50 } },
            PUT: {
              name: { type: 'string', label: 'Name', max_length: 50 },
              only_on_edit: { type: 'string', label: 'Only on edit', max_length: 50 },
            },
          },
        },
        'api/clients/5/',
      );
      expect(control('name').value).toBe('Rossi');
      expect(control('only_on_edit').value).toBe('x');
    });

    it('uses ready metadata without a request, and draws nothing from a path-less empty form', async () => {
      await create((h) => {
        h.path.set(null);
        h.metadata.set(META);
      });
      expect(control('name')).not.toBeNull();
    });

    it('says so when the metadata cannot be loaded', async () => {
      await create();
      http
        .expectOne({ method: 'OPTIONS', url: 'api/clients/' })
        .flush('boom', { status: 500, statusText: 'x' });
      await settle();
      expect(el.querySelector('.fmc-meta-error[role="alert"]')!.textContent).toContain(
        'could not be loaded',
      );
      expect(el.querySelector('form')).toBeNull();
    });

    it('drops the answer of a request that is no longer the current one (A18)', async () => {
      await create();
      const first = http.expectOne({ method: 'OPTIONS', url: 'api/clients/' });
      host.recordId.set(7);
      host.record.set({ id: 7, name: 'Bianchi' });
      await settle();
      expect(first.cancelled).toBe(true);
      await answerOptions(META, 'api/clients/7/');
      expect(control('name').value).toBe('Bianchi');
    });
  });

  describe('types of field', () => {
    const everything = actions({
      name: {
        type: 'string',
        label: 'Name',
        max_length: 50,
        required: true,
        tooltip: 'Shown on invoices',
      },
      notes: { type: 'string', label: 'Notes' },
      email: { type: 'email', label: 'Email', max_length: 100 },
      phone: {
        type: 'string',
        label: 'Phone',
        max_length: 20,
        input_type: 'tel',
        autocomplete: 'tel',
      },
      site: { type: 'url', label: 'Site', max_length: 100 },
      qty: { type: 'integer', label: 'Quantity', min_value: 1, max_value: 9 },
      price: { type: 'decimal', label: 'Price', allow_null: true },
      day: { type: 'date', label: 'Day' },
      at: { type: 'datetime', label: 'At' },
      opens: { type: 'string', label: 'Opens', input_type: 'time', max_length: 5 },
      year: {
        type: 'integer',
        label: 'Year',
        input_type: 'year',
        min_value: 2020,
        max_value: 2030,
      },
      active: { type: 'boolean', label: 'Active', initial: true },
      tags: {
        type: 'field',
        label: 'Tags',
        multiple: true,
        choices: [
          { value: 1, display_name: 'Alfa' },
          { value: 2, display_name: 'Beta' },
        ],
      },
      secret: { type: 'string', label: 'Secret', input_type: 'password', max_length: 40 },
    });

    it('draws the component of each type with its limits, and tooltip and help linked', async () => {
      await create();
      await answerOptions(everything);
      expect(control('name').tagName).toBe('INPUT');
      expect(control('notes').tagName).toBe('TEXTAREA');
      expect(control('email').type).toBe('email');
      expect(control('phone').type).toBe('tel');
      expect(control('phone').getAttribute('autocomplete')).toBe('tel');
      // un indirizzo web resta testo: con type=url il browser rifiuterebbe «www.sito.it»
      expect(control('site').type).toBe('text');
      expect(control('site').getAttribute('inputmode')).toBe('url');
      expect(control('qty').type).toBe('number');
      expect(control('qty').min).toBe('1');
      expect(control('qty').max).toBe('9');
      expect(control('qty').step).toBe('1');
      expect(control('price').step).toBe('any');
      // A date, with or without the time, is the text field of the package
      expect(control('day').classList).toContain('fmc-date-input');
      expect(control('at').classList).toContain('fmc-date-input');
      expect(control('at').type).toBe('text');
      expect(control('opens').type).toBe('time');
      // The year mode of the date field is the select of the package
      expect(control('year').getAttribute('role')).toBe('combobox');
      expect(control('active').type).toBe('checkbox');
      expect(control('active').checked).toBe(true);
      expect(el.querySelectorAll('.fmc-check-item input[type="checkbox"]')).toHaveLength(2);
      expect(control('secret').type).toBe('password');
      expect(control('name').getAttribute('maxlength')).toBe('50');
      // il tooltip ha il suo pallino collegato al campo
      expect(control('name').getAttribute('aria-describedby')).toContain('-tip');
    });

    it('sends each value in the shape the backend wants', async () => {
      await create();
      await answerOptions(everything);
      await type('name', 'Rossi');
      await type('notes', 'Line 1\nLine 2');
      await type('qty', '3');
      await type('price', '12.5');
      setDateField('[id$="-day"]', '2026-03-05');
      await settle();
      await type('at', '2026-03-05T09:30');
      await type('opens', '08:15');
      const box = el.querySelectorAll<HTMLInputElement>(
        '.fmc-check-item input[type="checkbox"]',
      )[1];
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await settle();
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body).toEqual({
        name: 'Rossi',
        notes: 'Line 1\nLine 2',
        email: '',
        phone: '',
        site: '',
        qty: 3,
        price: 12.5,
        day: '2026-03-05',
        at: '2026-03-05T09:30',
        opens: '08:15',
        active: true,
        tags: [2],
        // una password lasciata vuota non parte mai (D38): niente `secret`
      });
      req.flush({});
    });

    it('leaves out a number that is empty, and sends null where the backend takes null', async () => {
      await create();
      await answerOptions(everything);
      await type('name', 'Rossi');
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body).not.toHaveProperty('qty');
      expect(req.request.body.price).toBeNull();
      expect(req.request.body).not.toHaveProperty('day');
      req.flush({});
    });

    it('takes a month in one field, with the years of the cell, saved as its first day', async () => {
      await create((h) => h.cells.set({ since: { years: { before: 0, after: 1 } } }));
      await answerOptions(
        actions({ since: { type: 'date', label: 'Since', input_type: 'year-month' } }),
      );
      const now = new Date().getFullYear();
      expect(control('since').classList).toContain('fmc-date-input');
      await type('since', `${now - 1}-03`);
      control('since').dispatchEvent(new Event('blur'));
      await settle();
      expect(control('since').getAttribute('aria-invalid')).toBe('true');
      await type('since', `${now}-03`);
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body).toEqual({ since: `${now}-03-01` });
      req.flush({});
    });
  });

  describe('suggestions of the buttons (U41)', () => {
    const submitTip = () => el.querySelector('.fmc-meta-submit')!.getAttribute('aria-description');

    it('says what sending does, also with a label of the host', async () => {
      await create();
      await answerOptions(META);
      expect(submitTip()).toBe('Stores what you have written in the form.');
      // A label of the host may not be a save: the sentence promises only the sending
      host.submitLabel.set('Send');
      await settle();
      expect(submitTip()).toBe('Sends what you have written in the form.');
    });
  });

  describe('focus', () => {
    it('puts the focus on the first field when asked (inside a dialog)', async () => {
      await create((h) => h.focusFirst.set(true));
      await answerOptions(META);
      expect(document.activeElement).toBe(control('name'));
    });

    it('puts the focus on a first field that is a select, not on the next input', async () => {
      await create((h) => h.focusFirst.set(true));
      await answerOptions(
        actions({
          kind: { type: 'choice', label: 'Kind', choices: [{ value: 1, display_name: 'One' }] },
          name: { type: 'string', label: 'Name', max_length: 50 },
        }),
      );
      expect(document.activeElement).toBe(control('kind'));
    });
  });

  describe('sections', () => {
    it('draws one fieldset per form group, in order, with a note and the own content of the page', async () => {
      await create((h) => {
        h.notes.set({ place: 'Used on invoices.' });
      });
      await answerOptions({ ...META, form_groups: GROUPS });
      const groups = [...el.querySelectorAll('fieldset.fmc-field-group')];
      expect(groups.map((g) => g.querySelector('legend')!.textContent!.trim())).toEqual([
        'General',
        'Address',
      ]);
      expect(groups[0].querySelectorAll('.fmc-meta-cell')).toHaveLength(3);
      expect(groups[1].querySelector('.fmc-meta-note')!.textContent).toBe('Used on invoices.');
      expect(groups[0].querySelector('.fmc-meta-note')).toBeNull();
      // il contenuto proprio sta nella sezione `place`, con il form dentro
      expect(groups[1].querySelector('#place-extra')).not.toBeNull();
      expect(groups[0].querySelector('#place-extra')).toBeNull();
      await type('name', 'Rossi');
      expect(el.querySelector('#place-extra')!.textContent).toContain('name: Rossi');
    });

    it('puts the fields that no group names in a last section with no title', async () => {
      await create();
      await answerOptions({ ...META, form_groups: [GROUPS[0]] });
      const groups = [...el.querySelectorAll('fieldset.fmc-field-group')];
      expect(groups).toHaveLength(1);
      expect(el.querySelectorAll('.fmc-meta-cell')).toHaveLength(6);
      expect(control('city').closest('fieldset')).toBeNull();
    });

    it('sets the width of a cell and leaves a hidden field out of the page but in the body', async () => {
      await create((h) => {
        h.cells.set({ name: { span: 4 }, email: { hidden: true } });
        h.prefill.set({ email: 'fixed@example.com', name: 'A' });
      });
      await answerOptions(META);
      const cell = (name: string) => control(name).closest<HTMLElement>('.fmc-meta-cell')!;
      expect(cell('name').style.getPropertyValue('--fmc-span')).toBe('4');
      expect(cell('street').style.getPropertyValue('--fmc-span')).toBe('6');
      // `active` è una casella: tutta la riga
      expect(cell('active').style.getPropertyValue('--fmc-span')).toBe('12');
      expect(el.querySelector('[id$="-email"]')).toBeNull();
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body).toMatchObject({ email: 'fixed@example.com', name: 'A' });
      req.flush({});
    });
  });

  describe('grid (U37, U38)', () => {
    const fields = actions({
      active: { type: 'boolean', label: 'Active' },
      urgent: { type: 'boolean', label: 'Urgent' },
      price: { type: 'decimal', label: 'Price' },
      quantity: { type: 'integer', label: 'Quantity' },
    });
    const cell = (name: string) => control(name).closest<HTMLElement>('.fmc-meta-cell')!;

    it('marks the cell of a checkbox that is narrower than the row, not of a full one', async () => {
      await create((h) => h.cells.set({ active: { span: 4 } }));
      await answerOptions(fields);
      expect(cell('active').classList).toContain('fmc-col-check');
      expect(cell('urgent').style.getPropertyValue('--fmc-span')).toBe('12');
      expect(cell('urgent').classList).not.toContain('fmc-col-check');
      // Only checkboxes: a narrow number field is not one
      expect(cell('price').classList).not.toContain('fmc-col-check');
    });

    it('gives a decimal the cell of an amount, whatever its span, and not an integer', async () => {
      await create((h) => h.cells.set({ price: { span: 2 } }));
      await answerOptions(fields);
      expect(cell('price').classList).toContain('fmc-col-amount');
      expect(cell('price').style.getPropertyValue('--fmc-span')).toBe('2');
      expect(cell('quantity').classList).not.toContain('fmc-col-amount');
      expect(cell('active').classList).not.toContain('fmc-col-amount');
    });
  });

  describe('amounts (U36)', () => {
    const decimal = (label: string, extra: Record<string, unknown> = {}) => ({
      type: 'decimal',
      label,
      decimal_places: 2,
      max_digits: 6,
      ...extra,
    });

    const leave = async (name: string) => {
      control(name).dispatchEvent(new Event('change'));
      control(name).dispatchEvent(new Event('blur'));
      await settle();
    };

    it('draws a decimal with decimal_places as an amount field, the other numbers as before', async () => {
      await create((h) => h.cells.set({ price: { suffix: '€' } }));
      await answerOptions(
        actions({
          price: decimal('Price'),
          weight: decimal('Weight', { decimal_places: 3 }),
          ratio: { type: 'decimal', label: 'Ratio' },
          rate: { type: 'float', label: 'Rate' },
          quantity: { type: 'integer', label: 'Quantity' },
        }),
      );
      expect(control('price').classList).toContain('fmc-amount-input');
      expect(control('price').closest('.fmc-amount')!.textContent!.trim()).toBe('€');
      expect(control('weight').classList).toContain('fmc-amount-input');
      // Without decimal_places a decimal keeps every digit, as before
      for (const name of ['ratio', 'rate', 'quantity']) {
        expect(control(name).type, name).toBe('number');
      }
      await type('weight', '1.2345');
      await leave('weight');
      expect(described('weight')).toContain('Use at most 3 decimal places.');
    });

    it('shows the string of DRF as an amount and sends back a number', async () => {
      await create((h) => {
        h.recordId.set(5);
        h.record.set({ id: 5, price: '1234.50', total: '0.00' });
      });
      await answerOptions(
        actions({ price: decimal('Price'), total: decimal('Total') }),
        'api/clients/5/',
      );
      expect(control('price').value).toBe('1,234.50');
      expect(control('total').value).toBe('0.00');
      await leave('price');
      expect(host.dirty.at(-1) ?? false).toBe(false);
      await type('price', '1,300.5');
      await leave('price');
      expect(control('price').value).toBe('1,300.50');
      expect(host.dirty.at(-1)).toBe(true);
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/5/' });
      expect(req.request.body).toEqual({ price: 1300.5, total: 0 });
      req.flush({});
    });

    it('limits an amount to the digits of max_digits, and to min_value', async () => {
      await create();
      await answerOptions(actions({ price: decimal('Price', { min_value: 0 }) }));
      await type('price', '10000');
      await leave('price');
      expect(described('price')).toContain('Enter a value of at most 9,999.99.');
      await type('price', '-1');
      expect(described('price')).toContain('Enter a value of at least 0.00.');
      await type('price', '9999.99');
      expect(control('price').getAttribute('aria-invalid')).toBeNull();
    });
  });

  describe('saving', () => {
    it('creates with POST, sends JSON and emits saved with the answer', async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      await type('email', 'rossi@example.com');
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body).toEqual({
        name: 'Rossi',
        email: 'rossi@example.com',
        active: false,
        street: '',
        street_number: '',
        city: '',
      });
      expect(req.request.withCredentials).toBe(false);
      req.flush({ id: 9, name: 'Rossi' });
      await settle();
      expect(host.saved).toEqual([{ id: 9, name: 'Rossi' }]);
    });

    it('edits with PATCH on the record', async () => {
      await create((h) => {
        h.recordId.set(5);
        h.record.set({ id: 5, name: 'Rossi', email: '' });
      });
      await answerOptions(META, 'api/clients/5/');
      await type('name', 'Rossi SRL');
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/5/' });
      expect(req.request.body.name).toBe('Rossi SRL');
      req.flush({ id: 5 });
      await settle();
      expect(host.saved).toEqual([{ id: 5 }]);
    });

    it('does not send an invalid form, marks the field and moves the focus to it', async () => {
      await create((h) => h.focusFirst.set(false));
      await answerOptions(META);
      await submit();
      http.expectNone({ method: 'POST', url: 'api/clients/' });
      expect(control('name').getAttribute('aria-invalid')).toBe('true');
      expect(described('name').join(' ')).toContain('This field is required.');
      expect(document.activeElement).toBe(control('name'));
      expect(host.saved).toEqual([]);
    });

    it('sends only once while a request is in flight, with the buttons off (double click)', async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      const button = el.querySelector<HTMLButtonElement>('.fmc-meta-submit')!;
      button.click();
      host.form().submit();
      host.form().submit();
      await settle();
      expect(button.disabled).toBe(true);
      expect(host.form().saving()).toBe(true);
      const requests = http.match({ method: 'POST', url: 'api/clients/' });
      expect(requests).toHaveLength(1);
      requests[0].flush({});
      await settle();
      expect(button.disabled).toBe(false);
    });

    it('can be sent from outside when the actions are hidden', async () => {
      await create((h) => {
        h.hideActions.set(true);
        h.submitLabel.set('Send');
      });
      await answerOptions(META);
      expect(el.querySelector('.fmc-meta-actions')).toBeNull();
      await type('name', 'Rossi');
      host.form().submit();
      http.expectOne({ method: 'POST', url: 'api/clients/' }).flush({});
      await settle();
      expect(host.saved).toHaveLength(1);
    });

    it('uses the text of the submit button and emits cancelled', async () => {
      await create((h) => h.submitLabel.set('Create client'));
      await answerOptions(META);
      expect(el.querySelector('.fmc-meta-submit')!.textContent).toContain('Create client');
      el.querySelector<HTMLButtonElement>('.fmc-meta-cancel')!.click();
      expect(host.cancelledCount).toBe(1);
    });

    it('does not send the locked fields, and shows them disabled', async () => {
      await create((h) => {
        h.locked.set(['email']);
        h.record.set({ id: 3, name: 'A', email: 'keep@example.com' });
        h.recordId.set(3);
      });
      await answerOptions(META, 'api/clients/3/');
      expect(control('email').disabled).toBe(true);
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/3/' });
      expect(req.request.body).not.toHaveProperty('email');
      req.flush({});
    });

    it('without a path it does not send: saved carries the body', async () => {
      await create((h) => {
        h.path.set(null);
        h.metadata.set(META);
      });
      await type('name', 'Rossi');
      await submit();
      expect(host.saved).toEqual([expect.objectContaining({ name: 'Rossi' })]);
    });
  });

  describe('errors of the server', () => {
    it('shows the error on the field that caused it, linked to it, and clears it when the field changes', async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      await submit();
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush(
          { name: ['A client with this name already exists.'] },
          { status: 400, statusText: 'Bad Request' },
        );
      await settle();
      expect(control('name').getAttribute('aria-invalid')).toBe('true');
      expect(described('name')).toContain('A client with this name already exists.');
      expect(alertText()).toBe('Check the highlighted fields.');
      expect(document.activeElement).toBe(control('name'));
      expect(host.form().saving()).toBe(false);
      await type('name', 'Rossi 2');
      expect(control('name').getAttribute('aria-invalid')).toBeNull();
    });

    it('puts non_field_errors, detail and the fields it does not draw in the general message', async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      await submit();
      http.expectOne({ method: 'POST', url: 'api/clients/' }).flush(
        {
          non_field_errors: ['The dates overlap.'],
          vat: ['Invalid VAT number.'],
          detail: 'Not allowed.',
        },
        { status: 400, statusText: 'Bad Request' },
      );
      await settle();
      expect(alertText()).toContain('The dates overlap.');
      expect(alertText()).toContain('vat: Invalid VAT number.');
      expect(alertText()).toContain('Not allowed.');
      expect(el.querySelector('[aria-invalid="true"]')).toBeNull();
    });

    it('says that it could not save when the answer says nothing', async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      await submit();
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush(null, { status: 500, statusText: 'x' });
      await settle();
      expect(alertText()).toBe('The form could not be saved.');
    });

    /** Invia il form e fa fallire la richiesta: `answer` riceve la richiesta del test. */
    const failWith = async (answer: (req: TestRequest) => void) => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      await submit();
      answer(http.expectOne({ method: 'POST', url: 'api/clients/' }));
      await settle();
    };

    it('never shows the body of a network failure (status 0, a ProgressEvent)', async () => {
      await failWith((req) => req.error(new ProgressEvent('error')));
      expect(alertText()).toBe('The form could not be saved.');
      expect(el.textContent).not.toContain('isTrusted');
      expect(host.form().saving()).toBe(false);
    });

    it('never shows an HTML page of the proxy (502) or a text (500)', async () => {
      await failWith((req) =>
        req.flush('<html><body>Bad gateway</body></html>', { status: 502, statusText: 'x' }),
      );
      expect(alertText()).toBe('The form could not be saved.');
      expect(el.textContent).not.toContain('Bad gateway');
      el.querySelector<HTMLButtonElement>('.fmc-meta-submit')!.click();
      await settle();
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush('Internal Server Error', { status: 500, statusText: 'x' });
      await settle();
      expect(alertText()).toBe('The form could not be saved.');
    });

    it('shows a 5xx object as the generic text too, even with a detail or field errors', async () => {
      await failWith((req) =>
        req.flush({ detail: 'Traceback…', name: ['x'] }, { status: 500, statusText: 'x' }),
      );
      expect(alertText()).toBe('The form could not be saved.');
      expect(control('name').getAttribute('aria-invalid')).toBeNull();
    });

    it('shows the detail of a 403 or 404, but not its other keys', async () => {
      await failWith((req) =>
        req.flush({ detail: 'Not allowed.', name: ['x'] }, { status: 403, statusText: 'x' }),
      );
      expect(alertText()).toBe('Not allowed.');
      expect(control('name').getAttribute('aria-invalid')).toBeNull();
    });

    it('says the generic text for a 4xx that is not an object', async () => {
      await failWith((req) =>
        req.flush('<html>Not found</html>', { status: 404, statusText: 'x' }),
      );
      expect(alertText()).toBe('The form could not be saved.');
    });
  });

  describe('the outcome (U10)', () => {
    const head = () => el.querySelector<HTMLElement>('form.fmc-meta-form > fmc-message');
    const headText = () => (head()?.textContent ?? '').trim();
    const toasts = () =>
      TestBed.inject(FmcToastService)
        .messages()
        .map((m) => [m.severity, m.summary, (m as { announce?: boolean }).announce ?? true]);
    const start = async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
    };
    const post = () => http.expectOne({ method: 'POST', url: 'api/clients/' });
    const refuse = async (body: object, status = 400) => {
      await submit();
      post().flush(body, { status, statusText: 'x' });
      await settle();
    };

    it('says a save in the head of the form and with a toast, announced once', async () => {
      await start();
      await submit();
      post().flush({ id: 9 });
      await settle();
      expect(head()!.querySelector('[role="status"]')!.textContent).toContain('Saved.');
      expect(toasts()).toEqual([['success', 'Saved.', false]]);
    });

    it('drops the success at the next send and keeps it when the host puts the answer in', async () => {
      await start();
      await submit();
      post().flush({ id: 9 });
      await settle();
      host.record.set({ id: 9, name: 'Rossi' });
      await settle();
      await answerOptions(META, 'api/clients/9/');
      expect(headText()).toBe('Saved.');
      await submit();
      expect(headText()).toBe('');
      http.expectOne({ method: 'PATCH', url: 'api/clients/9/' }).flush({ id: 9 });
      await settle();
      expect(headText()).toBe('Saved.');
      // Another record: what was said is not about it
      host.record.set({ id: 10, name: 'Bianchi' });
      await settle();
      await answerOptions(META, 'api/clients/10/');
      expect(headText()).toBe('');
    });

    it('puts the focus on «Save» when the message is closed with its X', async () => {
      await start();
      await submit();
      post().flush({ id: 9 });
      await settle();
      head()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();
      await settle();
      expect(headText()).toBe('');
      expect(document.activeElement).toBe(el.querySelector('.fmc-meta-submit'));
    });

    it('can be asked for no toast', async () => {
      await create((h) => h.toast.set(false));
      await answerOptions(META);
      await type('name', 'Rossi');
      await refuse({ name: ['Already used.'] });
      await submit();
      post().flush({ id: 9 });
      await settle();
      expect(headText()).toBe('Saved.');
      expect(toasts()).toEqual([]);
    });

    it('keeps «check the fields» until they are corrected, with a visual toast', async () => {
      await start();
      await refuse({ name: ['Already used.'], city: ['Unknown.'] });
      expect(alertText()).toContain('Check the highlighted fields.');
      expect(toasts()).toEqual([['error', 'Check the highlighted fields.', false]]);
      await type('name', 'Verdi');
      expect(alertText()).toContain('Check the highlighted fields.');
      await type('city', 'Roma');
      expect(alertText()).toBeUndefined();
    });

    it('keeps a general message of the server when the fields are corrected', async () => {
      await start();
      await refuse({ name: ['Already used.'], detail: 'Not allowed.' });
      await type('name', 'Verdi');
      expect(alertText()).toContain('Not allowed.');
    });

    it('adds no toast when (saved) has already sent one', async () => {
      await start();
      const service = TestBed.inject(FmcToastService);
      host.saved.push = (...items: unknown[]) => {
        service.add({ severity: 'success', summary: 'Mine.' });
        return Array.prototype.push.apply(host.saved, items);
      };
      await submit();
      post().flush({ id: 9 });
      await settle();
      expect(toasts().map((t) => t[1])).toEqual(['Mine.']);
      expect(headText()).toBe('Saved.');
    });

    it('adds no toast when the interceptor of the project has told the failure', async () => {
      await start();
      await submit();
      TestBed.inject(FmcToastService).add({ severity: 'error', summary: 'Server down.' });
      post().flush('boom', { status: 500, statusText: 'x' });
      await settle();
      expect(toasts().map((t) => t[1])).toEqual(['Server down.']);
    });

    it('announces the toast of a success when the host closes the form at once', async () => {
      await start();
      host.saved.push = (...items: unknown[]) => {
        fixture.nativeElement.querySelector('fmc-meta-form').remove();
        return Array.prototype.push.apply(host.saved, items);
      };
      await submit();
      post().flush({ id: 9 });
      await settle();
      expect(toasts()).toEqual([['success', 'Saved.', true]]);
    });

    it('says nothing of a save without a path, where nothing has been sent', async () => {
      await create((h) => {
        h.path.set(null);
        h.metadata.set(META);
      });
      await type('name', 'Rossi');
      await submit();
      expect(host.saved).toHaveLength(1);
      expect(headText()).toBe('');
      expect(toasts()).toEqual([]);
    });
  });

  describe('a form destroyed while it saves', () => {
    // What the browser would do on closing or reloading the page
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const save = async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      await submit();
      return http.expectOne({ method: 'POST', url: 'api/clients/' });
    };

    it('lets the browser warn while the save is away, also once the form is gone', async () => {
      const request = await save();
      expect(unload()).toBe(true);
      // A change of route asks nothing: the request goes on
      expect(TestBed.inject(FmcUnsavedChanges).confirmLeave()).toBe(true);
      fixture.destroy();
      expect(unload()).toBe(true);
      request.flush({ id: 9 });
      expect(unload()).toBe(false);
    });

    it.each([
      ['a refusal', 400],
      ['a server error', 500],
    ])('stops warning after %s', async (_name, status) => {
      const request = await save();
      request.flush({}, { status, statusText: 'x' });
      await settle();
      expect(unload()).toBe(false);
    });

    // `dirty` again, so that nobody leaves the changes behind without being asked
    it.each<[string, (request: TestRequest) => void]>([
      ['a 500', (req) => req.flush('boom', { status: 500, statusText: 'x' })],
      ['a network error', (req) => req.error(new ProgressEvent('error'))],
      ['a 409', (req) => req.flush({ detail: 'Sure?' }, { status: 409, statusText: 'x' })],
    ])('has changes to lose again after %s', async (_name, fail) => {
      const request = await save();
      expect(host.form().dirty()).toBe(false);
      fail(request);
      await settle();
      expect(host.form().dirty()).toBe(true);
      expect(host.dirty).toEqual([true, false, true]);
    });

    it('has nothing to lose while it saves, and has again when the save is refused', async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      const form = host.form();
      expect(form.dirty()).toBe(true);
      await submit();
      expect(form.dirty()).toBe(false);
      expect(host.dirty).toEqual([true, false]);
      // As the guard of the routes asks it
      const guard = TestBed.inject(FmcUnsavedChanges);
      const stop = guard.track(() => form.dirty());
      expect(guard.confirmLeave()).toBe(true);
      stop();
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush({ name: ['Already used.'] }, { status: 400, statusText: 'x' });
      await settle();
      expect(form.dirty()).toBe(true);
      expect(host.dirty).toEqual([true, false, true]);
    });

    const messages = () =>
      TestBed.inject(FmcToastService)
        .messages()
        .map((m) => [m.severity, m.summary, m.detail ?? null]);
    const send = async (init: (h: Host) => void = () => undefined) => {
      await create(init);
      await answerOptions(META);
      await type('name', 'Rossi');
      await submit();
      return http.expectOne({ method: 'POST', url: 'api/clients/' });
    };

    it('lets the save reach its end, and says it with the name, emitting nothing', async () => {
      const request = await send();
      const { saved } = host;
      fixture.destroy();
      expect(request.cancelled).toBe(false);
      request.flush({ id: 9 });
      expect(messages()).toEqual([['success', 'Rossi: Saved.', null]]);
      expect(saved).toEqual([]);
    });

    it('names the record with a function of the values sent', async () => {
      const seen: unknown[] = [];
      const request = await send((h) =>
        h.recordName.set((values) => {
          seen.push(values['name']);
          return `Client ${String(values['name'])}`;
        }),
      );
      fixture.destroy();
      request.flush({ id: 9 });
      expect(seen).toEqual(['Rossi']);
      expect(messages()).toEqual([['success', 'Client Rossi: Saved.', null]]);
    });

    it.each<[string, FmcRecordNameOf]>([
      ['gives nothing', () => null],
      [
        'fails',
        () => {
          throw new Error('site');
        },
      ],
    ])('takes the first text when the function of the name %s', async (_what, name) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const request = await send((h) => h.recordName.set(name));
      fixture.destroy();
      request.flush({ id: 9 });
      expect(messages()).toEqual([['success', 'Rossi: Saved.', null]]);
      error.mockRestore();
    });

    // A failure is still told, with no word of the record
    const FAILED = [['error', 'A change did not complete.', null]];

    it.each<[string, number, object, unknown[]]>([
      ['a save', 201, { id: 9 }, []],
      ['a refusal', 400, { name: ['Already used.'] }, FAILED],
    ])('names nothing of %s once the toasts have been cleared', async (_w, status, body, told) => {
      const request = await send();
      fixture.destroy();
      // As a site does at logout
      TestBed.inject(FmcToastService).clear();
      request.flush(body, { status, statusText: 'x' });
      expect(messages()).toEqual(told);
    });

    it.each<[string, number, object, unknown[]]>([
      ['a save', 201, { id: 9 }, []],
      ['a refusal', 400, { name: ['Already used.'] }, FAILED],
    ])('names nothing of %s cleared while the form stays', async (_what, status, body, told) => {
      const request = await send();
      TestBed.inject(FmcToastService).clear();
      request.flush(body, { status, statusText: 'x' });
      await settle();
      expect(messages()).toEqual(told);
    });

    it('says the outcome also when `savedAway` of the site fails', async () => {
      const failure = new Error('site');
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const request = await send((h) =>
        h.savedAway.set(() => {
          throw failure;
        }),
      );
      fixture.destroy();
      request.flush({ id: 9 });
      expect(messages()).toEqual([['success', 'Rossi: Saved.', null]]);
      expect(error).toHaveBeenCalledWith(failure);
      error.mockRestore();
    });

    it('says why a save was refused, field by field, also with the toast turned off', async () => {
      const request = await send((h) => h.toast.set(false));
      fixture.destroy();
      request.flush({ name: ['Already used.'] }, { status: 400, statusText: 'x' });
      expect(messages()).toEqual([
        ['error', 'Rossi: The form could not be saved.', 'Name: Already used.'],
      ]);
    });

    it('names the password of who acts by its label, never by its key', async () => {
      await create((h) =>
        h.ownPassword.set({
          name: 'current_password',
          label: 'Your password',
          requiredText: 'Enter it.',
          when: () => true,
        }),
      );
      await answerOptions(META);
      await type('name', 'Rossi');
      await type('current_password', 'wrong');
      await submit();
      const request = http.expectOne({ method: 'POST', url: 'api/clients/' });
      fixture.destroy();
      request.flush({ current_password: ['Invalid.'] }, { status: 400, statusText: 'x' });
      expect(messages()).toEqual([
        ['error', 'Rossi: The form could not be saved.', 'Your password: Invalid.'],
      ]);
    });

    it('never shows the body of a server error', async () => {
      const request = await send();
      fixture.destroy();
      request.flush('<html>Traceback</html>', { status: 500, statusText: 'x' });
      expect(messages()).toEqual([['error', 'Rossi: The form could not be saved.', null]]);
    });
  });

  describe('who and when (U40)', () => {
    const stamp = () =>
      (el.querySelector('fmc-record-stamp')?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const RECORD = {
      id: 5,
      name: 'Rossi',
      created_by: 'anna',
      created_at: '2026-03-05T10:30:00',
      updated_by: 'bruno',
      updated_at: '2026-12-09T14:05:00',
    };

    it('stands at the end of the form of a record being edited, above the bar of the buttons', async () => {
      await create((h) => {
        h.recordId.set(5);
        h.record.set(RECORD);
      });
      await answerOptions(META, 'api/clients/5/');
      const bar = el.querySelector('form.fmc-meta-form > .fmc-form-actions')!;
      expect(bar.previousElementSibling!.tagName).toBe('FMC-RECORD-STAMP');
      // Cancel first, save last: the order of Tab is the order on screen
      expect([...bar.querySelectorAll('button')].map((b) => b.type)).toEqual(['button', 'submit']);
      expect(stamp()).toContain('Created by anna on');
      expect(stamp()).toContain('Updated by bruno on');
    });

    // The order of 0.8.1, guarded: what the page writes in a section stays above who and when
    it('comes after what the page writes inside the sections', async () => {
      await create((h) => {
        h.recordId.set(5);
        h.record.set(RECORD);
      });
      await answerOptions(actions(META.actions!.POST, GROUPS), 'api/clients/5/');
      const extra = el.querySelector('#place-extra')!;
      const record = el.querySelector('fmc-record-stamp')!;
      expect(extra.compareDocumentPosition(record) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('comes after the rows the page puts after the fields, with no send from them', async () => {
      await create((h) => {
        h.recordId.set(5);
        h.record.set(RECORD);
        h.after.set(true);
      });
      await answerOptions(META, 'api/clients/5/');
      const rows = el.querySelector('form.fmc-meta-form > .fmc-meta-after > #after-rows')!;
      const record = el.querySelector('fmc-record-stamp')!;
      expect(rows.compareDocumentPosition(record) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      el.querySelector('#after-input')!.dispatchEvent(enter);
      expect(enter.defaultPrevented).toBe(true);
    });

    it('is not there on a creation, nor on a copy', async () => {
      await create((h) => h.prefill.set(RECORD));
      await answerOptions(META);
      expect(el.querySelector('form.fmc-meta-form')).not.toBeNull();
      expect(el.querySelector('fmc-record-stamp')).toBeNull();
    });

    it('follows the answer of a save while the form stays open', async () => {
      await create((h) => {
        h.recordId.set(5);
        h.record.set(RECORD);
      });
      await answerOptions(META, 'api/clients/5/');
      await submit();
      http
        .expectOne({ method: 'PATCH', url: 'api/clients/5/' })
        .flush({ id: 5, updated_by: 'carla', updated_at: '2026-12-23T09:00:00' });
      await settle();
      expect(stamp()).toContain('Created by anna on');
      expect(stamp()).toContain('Updated by carla on');
    });

    it('keeps of the answer only who and when: it may carry a temporary password', async () => {
      await create((h) => {
        h.recordId.set(5);
        h.record.set(RECORD);
      });
      await answerOptions(META, 'api/clients/5/');
      await submit();
      http
        .expectOne({ method: 'PATCH', url: 'api/clients/5/' })
        .flush({ id: 5, temporary_password: 'Once-Only-42', updated_by: 'carla' });
      await settle();
      const meta = fixture.debugElement.query(By.directive(FmcMetaForm)).componentInstance;
      const stamped = (meta as unknown as { stamped: () => object }).stamped();
      expect(JSON.stringify(stamped)).not.toContain('Once-Only-42');
    });
  });

  describe('checks of the project (cells.check)', () => {
    const CHECKED = actions({
      name: { type: 'string', required: true, label: 'Name' },
      kind: { type: 'string', label: 'Kind' },
      valid_from: { type: 'date', label: 'Valid from' },
      contacts: {
        type: 'field',
        label: 'Contacts',
        child: {
          type: 'nested object',
          children: {
            id: { type: 'integer', read_only: true, label: 'ID' },
            email: { type: 'string', label: 'Email' },
          },
        },
      },
    });
    const PAST = 'Not a past date.';
    const asked: unknown[] = [];
    const cells: Record<string, FmcFormCell> = {
      valid_from: {
        check: (value, values) => {
          asked.push(value);
          return values['kind'] === 'single' && String(value) < '2026-01-01' ? PAST : null;
        },
      },
      name: { check: (value) => (value === 'x' ? ['Too short.', 'Not a name.'] : null) },
    };

    const errorOf = (name: string) =>
      el.querySelector(`[id$="-${name}-error"]`)?.textContent?.trim() ?? null;
    const setDate = async (value: string) => {
      setDateField(control('valid_from'), value);
      await settle();
    };
    const posts = () => http.match({ method: 'POST', url: 'api/clients/' });

    const open = async (init: (h: Host) => void = () => undefined) => {
      await create((h) => {
        h.cells.set(cells);
        init(h);
      });
      await answerOptions(CHECKED);
    };

    beforeEach(() => (asked.length = 0));

    it('stops the send and shows the message on the field, announced', async () => {
      await open();
      await type('name', 'Rossi');
      await type('kind', 'single');
      await setDate('2025-05-01');
      expect(errorOf('valid_from')).toBeNull();
      expect(asked).toEqual([]);

      await submit();
      expect(posts()).toHaveLength(0);
      expect(errorOf('valid_from')).toBe(PAST);
      expect(control('valid_from').getAttribute('aria-invalid')).toBe('true');
      expect(el.querySelector('[id$="-valid_from-error"]')!.getAttribute('role')).toBe('alert');
      expect(asked.at(-1)).toBe('2025-05-01');
    });

    it('follows the field, and the other ones, after a send that failed', async () => {
      await open();
      await type('name', 'Rossi');
      await type('kind', 'single');
      await setDate('2025-05-01');
      await submit();

      await setDate('2026-05-01');
      expect(errorOf('valid_from')).toBeNull();
      await setDate('2025-05-01');
      expect(errorOf('valid_from')).toBe(PAST);
      await type('kind', 'monthly');
      expect(errorOf('valid_from')).toBeNull();

      await submit();
      const sent = posts();
      expect(sent).toHaveLength(1);
      // Answered: a save left away keeps the browser warning on
      sent[0].flush({});
      await settle();
    });

    it('lists more messages, and leaves the field to its own validators', async () => {
      await open();
      await submit();
      expect(errorOf('name')).toContain('required');
      expect(posts()).toHaveLength(0);

      await type('name', 'x');
      expect(
        [...el.querySelectorAll('[id$="-name-error"] li')].map((li) => li.textContent),
      ).toEqual(['Too short.', 'Not a name.']);
    });

    it('is asked also when the send fails for another field', async () => {
      await open();
      await type('kind', 'single');
      await setDate('2025-05-01');
      await submit();
      expect(errorOf('name')).toContain('required');
      expect(errorOf('valid_from')).toBe(PAST);
    });

    const toasts = () =>
      TestBed.inject(FmcToastService)
        .messages()
        .map((m) => [m.severity, m.summary]);

    it('says it at the head too, as for a refusal of the server, until everything passes', async () => {
      await open();
      await type('name', 'Rossi');
      await type('kind', 'single');
      await setDate('2025-05-01');
      await submit();
      expect(alertText()).toBe('Check the highlighted fields.');
      expect(toasts()).toEqual([['error', 'Check the highlighted fields.']]);
      // Another field changes: the one refused is still there
      await type('name', 'Bianchi');
      expect(alertText()).toBe('Check the highlighted fields.');
      await type('kind', 'monthly');
      expect(alertText()).toBeUndefined();
    });

    it('says at the head also a field that a validator refuses before the send', async () => {
      await open();
      await submit();
      expect(errorOf('name')).toContain('required');
      expect(alertText()).toBe('Check the highlighted fields.');
      await type('name', 'Rossi');
      expect(alertText()).toBeUndefined();
    });

    it('says at the head a 400 with only the errors of a row', async () => {
      await open();
      await type('name', 'Rossi');
      el.querySelector<HTMLButtonElement>('.fmc-meta-row-add')!.click();
      await settle();
      await type('email', 'a@b.it');
      await submit();
      posts()[0].flush({ contacts: [{ email: ['Taken.'] }] }, { status: 400, statusText: 'x' });
      await settle();
      expect(errorOf('email')).toBe('Taken.');
      expect(alertText()).toBe('Check the highlighted fields.');
    });

    it('says at the head a 400 with only the error of a field', async () => {
      await open();
      await type('name', 'Rossi');
      await submit();
      posts()[0].flush({ name: ['Taken.'] }, { status: 400, statusText: 'x' });
      await settle();
      expect(errorOf('name')).toBe('Taken.');
      expect(alertText()).toBe('Check the highlighted fields.');
    });

    it('is not asked of a field that is off', async () => {
      await open((h) =>
        h.cells.set({ ...cells, valid_from: { ...cells['valid_from'], enableWhen: 'kind' } }),
      );
      await type('name', 'Rossi');
      await submit();
      expect(asked).toEqual([]);
      const sent = posts();
      expect(sent).toHaveLength(1);
      sent[0].flush({});
      await settle();
    });

    it('puts the focus on the field after a send it has stopped', async () => {
      await open();
      document.body.appendChild(el);
      try {
        await type('name', 'Rossi');
        await type('kind', 'single');
        await setDate('2025-05-01');
        await submit();
        expect(document.activeElement).toBe(control('valid_from'));
      } finally {
        el.remove();
      }
    });

    it('works on the fields of a row, with its values, not on the cell of the list', async () => {
      const ofList = vi.fn(() => 'Never shown.');
      await open((h) =>
        h.cells.set({
          contacts: {
            check: ofList,
            rows: {
              cells: {
                email: {
                  check: (value, values) =>
                    value === 'no' && values['email'] === 'no' ? 'Not this.' : null,
                },
              },
            },
          },
        }),
      );
      await type('name', 'Rossi');
      el.querySelector<HTMLButtonElement>('.fmc-meta-row-add')!.click();
      await settle();
      await type('email', 'no');
      await submit();
      expect(posts()).toHaveLength(0);
      expect(errorOf('email')).toBe('Not this.');

      await type('email', 'yes');
      expect(errorOf('email')).toBeNull();
      expect(ofList).not.toHaveBeenCalled();
    });
  });

  describe('confirmation (409)', () => {
    const conflict = {
      detail: 'This activity overlaps with others.',
      conflicts: [{ client: 'Alfa' }, { client: 'Beta' }],
    };

    const toConflict = async () => {
      await create();
      await answerOptions(META);
      await type('name', 'Rossi');
      await submit();
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush(conflict, { status: 409, statusText: 'Conflict' });
      await settle();
    };

    it('opens a dialog with the detail and the content of the page, and sends again with the confirmation', async () => {
      await toConflict();
      const dialog = el.querySelector<HTMLElement>('fmc-confirm-dialog')!;
      expect(dialog.textContent).toContain('This activity overlaps with others.');
      expect([...dialog.querySelectorAll('#conflicts li')].map((li) => li.textContent)).toEqual([
        'Alfa',
        'Beta',
      ]);
      expect(host.saved).toEqual([]);
      dialog.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-confirm')!.click();
      await settle();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body.confirm).toBe(true);
      expect(req.request.body.name).toBe('Rossi');
      req.flush({ id: 1 });
      await settle();
      expect(host.saved).toEqual([{ id: 1 }]);
      expect(el.querySelector('#conflicts')).toBeNull();
    });

    it('puts the focus on Cancel, the choice that changes no data (U05)', async () => {
      await toConflict();
      expect(document.activeElement).toBe(el.querySelector('.fmc-confirm-dialog-cancel'));
    });

    it('does not send again when the user cancels', async () => {
      await toConflict();
      el.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-cancel')!.click();
      await settle();
      http.expectNone({ method: 'POST', url: 'api/clients/' });
      expect(el.querySelector('#conflicts')).toBeNull();
      // il form è com'era e si può rimandare
      expect(control('name').value).toBe('Rossi');
    });

    it('keeps the dialog busy while the confirmed request is in flight', async () => {
      await toConflict();
      el.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-confirm')!.click();
      await settle();
      expect(el.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-confirm')!.disabled).toBe(
        true,
      );
      http.expectOne({ method: 'POST', url: 'api/clients/' }).flush({});
    });

    it('sends the confirmation in the FormData when there is a file', async () => {
      await create();
      await answerOptions(
        actions({
          name: { type: 'string', label: 'Name', max_length: 50 },
          logo: { type: 'image upload', label: 'Logo' },
        }),
      );
      const logo = control('logo');
      Object.defineProperty(logo, 'files', {
        value: [new File(['x'], 'logo.png', { type: 'image/png' })],
        configurable: true,
      });
      logo.dispatchEvent(new Event('change'));
      await submit();
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush(conflict, { status: 409, statusText: 'Conflict' });
      await settle();
      el.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-confirm')!.click();
      await settle();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect((req.request.body as FormData).get('confirm')).toBe('true');
      expect((req.request.body as FormData).get('logo')).toBeInstanceOf(File);
      req.flush({});
    });
  });

  describe('the password of who acts (ownPassword)', () => {
    const OWN_PASSWORD: FmcFormOwnPassword = {
      name: 'current_password',
      label: 'Your password',
      requiredText: 'Enter your password.',
      when: (values, record) => record !== null && values['name'] !== record['name'],
    };
    const edit = async (meta: FmcFormMetadata = META) => {
      await create((h) => {
        h.ownPassword.set(OWN_PASSWORD);
        h.record.set({ id: 5, name: 'Rossi', email: '' });
      });
      await answerOptions(meta, 'api/clients/5/');
    };

    it('is not there without the option, nor while the rule says no', async () => {
      await edit();
      expect(control('current_password')).toBeNull();
      await type('email', 'rossi@example.com');
      expect(control('current_password')).toBeNull();
      await type('name', 'Bianchi');
      expect(control('current_password')).not.toBeNull();
    });

    it('cannot be changed while the save is away', async () => {
      await edit();
      await type('name', 'Bianchi');
      await type('current_password', 'Mia-Chiave');
      await submit();
      expect(control('current_password').closest('[inert]')).not.toBeNull();
      http.expectOne({ method: 'PATCH', url: 'api/clients/5/' }).flush({});
      await settle();
    });

    it('goes in the FormData when there is a file', async () => {
      await edit(
        actions({
          name: { type: 'string', label: 'Name', max_length: 50 },
          logo: { type: 'image upload', label: 'Logo' },
        }),
      );
      await type('name', 'Bianchi');
      Object.defineProperty(control('logo'), 'files', {
        value: [new File(['x'], 'logo.png', { type: 'image/png' })],
        configurable: true,
      });
      control('logo').dispatchEvent(new Event('change'));
      await type('current_password', 'Mia-Chiave');
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/5/' });
      expect((req.request.body as FormData).get('current_password')).toBe('Mia-Chiave');
      req.flush({});
    });

    it('is sent again with the confirmation of a 409, and asked together with the other errors', async () => {
      await edit();
      await type('name', '');
      await submit();
      expect(control('name').getAttribute('aria-invalid')).toBe('true');
      expect(described('current_password').join(' ')).toContain('Enter your password.');
      expect(document.activeElement).toBe(control('name'));
      await type('name', 'Bianchi');
      await type('current_password', 'Mia-Chiave');
      await submit();
      http
        .expectOne({ method: 'PATCH', url: 'api/clients/5/' })
        .flush({ detail: 'Sure?' }, { status: 409, statusText: 'Conflict' });
      await settle();
      el.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-confirm')!.click();
      await settle();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/5/' });
      expect(req.request.body).toMatchObject({ confirm: true, current_password: 'Mia-Chiave' });
      req.flush({});
      await settle();
      expect(control('current_password')).toBeNull();
    });
  });

  describe('dirtyChange', () => {
    it('says when the user changes something and when it is saved, not when the code does', async () => {
      await create();
      await answerOptions(META);
      expect(host.dirty).toEqual([]);
      await type('name', 'Rossi');
      expect(host.dirty).toEqual([true]);
      expect(host.form().dirty()).toBe(true);
      await submit();
      http.expectOne({ method: 'POST', url: 'api/clients/' }).flush({});
      await settle();
      expect(host.dirty).toEqual([true, false]);
      expect(host.form().dirty()).toBe(false);
    });
  });

  describe('write-only secrets', () => {
    const secret = actions({
      name: { type: 'string', label: 'Name', max_length: 50 },
      mail_password: { type: 'string', label: 'Mail password', max_length: 100, required: true },
    });

    it('says that it is saved, leaves it empty and does not send it unless written', async () => {
      await create((h) => {
        h.recordId.set(1);
        h.record.set({ id: 1, name: 'App', mail_password_set: true });
      });
      await answerOptions(secret, 'api/clients/1/');
      expect(described('mail_password')).toContain('Saved. Leave empty to keep it.');
      expect(control('mail_password').value).toBe('');
      expect(control('mail_password').type).toBe('password');
      // già salvato: vuoto vuol dire «tienilo», quindi non è obbligatorio
      expect(control('mail_password').getAttribute('aria-required')).toBeNull();
      await submit();
      const first = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(first.request.body).not.toHaveProperty('mail_password');
      first.flush({ id: 1, mail_password_set: true });
      await settle();

      await type('mail_password', 'new-secret');
      await submit();
      const second = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(second.request.body.mail_password).toBe('new-secret');
      second.flush({ id: 1, mail_password_set: true });
      await settle();
      // dopo il salvataggio il segreto si svuota e resta «salvato»
      expect(control('mail_password').value).toBe('');
      expect(described('mail_password')).toContain('Saved. Leave empty to keep it.');
    });

    it('never fills a password field and never sends it empty, even without <field>_set (D38)', async () => {
      await create((h) => {
        h.recordId.set(1);
        h.record.set({ id: 1, name: 'App', token: 'leaked' });
      });
      await answerOptions(
        actions({
          name: { type: 'string', label: 'Name', max_length: 50 },
          token: { type: 'string', label: 'Token', input_type: 'password', max_length: 40 },
        }),
        'api/clients/1/',
      );
      expect(control('token').type).toBe('password');
      expect(control('token').value).toBe('');
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(req.request.body).not.toHaveProperty('token');
      req.flush({ id: 1 });
    });

    it('does not send again a password without <field>_set after saving', async () => {
      await create((h) => {
        h.recordId.set(1);
        h.record.set({ id: 1, name: 'App' });
      });
      await answerOptions(
        actions({
          name: { type: 'string', label: 'Name', max_length: 50 },
          token: {
            type: 'string',
            label: 'Token',
            input_type: 'password',
            max_length: 40,
            required: true,
          },
        }),
        'api/clients/1/',
      );
      // obbligatoria nei metadati, ma in modifica vuota vuol dire «tienila»
      expect(control('token').getAttribute('aria-required')).toBeNull();
      await type('token', 'new-token');
      await submit();
      const first = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(first.request.body.token).toBe('new-token');
      first.flush({ id: 1 });
      await settle();
      expect(control('token').value).toBe('');
      await submit();
      const second = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(second.request.body).not.toHaveProperty('token');
      second.flush({ id: 1 });
    });

    it('requires a secret that is not saved yet', async () => {
      await create((h) => {
        h.recordId.set(1);
        h.record.set({ id: 1, name: 'App', mail_password_set: false });
      });
      await answerOptions(secret, 'api/clients/1/');
      expect(control('mail_password').getAttribute('aria-required')).toBe('true');
      await submit();
      http.expectNone({ method: 'PATCH', url: 'api/clients/1/' });
      expect(control('mail_password').getAttribute('aria-invalid')).toBe('true');
    });
  });

  describe('files and images', () => {
    const files = actions({
      name: { type: 'string', label: 'Name', max_length: 50 },
      logo: {
        type: 'image upload',
        label: 'Logo',
        max_size: 5 * 1024 * 1024,
        accept: 'image/*',
        aspect_ratio: 1,
        clearable: true,
      },
    });

    const choose = async (name: string, file: File) => {
      Object.defineProperty(control(name), 'files', { value: [file], configurable: true });
      control(name).dispatchEvent(new Event('change'));
      await settle();
    };

    // `URL` è globale e sopravvive al file: le finte si tolgono, o il file che gira dopo nello
    // stesso processo se le trova al posto delle funzioni vere
    const originals = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

    afterEach(() => {
      URL.createObjectURL = originals.create;
      URL.revokeObjectURL = originals.revoke;
    });

    beforeEach(() => {
      // senza `provideFmcImageCropper()` il campo lo dice in console: qui non interessa
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      URL.createObjectURL = vi.fn(() => 'blob:x') as typeof URL.createObjectURL;
      URL.revokeObjectURL = vi.fn();
    });

    it('gives the file field the limits of the backend', async () => {
      await create((h) => {
        h.recordId.set(1);
        h.record.set({ id: 1, name: 'A', logo_url: '/media/logo.png' });
      });
      await answerOptions(files, 'api/clients/1/');
      const field = fixture.debugElement.query(By.directive(FmcFileField))
        .componentInstance as FmcFileField;
      expect(field.aspectRatio()).toBe(1);
      expect(field.accept()).toBe('image/*');
      expect(field.maxSize()).toBe(5 * 1024 * 1024);
      expect(field.clearable()).toBe(true);
      expect(field.image()).toBe(true);
      expect(field.currentUrl()).toBe('/media/logo.png');
      expect(el.querySelector('.fmc-file-info')!.textContent).toBe('Maximum 5 MB.');
      expect(control('logo').getAttribute('accept')).toBe('image/*');
    });

    it('sends JSON while no file is chosen and FormData when there is one (D13)', async () => {
      await create();
      await answerOptions(files);
      await type('name', 'A');
      await submit();
      const json = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(json.request.body).toEqual({ name: 'A' });
      json.flush({});
      await settle();

      await choose('logo', new File(['x'], 'logo.png', { type: 'image/png' }));
      await submit();
      const multi = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(multi.request.body).toBeInstanceOf(FormData);
      expect((multi.request.body as FormData).get('name')).toBe('A');
      expect(((multi.request.body as FormData).get('logo') as File).name).toBe('logo.png');
      multi.flush({});
    });

    it('rejects a file of another type before it is sent', async () => {
      await create();
      await answerOptions(files);
      await choose('logo', new File(['x'], 'doc.pdf', { type: 'application/pdf' }));
      await type('name', 'A');
      await submit();
      http.expectNone({ method: 'POST', url: 'api/clients/' });
      expect(control('logo').getAttribute('aria-invalid')).toBe('true');
    });

    it('removes a saved file: null in JSON', async () => {
      await create((h) => {
        h.recordId.set(1);
        h.record.set({ id: 1, name: 'A', logo_url: '/media/logo.png' });
      });
      await answerOptions(files, 'api/clients/1/');
      el.querySelector<HTMLButtonElement>('.fmc-file-remove')!.click();
      await settle();
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(req.request.body.logo).toBeNull();
      req.flush({});
    });

    it('does not ask again for a file that is already saved', async () => {
      await create((h) => {
        h.recordId.set(1);
        h.record.set({ id: 1, name: 'A', logo_url: '/media/logo.png' });
      });
      await answerOptions(
        actions({ logo: { type: 'image upload', label: 'Logo', required: true } }),
        'api/clients/1/',
      );
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(req.request.body).toEqual({});
      req.flush({});
    });
  });

  describe('enableWhen', () => {
    const rule = actions({
      use_smtp: { type: 'boolean', label: 'Use SMTP' },
      port: { type: 'integer', label: 'Port' },
      name: { type: 'string', label: 'Name', max_length: 50 },
    });

    const toggle = async (checked: boolean) => {
      control('use_smtp').checked = checked;
      control('use_smtp').dispatchEvent(new Event('change'));
      await settle();
    };

    it('switches a field on with the other, and off and empty when the other is cleared', async () => {
      await create((h) => h.cells.set({ port: { enableWhen: 'use_smtp' } }));
      await answerOptions(rule);
      expect(control('port').disabled).toBe(true);
      await toggle(true);
      expect(control('port').disabled).toBe(false);
      await type('port', '587');
      await toggle(false);
      expect(control('port').disabled).toBe(true);
      expect(control('port').value).toBe('');
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      // la casella tornata a falso parte; il campo spento e vuoto, non nullable, no
      expect(req.request.body).toEqual({ use_smtp: false, name: '' });
      req.flush({});
    });

    it('sends the value of a field that is on', async () => {
      await create((h) => h.cells.set({ port: { enableWhen: 'use_smtp' } }));
      await answerOptions(rule);
      await toggle(true);
      await type('port', '587');
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body).toMatchObject({ use_smtp: true, port: 587 });
      req.flush({});
    });

    it('starts off when the other has no value in the record', async () => {
      await create((h) => {
        h.cells.set({ port: { enableWhen: 'use_smtp' } });
        h.recordId.set(1);
        h.record.set({ id: 1, use_smtp: true, port: 25, name: 'A' });
      });
      await answerOptions(rule, 'api/clients/1/');
      expect(control('port').disabled).toBe(false);
      expect(control('port').value).toBe('25');
    });

    it('waits for the given value with { field, equals }', async () => {
      const kind = actions({
        kind: {
          type: 'choice',
          label: 'Kind',
          choices: [
            { value: 1, display_name: 'Private' },
            { value: 2, display_name: 'Company' },
          ],
        },
        vat: { type: 'string', label: 'VAT', max_length: 11 },
      });
      await create((h) => h.cells.set({ vat: { enableWhen: { field: 'kind', equals: 2 } } }));
      await answerOptions(kind);
      expect(control('vat').disabled).toBe(true);
      chooseOption(control('kind'), 'Company');
      await settle();
      expect(control('vat').disabled).toBe(false);
    });
  });

  describe('foreign keys, choices and the project cells', () => {
    const fk = actions({
      team_id: {
        type: 'field',
        label: 'Team',
        required: true,
        choices: [
          { value: 7, display_name: 'Blue' },
          { value: 8, display_name: 'Red' },
        ],
      },
      tags: {
        type: 'field',
        label: 'Tags',
        multiple: true,
        choices: [
          { value: 1, display_name: 'Alfa' },
          { value: 2, display_name: 'Beta' },
        ],
      },
    });

    it('is a select that sends the original value of the choice (a number stays a number)', async () => {
      await create((h) => {
        h.recordId.set(1);
        h.record.set({ id: 1, team: { id: 8 }, tags: [2] });
      });
      await answerOptions(fk, 'api/clients/1/');
      const select = control('team_id');
      expect(select.tagName).toBe('BUTTON');
      expect(select.getAttribute('aria-haspopup')).toBe('listbox');
      expect(select.textContent!.trim()).toBe('Red');
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(req.request.body).toEqual({ team_id: 8, tags: [2] });
      req.flush({});
    });

    it('is a field with a search when the project asks for autocomplete', async () => {
      await create((h) => h.cells.set({ team_id: { autocomplete: true } }));
      await answerOptions(fk);
      const input = control('team_id');
      expect(input.getAttribute('role')).toBe('combobox');
      input.value = 'blue';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('blur'));
      await settle();
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body.team_id).toBe(7);
      req.flush({});
    });

    it('turns a free number into a select with the options of the project', async () => {
      await create((h) =>
        h.cells.set({
          port: {
            options: [
              { value: 25, label: 'SMTP (25)' },
              { value: 587, label: 'Submission (587)' },
            ],
          },
        }),
      );
      await answerOptions(actions({ port: { type: 'integer', label: 'Port' } }));
      expect(control('port').getAttribute('aria-haspopup')).toBe('listbox');
      chooseOption(control('port'), /587/);
      await settle();
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body.port).toBe(587);
      req.flush({});
    });

    it('writes the placeholder of the cell, or the one of the metadata', async () => {
      await create((h) => h.cells.set({ city: { placeholder: 'E.g. Como' } }));
      await answerOptions(
        actions({
          city: { type: 'string', label: 'City', max_length: 50 },
          zip: { type: 'string', label: 'ZIP', max_length: 5, placeholder: '22100' },
          other: { type: 'string', label: 'Other', max_length: 5, help_text: 'Not a placeholder' },
        }),
      );
      expect(control('city').getAttribute('placeholder')).toBe('E.g. Como');
      expect(control('zip').getAttribute('placeholder')).toBe('22100');
      expect(control('other').getAttribute('placeholder')).toBeNull();
    });
  });

  describe('address search', () => {
    const suggestion: FmcAddressSuggestion = {
      label: 'Via Roma 10, 22100 Como',
      street: 'Via Roma',
      street_number: '10',
      city: 'Como',
      postal_code: '22100',
      province_name: 'Como',
    };

    const address = async (extra: Partial<FmcAddressSuggestion> = {}) => {
      const suggest = vi.fn(() => of([{ ...suggestion, ...extra }]));
      await create((h) => h.cells.set({ street: { addressSearch: { suggest } } }));
      await answerOptions({
        actions: {
          POST: {
            ...META.actions!.POST!,
            postal_code: { type: 'string', label: 'ZIP', max_length: 5 },
          },
        },
      });
      return suggest;
    };

    const pick = async (s: FmcAddressSuggestion) => {
      fixture.debugElement.query(By.directive(FmcAddressField)).triggerEventHandler('picked', s);
      await settle();
    };

    it('draws the address field with the suggest of the project', async () => {
      await address();
      expect(control('street').getAttribute('role')).toBe('combobox');
    });

    it('fills the other fields with the same name when a suggestion is picked', async () => {
      await address();
      await pick(suggestion);
      expect(control('street').value).toBe('Via Roma');
      expect(control('street_number').value).toBe('10');
      expect(control('city').value).toBe('Como');
      expect(control('postal_code').value).toBe('22100');
      expect(host.dirty).toEqual([true]);
    });

    it('moves the focus to the number when the suggestion has none', async () => {
      await address();
      await pick({ ...suggestion, street_number: '' });
      expect(control('street_number').value).toBe('');
      expect(document.activeElement).toBe(control('street_number'));
    });

    it('follows the map of the project', async () => {
      await create((h) =>
        h.cells.set({
          street: {
            addressSearch: { suggest: () => of([]), fill: { street: 'street', city: 'city' } },
          },
        }),
      );
      await answerOptions(META);
      await pick(suggestion);
      expect(control('street').value).toBe('Via Roma');
      expect(control('city').value).toBe('Como');
      expect(control('street_number').value).toBe('');
    });
  });

  describe('cascading selects', () => {
    const cascade = actions({
      company_id: {
        type: 'field',
        label: 'Company',
        choices: [
          { value: 1, display_name: 'Alfa' },
          { value: 2, display_name: 'Beta' },
        ],
      },
      contract_id: { type: 'field', label: 'Contract', choices: [] },
    });

    const dependency: FmcFieldDependency = {
      field: 'contract_id',
      dependsOn: ['company_id'],
      source: (values) =>
        values['company_id']
          ? { path: 'contracts/', params: { company: String(values['company_id']) } }
          : null,
      map: (row) => ({ value: row.id, label: row.name }),
      waitingHint: 'Choose a company first',
      emptyHint: 'No contracts',
    };

    const choose = async (name: string, label: string) => {
      chooseOption(control(name), label);
      await settle();
    };
    const texts = (name: string) => optionLabels(control(name));

    it('waits for the driver, loads the choices when it changes and drops the cancelled request (A18)', async () => {
      await create((h) => h.dependencies.set([dependency]));
      await answerOptions(cascade);
      expect(texts('contract_id')).toEqual(['Choose a company first']);

      await choose('company_id', 'Alfa');
      await wait(200);
      const first = http.expectOne(
        (r) => r.url === 'api/contracts/' && r.params.get('company') === '1',
      );
      expect(first.request.params.get('page')).toBe('1');
      await choose('company_id', 'Beta');
      await wait(200);
      const second = http.expectOne(
        (r) => r.url === 'api/contracts/' && r.params.get('company') === '2',
      );
      // il cambio ha annullato la richiesta precedente: una risposta lenta non sovrascrive l'ultima
      expect(first.cancelled).toBe(true);
      second.flush({
        count: 2,
        results: [
          { id: 5, name: 'Contract B1' },
          { id: 6, name: 'Contract B2' },
        ],
      });
      await settle();
      expect(texts('contract_id')).toEqual(['Select…', 'Contract B1', 'Contract B2']);
    });

    it('says when there is nothing to choose, and empties a value that is no longer there', async () => {
      await create((h) => {
        h.dependencies.set([dependency]);
        h.recordId.set(1);
        h.record.set({ id: 1, company_id: 1, contract_id: 9 });
      });
      await answerOptions(cascade, 'api/clients/1/');
      await wait(10);
      http
        .expectOne((r) => r.url === 'api/contracts/' && r.params.get('company') === '1')
        .flush({ count: 1, results: [{ id: 9, name: 'Contract A1' }] });
      await settle();
      expect(control('contract_id').textContent!.trim()).toBe('Contract A1');
      await choose('company_id', 'Beta');
      await wait(200);
      http.expectOne((r) => r.params.get('company') === '2').flush({ count: 0, results: [] });
      await settle();
      expect(texts('contract_id')).toEqual(['No contracts']);
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(req.request.body).not.toHaveProperty('contract_id');
      req.flush({});
    });

    it('keeps the saved value when the choices cannot be loaded, and says so under the field', async () => {
      await create((h) => {
        h.dependencies.set([dependency]);
        h.recordId.set(1);
        h.record.set({ id: 1, company_id: 1, contract_id: 9 });
      });
      await answerOptions(cascade, 'api/clients/1/');
      await wait(10);
      http
        .expectOne((r) => r.url === 'api/contracts/' && r.params.get('company') === '1')
        .flush('boom', { status: 500, statusText: 'x' });
      await settle();
      const message = 'The options could not be loaded. The saved value is kept.';
      expect(described('contract_id')).toContain(message);
      await submit();
      const req = http.expectOne({ method: 'PATCH', url: 'api/clients/1/' });
      expect(String(req.request.body.contract_id)).toBe('9');
      req.flush({});
      await settle();
      // una risposta valida dopo un nuovo cambio toglie l'avviso
      await choose('company_id', 'Beta');
      await wait(200);
      http
        .expectOne((r) => r.params.get('company') === '2')
        .flush({ count: 1, results: [{ id: 5, name: 'Contract B1' }] });
      await settle();
      expect(control('contract_id').getAttribute('aria-describedby')).toBeNull();
      expect(el.textContent).not.toContain(message);
    });

    it('reads every page of the choices', async () => {
      await create((h) => h.dependencies.set([dependency]));
      await answerOptions(cascade);
      await choose('company_id', 'Alfa');
      await wait(200);
      http
        .expectOne((r) => r.url === 'api/contracts/' && r.params.get('page') === '1')
        .flush({ count: 2, results: [{ id: 1, name: 'One' }] });
      await settle();
      http
        .expectOne((r) => r.url === 'api/contracts/' && r.params.get('page') === '2')
        .flush({ count: 2, results: [{ id: 2, name: 'Two' }] });
      await settle();
      expect(texts('contract_id')).toEqual(['Select…', 'One', 'Two']);
    });
  });

  describe('opening hours', () => {
    it('loads the opening hours field only when the form asks for it', async () => {
      await create();
      await answerOptions(
        actions({ hours: { type: 'opening_hours', label: 'Opening hours', required: false } }),
      );
      expect(el.querySelector('fmc-opening-hours-field')).not.toBeNull();
      await submit();
      const req = http.expectOne({ method: 'POST', url: 'api/clients/' });
      expect(req.request.body).toEqual({});
      req.flush({});
    });

    it('gives the errors of a day to the field and keeps the rest in the message', async () => {
      await create();
      await answerOptions(
        actions({
          hours: { type: 'opening_hours', label: 'Opening hours' },
          name: { type: 'string', label: 'Name', max_length: 5 },
        }),
      );
      await submit();
      http
        .expectOne({ method: 'POST', url: 'api/clients/' })
        .flush(
          { hours: { friday: ['Closes before it opens.'] } },
          { status: 400, statusText: 'Bad Request' },
        );
      await settle();
      expect(el.querySelector('fmc-opening-hours-field')!.textContent).toContain(
        'Closes before it opens.',
      );
    });
  });
});
