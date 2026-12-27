import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  FMC_LOGIN_FIELD,
  FmcAuthApi,
  FmcForcedPasswordChange,
  FmcPasswordChecklist,
  fmcPasswordRules,
  type FmcPasswordRule,
} from '@fmc/ui/auth';
import { FmcCopyValue } from '@fmc/ui/clipboard';
import { FmcCrudPage } from '@fmc/ui/crud';
import { FmcChart, FmcStatCard } from '@fmc/ui/dashboard';
import {
  FmcConfirmDialog,
  FmcFormDialog,
  FmcUnsavedChanges,
  FmcUnsavedChangesDialog,
} from '@fmc/ui/dialog';
import { FmcMessage, FmcToastService, FmcToast } from '@fmc/ui/feedback';
import { formatDuration, formatHours, parseDuration } from '@fmc/ui/format';
import { FmcCrudApi } from '@fmc/ui/http';
import { FmcFormRows, FmcFormSection, FmcMetaForm } from '@fmc/ui/meta-form';
import { FmcPaginator } from '@fmc/ui/paginator';
import { FmcPeriodPicker } from '@fmc/ui/period';
import type { FmcPeriodChoice, FmcPeriodValue } from '@fmc/ui/period-memory';
import { FmcRecordStamp } from '@fmc/ui/record';
import { FmcSegmented, type FmcSegmentedOption } from '@fmc/ui/segmented';
import { FmcTab, FmcTabGroup, FmcTabLink, FmcTabs, FmcTabsPanel } from '@fmc/ui/tabs';
import { FmcCell, FmcDataTable, FmcLeadingCell, FmcRowDetail, type FmcColumn } from '@fmc/ui/table';
import { FmcFloatingPanel, FmcTip } from '@fmc/ui/tooltip';
import {
  FmcAddressField,
  FmcAmountField,
  FmcAutocompleteField,
  FmcCheckboxField,
  FmcCheckboxGroupField,
  FmcDateField,
  FmcDateRangeField,
  type FmcDateRange,
  FmcFieldGroup,
  FmcFileField,
  FmcNumberField,
  FmcPasswordField,
  FmcSelectField,
  FmcTextField,
  FmcTextareaField,
  FmcTimeField,
  type FmcAddressSuggestion,
  type FmcOption,
} from '@fmc/ui/form';
import { FmcLogDetail, FmcLogsPage } from '@fmc/ui/log';
import { FmcOpeningHoursField, type FmcWeeklyHours } from '@fmc/ui/opening-hours';
import { FmcUsersPage } from '@fmc/ui/users';
import {
  ACTION_OPTIONS,
  BASIC_COLUMNS,
  CARDS_OPTIONS,
  CATALOG_AUTH_API,
  CRUD_DEFAULT_FILTER,
  CRUD_EMBEDDED,
  CRUD_EMPTY,
  CRUD_FILTERED,
  CURRENT_USER,
  CUSTOM_COLUMNS,
  CUSTOM_OPTIONS,
  EMBEDDED_FILTERS,
  EMPTY_OPTIONS,
  FILE_COLUMNS,
  FmcCatalogCrudApi,
  LOG_DELETION,
  LOG_REFUSAL,
  LOGS_CONFIG,
  META,
  META_CELLS,
  META_LOCKED,
  META_NOTES,
  META_RECORD,
  PLAN_CELLS,
  PLAN_META,
  PLAN_RECORD,
  ROWS_CELLS,
  ROWS_META,
  ROWS_PATH,
  ROWS_RECORD,
  MULTIPLE_OPTIONS,
  PLAIN_OPTIONS,
  ROWS,
  SAMPLE_IMAGE,
  SCROLL_OPTIONS,
  SELECT_OPTIONS,
  SINGLE_OPTIONS,
  STATE_COLUMNS,
  TEXT_COLUMNS,
  USERS_CONFIG,
  suggestAddresses,
  suggestOffline,
  type CatalogRow,
} from './catalog-data';

