import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DeferBlockState } from '@angular/core/testing';
import {
  FmcConflicts,
  FmcFormRows,
  FmcFormSection,
  FmcMetaForm,
  type FmcFieldDependency,
  type FmcFormCell,
  type FmcFormMetadata,
} from '@fmc/ui/meta-form';
import { chooseOption, optionLabels } from '@fmc/ui/testing';
import { FmcTip } from '@fmc/ui/tooltip';
import type { Scenario, ScenarioContext } from '../scenario';
import { chooseFiles, must, typeInto } from './helpers';

// Metadata texts are marked data; the form's own texts come from the tokens.

const FIELDS: NonNullable<FmcFormMetadata['actions']>['POST'] = {
  name: {
    type: 'string',
    required: true,
    label: '‹Name›',
    max_length: 50,
    help_text: '‹Legal name›',
    tooltip: '‹Shown on invoices›',
    placeholder: '‹Acme›',
  },
  email: { type: 'email', label: '‹Email›', max_length: 100 },
  active: { type: 'boolean', label: '‹Active›' },
  kind: {
    type: 'choice',
    label: '‹Kind›',
    required: true,
    choices: [
      { value: 'a', display_name: '‹Alpha›' },
      { value: 'b', display_name: '‹Beta›' },
    ],
  },
  tags: {
    type: 'field',
    label: '‹Tags›',
    multiple: true,
    choices: [
      { value: 1, display_name: '‹One›' },
      { value: 2, display_name: '‹Two›' },
    ],
  },
  city: { type: 'field', label: '‹City›', choices: [] },
  city2: { type: 'field', label: '‹Other city›', choices: [] },
  notes: { type: 'lines', label: '‹Notes›' },
  qty: { type: 'integer', label: '‹Quantity›', min_value: 1, max_value: 9 },
  price: { type: 'decimal', label: '‹Price›', max_digits: 10, decimal_places: 2 },
  day: { type: 'date', label: '‹Day›' },
  at: { type: 'datetime', label: '‹At›' },
  opens: { type: 'string', label: '‹Opens›', input_type: 'time', max_length: 5 },
  period: { type: 'string', label: '‹Period›', input_type: 'year-month', max_length: 7 },
  secret: { type: 'string', label: '‹Secret›', input_type: 'password', max_length: 40 },
  logo: {
    type: 'image upload',
    label: '‹Logo›',
    accept: 'image/*',
    max_size: 2 * 1024 * 1024,
    clearable: true,
  },
  hours: { type: 'opening_hours', label: '‹Opening hours›' },
  hidden_field: { type: 'string', label: '‹Fixed value›', max_length: 10 },
};

const METADATA: FmcFormMetadata = {
  actions: { POST: FIELDS, PUT: FIELDS },
  form_groups: [
    { key: 'main', label: '‹General›', fields: ['name', 'email', 'active', 'kind', 'tags'] },
    { key: 'place', label: '‹Place›', fields: ['city', 'city2'] },
  ],
};

const CELLS: Record<string, FmcFormCell> = {
  notes: { span: 12 },
  price: { placeholder: '‹0.00›' },
  hidden_field: { hidden: true },
};

const DEPENDENCIES: FmcFieldDependency[] = [
  {
    field: 'city',
    dependsOn: ['kind'],
    source: (values) => (values['kind'] ? { path: 'cities/' } : null),
    map: (row) => ({ value: row.id, label: row.name }),
    waitingHint: '‹Choose a kind first›',
  },
  {
    field: 'city2',
    dependsOn: ['kind'],
    source: (values) => (values['kind'] ? { path: 'towns/' } : null),
    map: (row) => ({ value: row.id, label: row.name }),
  },
];