/**
 * Pagina-catalogo (S11): ogni componente del pacchetto in ogni stato, con i token del sito che la
 * mostra. Il progetto la monta in una piccola app di sola build (`catalog/`) e ne fa il prerender
 * in `design/preview/`, da aprire dal PC come file. Pagina per chi sviluppa, mai servita ai
 * visitatori: i testi sono in inglese senza traduzione. I componenti del sito pubblico (DaisyUI)
 * dipendono dal progetto e arrivano nello slot `[fmcCatalogSite]`.
 * Nel file statico non gira JavaScript: i grafici (canvas) restano vuoti, il resto è com'è.
 */

type FieldKind =
  | 'text'
  | 'email'
  | 'tel'
  | 'password'
  | 'number'
  | 'amount'
  | 'textarea'
  | 'date'
  | 'datetime'
  | 'time'
  | 'select'
  | 'checkbox'
  | 'group'
  | 'file'
  | 'image';

interface FieldState {
  name: string;
  filled?: boolean;
  required?: boolean;
  help?: string;
  error?: string;
  disabled?: boolean;
  readonly?: boolean;
}

// Valori di esempio; quello della password sono solo pallini da mostrare
const VALUES: Record<FieldKind, unknown> = {
  text: 'Mario Rossi',
  email: 'mario.rossi@example.com',
  tel: '+39 02 1234567',
  password: 'x'.repeat(12),
  number: 42,
  amount: 1234.5,
  textarea: 'A text on several lines,\nto show the long field.',
  date: '2026-12-09',
  datetime: '2026-12-09T10:30',
  time: '10:30',
  select: 2,
  checkbox: true,
  group: [1, 3],
  file: null,
  image: null,
};

const EMPTY: Record<FieldKind, unknown> = {
  ...(Object.fromEntries(Object.keys(VALUES).map((kind) => [kind, null])) as Record<
    FieldKind,
    unknown
  >),
  checkbox: false,
  group: [],
};

const day = (...intervals: [string, string][]) => ({
  all_day: false,
  intervals: intervals.map(([opens, closes]) => ({ opens, closes })),
});

/** Settimana di esempio del campo orari: i giorni non nominati sono chiusi. */
function hoursWeek(days: Record<string, unknown>): FmcWeeklyHours {
  return { ...days } as unknown as FmcWeeklyHours;
}

@Component({
  selector: 'fmc-catalog',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    FmcChart,
    FmcStatCard,
    FmcFormDialog,
    FmcMessage,
    FmcToast,
    FmcPaginator,
    FmcPeriodPicker,
    FmcRecordStamp,
    FmcCopyValue,
    FmcSegmented,
    FmcTab,
    FmcTabGroup,
    FmcTabLink,
    FmcTabs,
    FmcTabsPanel,
    FmcLogDetail,
    FmcLogsPage,
    FmcOpeningHoursField,
    FmcDataTable,
    FmcCell,
    FmcLeadingCell,
    FmcRowDetail,
    FmcAddressField,
    FmcAmountField,
    FmcAutocompleteField,
    FmcConfirmDialog,
    FmcMetaForm,
    FmcFormSection,
    FmcFormRows,
    NgTemplateOutlet,
    FmcCrudPage,
    FmcUsersPage,
    FmcForcedPasswordChange,
    FmcPasswordChecklist,
    FmcUnsavedChangesDialog,
    FmcCheckboxField,
    FmcCheckboxGroupField,
    FmcDateField,
    FmcDateRangeField,
    FmcFieldGroup,
    FmcFileField,
    FmcNumberField,
    FmcPasswordField,
    FmcSelectField,
    FmcTextField,
    FmcTextareaField,
    FmcTimeField,
    FmcFloatingPanel,
    FmcTip,
  ],
  // Accesso finto alle API: il form dai metadati e la pagina di gestione non fanno richieste vere
  // e il progetto che monta il catalogo non ha bisogno di `provideHttpClient`
  providers: [
    { provide: FmcCrudApi, useClass: FmcCatalogCrudApi },
    { provide: FmcAuthApi, useValue: CATALOG_AUTH_API },
    { provide: FMC_LOGIN_FIELD, useValue: 'username' },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Senza incapsulamento: lo stile deve raggiungere i componenti di esempio (es. la finestra)
  encapsulation: ViewEncapsulation.None,
  templateUrl: './catalog.html',
  styleUrl: './catalog.css',
})
export class FmcCatalog {
  protected readonly views: FmcSegmentedOption<string>[] = [
    { value: 'list', label: 'List', tip: 'Shows one row each.', icon: 'list-ul' },
    { value: 'calendar', label: 'Calendar', tip: 'Shows them on their days.', icon: 'calendar3' },
    { value: 'map', label: 'Map', tip: 'Shows them on a map.', disabledReason: 'No address yet.' },
  ];
  // Constants: a new object at each render would be a new value for the picker
  protected readonly periodModes: readonly FmcPeriodChoice[] = ['month', 'year', 'all'];
  protected readonly periodMonthsOnly: readonly FmcPeriodChoice[] = ['month'];
  protected readonly periodMonth: FmcPeriodValue = { mode: 'month', year: 2026, month: 12 };
  protected readonly periodYear: FmcPeriodValue = { mode: 'year', year: 2026, month: 12 };
  protected readonly periodAll: FmcPeriodValue = { mode: 'all', year: 2026, month: 12 };
  protected readonly periodLimits = { min: 2024, max: 2026 };
  protected readonly periodLimit: FmcPeriodValue = { mode: 'month', year: 2026, month: 12 };

  constructor() {
    // Un toast per gravità, senza scadenza: nel file statico restano visibili
    const toasts = inject(FmcToastService);
    toasts.clear();
    toasts.add({ severity: 'success', summary: 'Saved.', life: 0 });
    toasts.add({
      severity: 'info',
      summary: 'Information.',
      detail: 'With a detail.',
      life: 0,
    });
    toasts.add({ severity: 'warn', summary: 'Warning.', life: 0 });
    toasts.add({ severity: 'error', summary: 'Error.', life: 0 });
    this.cases.markAllAsTouched();
    this.grid.markAllAsTouched();
    this.search.controls.requiredTouched.markAsTouched();
  }

  protected readonly kinds: { kind: FieldKind; title: string }[] = [
    { kind: 'text', title: 'Short text' },
    { kind: 'email', title: 'Email' },
    { kind: 'tel', title: 'Phone' },
    { kind: 'password', title: 'Password' },
    { kind: 'number', title: 'Number' },
    { kind: 'amount', title: 'Amount' },
    { kind: 'textarea', title: 'Long text' },
    { kind: 'date', title: 'Date' },
    { kind: 'datetime', title: 'Date and time' },
    { kind: 'time', title: 'Time' },
    { kind: 'select', title: 'Select' },
    { kind: 'checkbox', title: 'Checkbox' },
    { kind: 'group', title: 'Checkbox group' },
    { kind: 'file', title: 'File' },
    { kind: 'image', title: 'Image' },
  ];

  protected readonly states: FieldState[] = [
    { name: 'Normal' },
    { name: 'Filled', filled: true },
    { name: 'Required, with help', required: true, help: 'Help text below the field.' },
    { name: 'Error', filled: true, error: 'Field error message.' },
    { name: 'Disabled', filled: true, disabled: true },
    { name: 'Read-only', filled: true, readonly: true },
  ];

  protected readonly options = [
    { value: 1, label: 'First choice' },
    { value: 2, label: 'Second choice' },
    { value: 3, label: 'Third choice' },
  ];

  /** An option far longer than its field: cut in the closed field, whole in the list (U39). */
  protected readonly longOptions = [
    ...this.options,
    {
      value: 4,
      label:
        'Ordinary and extraordinary maintenance of the heating, ventilation and air ' +
        'conditioning plants, with the air handling units and the chillers on the roof',
    },
  ];

  protected readonly rows = [
    { name: 'Alpha S.r.l.', city: 'Milano', status: 'Active', hours: 12.5 },
    { name: 'Beta S.p.A.', city: 'Monza', status: 'Suspended', hours: 3 },
    { name: 'Gamma S.n.c.', city: 'Varese', status: 'Active', hours: 27.25 },
  ];