@Component({
  imports: [FmcMetaForm, FmcFormSection, FmcConflicts],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-meta-form
      path="clients/"
      [recordId]="recordId()"
      [record]="record()"
      [cells]="cells"
      [dependencies]="dependencies"
      [groupNotes]="notes"
      [lockedFields]="locked"
    >
      <ng-template fmcFormSection="place" let-form><p>‹Own content of the page›</p></ng-template>
      <ng-template fmcConflicts let-conflicts="conflicts">
        <ul>
          @for (c of conflicts; track $index) {
            <li>{{ c.client }}</li>
          }
        </ul>
      </ng-template>
    </fmc-meta-form>
  `,
})
class MetaHost {
  readonly recordId = input<number | null>(null);
  readonly record = input<Record<string, unknown> | null>(null);
  protected readonly cells = CELLS;
  protected readonly dependencies = DEPENDENCIES;
  protected readonly notes = { place: '‹Used on invoices›' };
  protected readonly locked = ['email'];
}

const RECORD = {
  id: 5,
  name: '‹Rossi›',
  secret_set: true,
  logo: '/media/logo.png',
};

const metaForm: Scenario = {
  component: 'FmcMetaForm',
  manualDeferBlocks: true,
  async run(ctx) {
    let fixture = await ctx.mount(MetaHost);
    await ctx.check('loading the metadata');
    ctx.http
      .expectOne({ method: 'OPTIONS', url: 'api/clients/' })
      .flush('boom', { status: 500, statusText: 'Server error' });
    await ctx.check('the metadata could not be loaded');
    fixture.destroy();

    fixture = await ctx.mount(MetaHost, { recordId: 5, record: RECORD });
    const root = fixture.nativeElement as HTMLElement;
    ctx.http.expectOne({ method: 'OPTIONS', url: 'api/clients/5/' }).flush(METADATA);
    await ctx.settle();
    const blocks = await fixture.getDeferBlocks();
    await blocks[0].render(DeferBlockState.Complete);
    await ctx.check('the form: every kind of field, sections, note, saved secret, file limit');
    await blocks[0].render(DeferBlockState.Error);
    await ctx.check('the opening hours could not be loaded');
    await blocks[0].render(DeferBlockState.Complete);

    // Cascading selects wait for the driving field, then load, then come back empty or fail
    const kind = must(root, '[id$="-kind"]');
    chooseOption(kind, optionLabels(kind)[1]);
    await ctx.wait(250);
    await ctx.check('cascading selects: loading the choices');
    ctx.http
      .expectOne((r) => r.url === 'api/cities/')
      .flush('boom', { status: 500, statusText: 'Server error' });
    ctx.http.expectOne((r) => r.url === 'api/towns/').flush({ count: 0, results: [] });
    await ctx.check('cascading selects: the choices could not be loaded; no choices');

    typeInto(must<HTMLInputElement>(root, '[id$="-name"]'), '');
    must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
    await ctx.check('submit with the form not valid');

    typeInto(must<HTMLInputElement>(root, '[id$="-name"]'), '‹Rossi SRL›');
    must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
    await ctx.check('saving');
    ctx.http.expectOne({ method: 'PATCH', url: 'api/clients/5/' }).flush(
      {
        name: ['‹Already exists›'],
        hidden_field: ['‹Not valid›'],
        detail: '‹Not allowed›',
      },
      { status: 400, statusText: 'Bad request' },
    );
    await ctx.check('the server refused some fields (400), with a message of its own');

    // Only refused fields: the form writes the general message itself
    must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
    await ctx.settle();
    ctx.http
      .expectOne({ method: 'PATCH', url: 'api/clients/5/' })
      .flush({ name: ['‹Already exists›'] }, { status: 400, statusText: 'Bad request' });
    await ctx.check('the server refused only fields (400)');

    must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
    await ctx.settle();
    ctx.http
      .expectOne({ method: 'PATCH', url: 'api/clients/5/' })
      .flush(
        { detail: '‹Overlaps another client›', conflicts: [{ client: '‹Bianchi›' }] },
        { status: 409, statusText: 'Conflict' },
      );
    await ctx.settle();
    must(root, 'fmc-confirm-dialog dialog[open] .fmc-confirm-dialog-confirm');
    await ctx.check('confirmation required (409), with the conflicts');
    must<HTMLButtonElement>(root, '.fmc-confirm-dialog-confirm').click();
    await ctx.check('confirmed, saving again');
    ctx.http
      .expectOne({ method: 'PATCH', url: 'api/clients/5/' })
      .flush('boom', { status: 500, statusText: 'Server error' });
    await ctx.check('the server failed (500)');

    must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
    await ctx.settle();
    ctx.http
      .expectOne({ method: 'PATCH', url: 'api/clients/5/' })
      .flush({}, { status: 409, statusText: 'Conflict' });
    await ctx.check('confirmation required (409) without a detail from the server');
    must<HTMLButtonElement>(root, '.fmc-confirm-dialog-confirm').click();
    await ctx.settle();
    ctx.http.expectOne({ method: 'PATCH', url: 'api/clients/5/' }).flush({ id: 5 });
    await ctx.check('saved: the message at the head and the toast (U10)');
    fixture.destroy();

    // A label of the host for the submit button, with no suggestion of its own
    const own = await ctx.mount(FmcMetaForm, { metadata: {}, submitLabel: '‹Send›' });
    await ctx.check('a submit button with the label of the host');
    own.destroy();

    await rows(ctx);
  },
};

/** U33: the rows of a nested serializer, added, removed and refused. */
async function rows(ctx: ScenarioContext): Promise<void> {
  const fixture = await ctx.mount(RowsHost);
  const root = fixture.nativeElement as HTMLElement;
  await ctx.check('a list of rows, with the buttons of each');
  must<HTMLButtonElement>(root, '.fmc-meta-row-add').click();
  await ctx.check('a row added');
  must<HTMLButtonElement>(root, '.fmc-meta-row-remove').click();
  await ctx.check('a row removed');

  must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
  await ctx.settle();
  ctx.http.expectOne({ method: 'PATCH', url: 'api/contracts/3/' }).flush(
    {
      contacts: [{ email: ['‹Already used›'], id: ['‹Unknown row›'] }],
    },
    { status: 400, statusText: 'Bad request' },
  );
  await ctx.check('a field of a row refused (400), and what has no field in the general message');

  chooseFiles(must<HTMLInputElement>(root, 'input[type=file]'), new File(['x'], '‹scan.txt›'));
  must<HTMLButtonElement>(root, '.fmc-meta-row-remove').click();
  await ctx.settle();
  must<HTMLButtonElement>(root, '.fmc-meta-submit').click();
  await ctx.check('a list emptied together with a file: nothing is sent');
  fixture.destroy();

  const stale = await ctx.mount(RowsHost);
  const page = stale.nativeElement as HTMLElement;
  // The saved row goes (its marked address is not a valid email), an empty one is sent
  must<HTMLButtonElement>(page, '.fmc-meta-row-add').click();
  await ctx.settle();
  must<HTMLButtonElement>(page, '.fmc-meta-row-remove').click();
  await ctx.settle();
  must<HTMLButtonElement>(page, '.fmc-meta-submit').click();
  await ctx.settle();
  ctx.http.expectOne({ method: 'PATCH', url: 'api/contracts/3/' }).flush({ id: 3 });
  await ctx.check('saved without the new rows in the answer: the list asks for a reload');
  stale.destroy();

  // Rows drawn by the page, the only ones that can move
  const own = await ctx.mount(MovingRowsHost);
  const moving = own.nativeElement as HTMLElement;
  must<HTMLButtonElement>(moving, '.own-move').click();
  await ctx.check('a row moved');
}

const ROWS_METADATA: FmcFormMetadata = {
  actions: {
    POST: {
      scan: { type: 'file upload', label: '‹Scan›' },
      contacts: {
        type: 'field',
        label: '‹Contacts›',
        help_text: '‹Who gets it›',
        child: {
          type: 'nested object',
          children: {
            id: { type: 'integer', label: '‹Id›', read_only: true },
            email: { type: 'email', label: '‹Email›' },
          },
        },
      },
    },
  },
};

@Component({
  imports: [FmcMetaForm],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<fmc-meta-form path="contracts/" [metadata]="metadata" [record]="record" />',
})
class RowsHost {
  protected readonly metadata = ROWS_METADATA;
  protected readonly record = { id: 3, contacts: [{ id: 31, email: '‹a@x.it›' }] };
}

@Component({
  imports: [FmcMetaForm, FmcFormRows, FmcTip],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-meta-form path="contracts/" [metadata]="metadata" [record]="record">
      <ng-template fmcFormRows="contacts" let-rows let-move="move">
        <button type="button" class="own-move" fmcTip="‹Moves it down›" (click)="move(0, 1)">
          ‹Move›
        </button>
      </ng-template>
    </fmc-meta-form>
  `,
})
class MovingRowsHost {
  protected readonly metadata = ROWS_METADATA;
  protected readonly record = {
    id: 3,
    contacts: [
      { id: 31, email: '‹a@x.it›' },
      { id: 32, email: '‹b@x.it›' },
    ],
  };
}

export const metaFormScenarios: readonly Scenario[] = [metaForm];

/** The form loads the opening hours field with `@defer`. */
export const metaFormCoveredBy: Readonly<Record<string, string>> = {
  FmcMetaHoursField: 'FmcMetaForm',
};