  /** Pagine finte per le schede di navigazione: l'attiva si tiene qui, senza router. */
  protected readonly tabVariants = ['lift', 'menu'] as const;
  protected readonly tabPages = [
    { id: 'summary', label: 'Summary' },
    { id: 'contracts', label: 'Contracts' },
    { id: 'hours', label: 'Hours' },
    { id: 'quotes', label: 'Quotes' },
    { id: 'documents', label: 'Documents' },
    { id: 'contacts', label: 'Contacts' },
    { id: 'history', label: 'History' },
  ];
  protected readonly tabPage = signal('summary');

  protected pickTabPage(event: Event, id: string): void {
    event.preventDefault();
    this.tabPage.set(id);
  }

  protected readonly panelOpen = signal(false);

  // Written here, not read from the API: the static page must have them at once
  protected readonly passwordRules: readonly FmcPasswordRule[] = [
    ...fmcPasswordRules(),
    { key: 'common', label: 'Not a commonly used password', test: () => true, unchecked: true },
  ];

  protected readonly logsConfig = LOGS_CONFIG;
  protected readonly logDeletion = LOG_DELETION;
  protected readonly logRefusal = LOG_REFUSAL;
  protected readonly logDetail = {
    action: 'update',
    info: 'Alpha S.r.l.',
    changes: [
      { field: 'city', label: 'City', old: 'Como', new: 'Milano' },
      { field: 'phone', label: 'Phone', old: null, new: '+39 02 1234567' },
      // A foreign key with the names of the records, one of them deleted since
      {
        field: 'manager',
        label: 'Manager',
        old: 3,
        new: 12,
        old_display: 'm.rossi',
        new_display: '#12',
      },
      { field: 'tax_code', label: 'Tax code', old: '[REDACTED]', new: '[REDACTED]' },
    ],
  };

  /**
   * Casi nuovi dei campi, con i validatori veri: tutti toccati, così ogni campo mostra l'errore
   * che sceglie da sé (anche nel prerender statico).
   */
  protected readonly cases = new FormGroup({
    message: new FormControl(''),
    copy: new FormControl(false),
    name: new FormControl('', Validators.required),
    email: new FormControl('mario.rossi@', Validators.email),
    short: new FormControl('Too short', Validators.minLength(20)),
    quantity: new FormControl<number | null>(12, Validators.max(9)),
    day: new FormControl<string | null>('2025-12-31'),
    // Amounts: the decimal string of the API, zero, a unit, and the values that are not taken
    amountApi: new FormControl<number | string | null>('1234567.50'),
    amountZero: new FormControl<number | null>(0),
    amountHours: new FormControl<number | null>(12.5),
    amountWhole: new FormControl<number | null>(1500),
    amountOver: new FormControl<number | null>(1234.5),
    amountDecimals: new FormControl<number | null>(14.884),
    amountText: new FormControl<string | null>('12,34,5'),
    kind: new FormControl<number | null>(null, Validators.required),
    terms: new FormControl(false, Validators.requiredTrue),
    document: new FormControl<File | null>(null, Validators.required),
    logo: new FormControl<File | null>(null),
    photo: new FormControl<File | null>(null),
    photoClearable: new FormControl<File | '' | null>(null),
    photoRemoved: new FormControl<File | '' | null>(''),
    groupPhone: new FormControl('+39 02 1234567'),
    groupEmail: new FormControl('info@example.com'),
    groupStreet: new FormControl('Via Roma 1'),
    groupCity: new FormControl('Milano'),
    noDefault: new FormControl<number | null>(null),
    optionalDefault: new FormControl<number | null>(2),
    requiredDefault: new FormControl<number | null>(2),
    longLabel: new FormControl<number | null>(4),
    hoursEmpty: new FormControl<FmcWeeklyHours | null>(null),
    hoursFilled: new FormControl<FmcWeeklyHours | null>(
      hoursWeek({
        monday: day(['09:00', '13:00'], ['14:00', '18:00']),
        friday: day(['09:00', '13:00']),
      }),
    ),
    hoursAllDay: new FormControl<FmcWeeklyHours | null>(
      hoursWeek({
        monday: { all_day: true, intervals: [] },
        sunday: { all_day: true, intervals: [] },
      }),
    ),
    hoursMidnight: new FormControl<FmcWeeklyHours | null>(
      hoursWeek({ friday: day(['20:00', '02:00']), saturday: day(['20:00', '03:00']) }),
    ),
    hoursLocalError: new FormControl<FmcWeeklyHours | null>(
      hoursWeek({
        monday: day(['09:00', '09:00']),
        tuesday: day(['09:00', '13:00'], ['12:00', '18:00']),
      }),
    ),
    hoursServerError: new FormControl<FmcWeeklyHours | null>(
      hoursWeek({
        tuesday: day(['09:00', '13:00'], ['14:00', '18:00']),
        friday: day(['09:00', '18:00']),
      }),
    ),
    hoursNoCopy: new FormControl<FmcWeeklyHours | null>(
      hoursWeek({
        monday: day(['09:00', '13:00'], ['14:00', '18:00']),
        friday: day(['09:00', '13:00']),
      }),
    ),
    hoursDisabled: new FormControl<FmcWeeklyHours | null>({
      value: hoursWeek({ monday: day(['09:00', '18:00']) }),
      disabled: true,
    }),
    hoursReadonly: new FormControl<FmcWeeklyHours | null>(
      hoursWeek({
        monday: day(['09:00', '13:00'], ['14:00', '18:00']),
        sunday: { all_day: true, intervals: [] },
      }),
    ),
    year: new FormControl<number | null>(new Date().getFullYear()),
    yearMonth: new FormControl<string | null>('2026-03'),
    month: new FormControl<number | null>(12),
    yearMonthSaved: new FormControl<string | null>('2019-05'),
    yearMonthEmpty: new FormControl<string | null>(null, Validators.required),
    at: new FormControl<string | null>('2026-12-09T10:30'),
    atDayOnly: new FormControl<string | null>('2026-12-09'),
    atEmpty: new FormControl<string | null>(null, Validators.required),
    periodEmpty: new FormControl<FmcDateRange | null>(null),
    period: new FormControl<FmcDateRange | null>({ from: '2026-12-01', to: '2026-12-31' }),
    periodOpen: new FormControl<FmcDateRange | null>({ from: '2026-12-09T08:00', to: null }),
    periodWrong: new FormControl<FmcDateRange | null>({ from: '2026-12-31', to: '2026-12-01' }),
    periodRequired: new FormControl<FmcDateRange | null>({ from: '2026-12-01', to: null }),
    periodHalf: new FormControl<FmcDateRange | null>({ from: '2026-12-09', to: null }),
    periodDisabled: new FormControl<FmcDateRange | null>({
      value: { from: '2026-12-01', to: '2026-12-31' },
      disabled: true,
    }),
  });

  /** Grid and errors (U34, U37, U38): the required fields are touched, so they show their error. */
  protected readonly grid = new FormGroup({
    description: new FormControl('Yearly maintenance'),
    start: new FormControl('2026-01-01'),
    renews: new FormControl(true),
    amount: new FormControl<number | null>(1234.5),
    name: new FormControl('', Validators.required),
    secret: new FormControl('', Validators.required),
    terms: new FormControl(false, Validators.requiredTrue),
    channels: new FormControl<number[]>([], Validators.required),
    contract: new FormControl<File | null>(null, Validators.required),
    fee: new FormControl<number | null>(null, Validators.required),
  });
  protected readonly gridRows = [1, 2];

  /**
   * Aiuti di esempio per i casi del testo d'aiuto: sotto il campo fino a FMC_FIELD_HELP_MAX_LENGTH
   * caratteri (40), oltre nel fumetto del pallino «?».
   */
  protected readonly helpTexts = {
    short: 'At least 20 characters',
    forty: 'This help text has exactly 40 characters',
    fortyOne: 'This help text has exactly 41 characters.',
    long:
      'Write the full address of the main office: street, number, postal code and city, as it ' +
      'appears in the company register. Example: Via Alessandro Manzoni 123/B, 20121 Milano. ' +
      'Documents are sent to this address, so check it twice before saving.',
    unbroken:
      'Copy it from https://www.example.com/a/very/long/address/without/any/space/that/must/' +
      'stay/readable/and/inside/the/screen/even/on/a/small/phone/in/a/narrow/window',
  };

  /** Errori del server di esempio per il campo orari: sul secondo intervallo e su un giorno. */
  protected readonly hoursServerErrors = {
    tuesday: { '1': ['The second interval is not accepted.'] },
    friday: ['This day cannot be saved.'],
  };

  /** Immagine già salvata di esempio, scritta nella pagina: il file statico non carica altro. */
  protected readonly savedImage = SAMPLE_IMAGE;

  // ── Tabella (@fmc/ui/table): dati finti e configurazioni in catalog-data.ts ─────────────────
  protected readonly sample = ROWS;
  protected readonly noRows: CatalogRow[] = [];
  protected readonly textColumns = TEXT_COLUMNS;
  protected readonly stateColumns = STATE_COLUMNS;
  protected readonly fileColumns = FILE_COLUMNS;
  protected readonly basicColumns = BASIC_COLUMNS;
  protected readonly customColumns = CUSTOM_COLUMNS;
  protected readonly actionOptions = ACTION_OPTIONS;
  protected readonly singleOptions = SINGLE_OPTIONS;
  protected readonly multipleOptions = MULTIPLE_OPTIONS;
  protected readonly selectOptions = SELECT_OPTIONS;
  protected readonly emptyOptions = EMPTY_OPTIONS;
  protected readonly plainOptions = PLAIN_OPTIONS;
  protected readonly customOptions = CUSTOM_OPTIONS;
  protected readonly cardsOptions = CARDS_OPTIONS;
  protected readonly scrollOptions = SCROLL_OPTIONS;
  /** Le tre intestazioni `sortable`: crescente, decrescente e nessun ordinamento. */
  protected readonly sortStates = [
    { title: 'Ascending', ordering: 'name' },
    { title: 'Descending', ordering: '-name' },
    { title: 'Not sorted', ordering: '' },
  ];
  protected readonly sortRows = ROWS.slice(0, 2);
  protected readonly sortColumns: FmcColumn<CatalogRow>[] = [
    { key: 'name', label: 'Customer', sortable: true },
    { key: 'city', label: 'City' },
  ];
  /** Quante righe ha scelto chi prova la tabella con la selezione (nel file statico, zero). */
  protected readonly selected = signal(0);

  // ── Campi con ricerca ────────────────────────────────────────────────────────────────────
  protected readonly searchOptions: FmcOption<number>[] = [
    { value: 1, label: 'Studio Bianchi' },
    { value: 2, label: 'Studio Verdi' },
    { value: 3, label: 'Studio Neri' },
    { value: 4, label: 'Studio Gialli (not available)', disabled: true },
  ];
  protected readonly manyOptions: FmcOption<number>[] = [
    'Alpha',
    'Beta',
    'Gamma',
    'Delta',
    'Epsilon',
    'Zeta',
    'Eta',
    'Theta',
  ].map((label, index) => ({ value: index + 1, label: `Studio ${label}` }));
  protected readonly search = new FormGroup({
    empty: new FormControl<number | null>(null),
    filled: new FormControl<number | null>(2),
    required: new FormControl<number | null>(null),
    requiredTouched: new FormControl<number | null>(null, Validators.required),
    server: new FormControl<number | null>(3),
    disabled: new FormControl<number | null>({ value: 2, disabled: true }),
    readonly: new FormControl<number | null>(2),
    disabledOption: new FormControl<number | null>(null),
    many: new FormControl<number | null>(null),
    narrow: new FormControl<number | null>(2),
    addressEmpty: new FormControl(''),
    addressSuggest: new FormControl('Via Ro'),
    addressOffline: new FormControl('Via Ro'),
    addressDisabled: new FormControl({ value: 'Via Roma 10', disabled: true }),
    addressNarrow: new FormControl('Via Ro'),
  });
  protected readonly suggestAddresses = suggestAddresses;
  protected readonly suggestOffline = suggestOffline;
  /** L'indirizzo scelto da chi prova il campo: il campo non cambia il proprio valore, lo fa chi lo ospita. */
  protected readonly pickedAddress = signal('');

  protected pickAddress(address: FmcAddressSuggestion): void {
    this.pickedAddress.set(address.label);
  }

  // ── Form dai metadati e pagina di gestione ───────────────────────────────────────────────
  protected readonly meta = META;
  protected readonly metaRecord = META_RECORD;
  protected readonly stampedRecord = META_RECORD;
  protected readonly stampedById = { created_by: 3, created_at: '2026-03-05T10:30:00' };
  protected readonly metaCells = META_CELLS;
  protected readonly metaNotes = META_NOTES;
  protected readonly metaLocked = META_LOCKED;
  protected readonly rowsPath = ROWS_PATH;
  protected readonly rowsMeta = ROWS_META;
  protected readonly rowsRecord = ROWS_RECORD;
  protected readonly rowsCells = ROWS_CELLS;
  protected readonly planMeta = PLAN_META;
  protected readonly planRecord = PLAN_RECORD;
  protected readonly planCells = PLAN_CELLS;
  /** Il corpo che il form avrebbe inviato: senza `path` non parte nessuna richiesta, `saved` lo emette. */
  protected readonly metaBody = signal('');
  protected readonly crudFiltered = CRUD_FILTERED;
  protected readonly crudDefault = CRUD_DEFAULT_FILTER;
  protected readonly crudEmpty = CRUD_EMPTY;
  protected readonly crudEmbedded = CRUD_EMBEDDED;
  protected readonly embeddedFilters = EMBEDDED_FILTERS;

  protected readonly currentUser = CURRENT_USER;
  protected readonly usersConfig = USERS_CONFIG;
  private readonly changes = inject(FmcUnsavedChanges);

  // Opens the question as the guard of a dirty page would; nobody really leaves here
  protected askToLeave(): void {
    const stop = this.changes.track(() => true);
    void Promise.resolve(this.changes.confirmLeave()).finally(stop);
  }

  protected metaSaved(body: unknown): void {
    this.metaBody.set(JSON.stringify(body, null, 2));
  }

  // ── Grafico a barre orizzontali e durate ─────────────────────────────────────────────────
  protected readonly barLabels = ROWS.map((row) => row.name);
  protected readonly barSeries = [{ label: 'Hours', data: ROWS.map((row) => row.hours) }];
  protected readonly barHeight = `${ROWS.length * 44 + 90}px`;
  protected readonly longLabels = [
    'Tanker truck with high pressure pump, 12 cubic metres',
    'Small van for the old town centre',
  ];
  protected readonly longSeries = [{ label: 'Hours', data: [42, 17] }];
  /** Ore decimali in `HH:MM`, per i valori del grafico. */
  protected readonly hoursText = formatHours;
  protected readonly durations = [
    { call: 'formatDuration(90)', result: formatDuration(90) },
    { call: 'formatDuration(7230)', result: formatDuration(7230) },
    { call: 'formatDuration(-180)', result: formatDuration(-180) },
    { call: 'formatDuration(NaN)', result: JSON.stringify(formatDuration(NaN)) },
    { call: 'formatHours(1.75)', result: formatHours(1.75) },
    { call: 'formatHours(12.5)', result: formatHours(12.5) },
    { call: "parseDuration('01:30')", result: String(parseDuration('01:30')) },
    { call: "parseDuration('1 02:03:00')", result: String(parseDuration('1 02:03:00')) },
    { call: "parseDuration('abc')", result: String(parseDuration('abc')) },
  ];

  // Sempre lo stesso oggetto per lo stesso campo: un array nuovo a ogni controllo farebbe ripartire
  // ngModel all'infinito e il prerender non finirebbe mai
  protected value(kind: FieldKind, state: FieldState): unknown {
    return state.filled ? VALUES[kind] : EMPTY[kind];
  }

  // Esempio statico: la finestra di esempio (inline) resta aperta
  protected ignore(): void {
    /* niente da fare */
  }
}
