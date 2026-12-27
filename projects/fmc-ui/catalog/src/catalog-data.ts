import { Injectable } from '@angular/core';
import type { FmcAuthApi } from '@fmc/ui/auth';
import type { FmcCrudConfig } from '@fmc/ui/crud';
import type { FmcAddressSuggestion } from '@fmc/ui/form';
import {
  FmcCrudApi,
  type FmcDownload,
  type FmcId,
  type FmcPage,
  type FmcQueryParams,
} from '@fmc/ui/http';
import type { FmcLogChoices, FmcLogDetailData, FmcLogRow, FmcLogsConfig } from '@fmc/ui/log';
import type { FmcFormCell, FmcFormMetadata } from '@fmc/ui/meta-form';
import type { FmcColumn, FmcTableOptions } from '@fmc/ui/table';
import type { FmcCurrentUser, FmcUserRow, FmcUsersConfig } from '@fmc/ui/users';
import { of, throwError, type Observable } from 'rxjs';

/**
 * Dati finti e configurazioni delle sezioni della tabella, del form dai metadati e della pagina di
 * gestione del catalogo (S11). Niente servizi veri: `FmcCatalogCrudApi` risponde subito con le righe
 * qui sotto, così la pagina di gestione si può provare anche nell'app (filtri, ordinamento, pagine,
 * apertura del form) senza rete. Pagina per chi sviluppa: testi in inglese, nomi inventati.
 */

/** Disegno d'esempio (indirizzo `data:`): il file statico non carica altro e non chiama nessun sito. */
export const SAMPLE_IMAGE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#ffc451"/><circle cx="80" cy="50" r="28" fill="#151515"/></svg>',
  );

export type CatalogStatus = 'active' | 'suspended' | 'closed';

export interface CatalogRow {
  id: number;
  name: string;
  city: string;
  code: string;
  team: { name: string };
  notes: string;
  hours: number;
  amount: number;
  start: string;
  stamp: string;
  month: string;
  active: boolean;
  status: CatalogStatus;
  status_display: string;
  level: string;
  level_display: string;
  icon: string;
  photo: string;
  site: string;
  invoice: string | null;
  documents: { id: number; title: string }[];
  tags: string[];
}

export const ROWS: readonly CatalogRow[] = [
  {
    id: 1,
    name: 'Alpha S.r.l.',
    city: 'Milano',
    code: 'AL-0001',
    team: { name: 'North' },
    notes: 'Gate code on the left.\nCall before arriving.',
    hours: 12.5,
    amount: 1250,
    start: '2026-03-14',
    stamp: '2026-03-14T09:30:00',
    month: '2026-03-01',
    active: true,
    status: 'active',
    status_display: 'Active',
    level: 'ok',
    level_display: 'Paid',
    icon: 'check-circle',
    photo: SAMPLE_IMAGE,
    site: 'https://www.example.com/alpha',
    invoice: 'invoice-0001.pdf',
    documents: [
      { id: 1, title: 'Contract' },
      { id: 2, title: 'Quote 2026' },
    ],
    tags: ['Monthly', 'Key holder'],
  },
  {
    id: 2,
    name: 'Beta S.p.A.',
    city: 'Monza',
    code: 'BE-0002',
    team: { name: 'North' },
    notes: 'Invoices go to the head office.',
    hours: 3,
    amount: 0,
    start: '2026-05-02',
    stamp: '2026-05-02T14:00:00',
    month: '2026-05-01',
    active: false,
    status: 'suspended',
    status_display: 'Suspended',
    level: 'late',
    level_display: 'Late',
    icon: 'exclamation-triangle',
    photo: '',
    site: '',
    invoice: null,
    documents: [{ id: 3, title: 'Contract' }],
    tags: [],
  },
  {
    id: 3,
    name: 'Gamma S.n.c.',
    city: 'Varese',
    code: 'GA-0003',
    team: { name: 'South' },
    notes: '',
    hours: 27.25,
    amount: 8400.5,
    start: '2026-07-21',
    stamp: '2026-07-21T07:45:00',
    month: '2026-07-01',
    active: false,
    status: 'closed',
    status_display: 'Closed',
    level: 'blocked',
    level_display: 'Blocked',
    icon: 'x-circle',
    photo: SAMPLE_IMAGE,
    site: 'https://www.example.com/gamma',
    invoice: 'invoice-0003.pdf',
    documents: [],
    tags: ['Seasonal'],
  },
  {
    id: 4,
    name: 'Delta & Figli',
    city: 'Como',
    code: 'DE-0004',
    team: { name: 'South' },
    notes: 'Visit on Mondays only.',
    hours: 8,
    amount: 640,
    start: '2026-09-09',
    stamp: '2026-09-09T16:15:00',
    month: '2026-09-01',
    active: true,
    status: 'active',
    status_display: 'Active',
    level: 'ok',
    level_display: 'Paid',
    icon: 'check-circle',
    photo: '',
    site: 'https://www.example.com/delta',
    invoice: 'invoice-0004.pdf',
    documents: [{ id: 4, title: 'Contract' }],
    tags: ['Monthly'],
  },
  {
    id: 5,
    name: 'Epsilon Condominio',
    city: 'Lecco',
    code: 'EP-0005',
    team: { name: 'North' },
    notes: '',
    hours: 1.5,
    amount: 95,
    start: '2026-11-30',
    stamp: '2026-11-30T11:00:00',
    month: '2026-11-01',
    active: true,
    status: 'suspended',
    status_display: 'Suspended',
    level: 'late',
    level_display: 'Late',
    icon: 'exclamation-triangle',
    photo: SAMPLE_IMAGE,
    site: '',
    invoice: null,
    documents: [],
    tags: [],
  },
];

const STATUS_VARIANTS = {
  active: 'success',
  suspended: 'warning',
  closed: 'neutral',
} as const;

const LEVEL_VARIANTS = { ok: 'success', late: 'warning', blocked: 'error' } as const;

/** Testo, numeri e importi: una colonna per tipo di testo, con `sub`, `mono`, `bold`, `suffix`, `preline`, `help`. */
export const TEXT_COLUMNS: FmcColumn<CatalogRow>[] = [
  { key: 'name', label: 'Customer', bold: true, sub: 'city' },
  { key: 'code', label: 'Code', mono: true },
  { key: 'team.name', label: 'Team' },
  { key: 'notes', label: 'Notes', preline: true, emptyLabel: 'No notes' },
  {
    key: 'hours',
    label: 'Hours',
    type: 'number',
    suffix: ' h',
    help: 'Hours worked this month.',
  },
  { key: 'amount', label: 'Amount', type: 'money', help: 'Total of the invoices of the month.' },
];

/** Date, mesi, vero/falso, stati, pallini e icone. */
export const STATE_COLUMNS: FmcColumn<CatalogRow>[] = [
  { key: 'name', label: 'Customer' },
  { key: 'start', label: 'Date', type: 'date' },
  { key: 'stamp', label: 'Date and time', type: 'datetime' },
  {
    key: 'stamp',
    label: 'Stacked',
    type: 'datetimestack',
    stateKey: 'status',
    states: STATUS_VARIANTS,
    labelKey: 'status_display',
  },
  { key: 'month', label: 'Month', type: 'month' },
  {
    key: 'active',
    label: 'Active',
    type: 'badge',
    falseLabel: 'Inactive',
    falseVariant: 'warning',
  },
  {
    key: 'status',
    label: 'Status',
    type: 'state',
    states: STATUS_VARIANTS,
    labelKey: 'status_display',
    // A mark under the badge, with the whole sentence in its bubble
    badgeNote: (row) =>
      row.status === 'suspended'
        ? {
            text: 'Letter outdated',
            icon: 'info-circle',
            tip: 'The data changed after the letter was sent.',
            below: true,
          }
        : null,
  },
  {
    key: 'level',
    label: 'Payments',
    type: 'dot',
    states: LEVEL_VARIANTS,
    labelKey: 'level_display',
  },
  { key: 'icon', label: 'Icon', type: 'icon', align: 'center' },
];

/** Immagini, collegamenti, scaricamenti (uno e più documenti) ed elenchi. */
export const FILE_COLUMNS: FmcColumn<CatalogRow>[] = [
  { key: 'name', label: 'Customer' },
  { key: 'photo', label: 'Photo', type: 'image' },
  { key: 'site', label: 'Website', type: 'link', linkLabel: 'Open site', emptyLabel: 'No site' },
  {
    key: 'invoice',
    label: 'Invoice',
    type: 'download',
    linkLabel: 'Invoice',
    linkIcon: 'file-pdf',
    emptyLabel: 'Not issued',
  },
  { key: 'documents', label: 'Documents', type: 'downloads', emptyLabel: 'No documents' },
  { key: 'tags', label: 'Tags', type: 'list', emptyLabel: 'No tags' },
];

export const BASIC_COLUMNS: FmcColumn<CatalogRow>[] = [
  { key: 'name', label: 'Customer', bold: true },
  { key: 'city', label: 'City' },
  {
    key: 'status',
    label: 'Status',
    type: 'state',
    states: STATUS_VARIANTS,
    labelKey: 'status_display',
  },
];

const rowName = (row: CatalogRow) => row.name;

/** Modifica ed elimina, e le azioni di riga: una normale, una disabilitata con il motivo nel suggerimento, una con il motivo scritto e una nascosta. */
export const ACTION_OPTIONS: FmcTableOptions<CatalogRow> = {
  label: 'Customers with actions',
  rowName,
  canEdit: true,
  canDelete: true,
  rowActions: [
    {
      key: 'mail',
      label: 'Send a reminder',
      tip: (row) => `Writes to ${row.name} that a payment is due.`,
      icon: 'envelope',
      variant: 'primary',
    },
    {
      key: 'suspend',
      label: 'Suspend',
      tip: 'Stops the supplies to this customer until you restart them.',
      icon: 'pause-circle',
      variant: 'warning',
      disabledReason: (row) => (row.status === 'suspended' ? 'Already suspended.' : null),
    },
    {
      key: 'invoice',
      label: 'Create the invoice',
      tip: 'Makes an invoice with the amount of this row.',
      icon: 'receipt',
      reasonDisplay: 'text',
      disabledReason: (row) => (row.amount === 0 ? 'Nothing to invoice.' : null),
    },
    {
      key: 'archive',
      label: 'Archive',
      tip: 'Moves the customer out of the list of those you work with.',
      icon: 'archive',
      visible: (row) => row.status !== 'active',
    },
  ],
};

export const SINGLE_OPTIONS: FmcTableOptions<CatalogRow> = {
  label: 'Customers, one row open at a time',
  rowName,
  expandable: true,
  expandableWhen: (row) => !!row.notes,
  expandMode: 'single',
};

export const MULTIPLE_OPTIONS: FmcTableOptions<CatalogRow> = {
  ...SINGLE_OPTIONS,
  label: 'Customers, several rows open',
  expandMode: 'multiple',
};

export const SELECT_OPTIONS: FmcTableOptions<CatalogRow> = {
  label: 'Customers with selection',
  rowName,
  selectable: true,
  // Un cliente chiuso non si sceglie: niente casella e fuori da «seleziona tutte»
  selectableRow: (row) => row.status !== 'closed',
};

export const EMPTY_OPTIONS: FmcTableOptions<CatalogRow> = {
  label: 'No customers',
  emptyText: 'No customers match the search.',
};

export const PLAIN_OPTIONS: FmcTableOptions<CatalogRow> = { label: 'Customers', rowName };

/** `fmcCell`, `fmcLeadingCell` e `rowClass` (riga barrata per un cliente chiuso). */
export const CUSTOM_OPTIONS: FmcTableOptions<CatalogRow> = {
  label: 'Customers with custom cells',
  rowName,
  leadingLabel: 'Priority',
  rowClass: (row) => (row.status === 'closed' ? 'fmc-catalog-struck' : null),
};

export const CUSTOM_COLUMNS: FmcColumn<CatalogRow>[] = [
  { key: 'name', label: 'Customer', bold: true },
  { key: 'status', label: 'Status' },
  { key: 'hours', label: 'Hours', type: 'number', suffix: ' h' },
];

export const CARDS_OPTIONS: FmcTableOptions<CatalogRow> = {
  label: 'Customers as cards on a phone',
  rowName,
  mobile: 'cards',
  canEdit: true,
};

export const SCROLL_OPTIONS: FmcTableOptions<CatalogRow> = {
  label: 'Customers, scrolling on a phone',
  rowName,
  mobile: 'scroll',
  canEdit: true,
};

// ── Ricerca: indirizzi finti ───────────────────────────────────────────────────

export const ADDRESS_SUGGESTIONS: readonly FmcAddressSuggestion[] = [
  {
    label: 'Via Roma 10, 20100 Milano (Milano)',
    street: 'Via Roma',
    street_number: '10',
    city: 'Milano',
    postal_code: '20100',
    province_name: 'Milano',
  },
  {
    label: 'Via Roma, 22100 Como (Como)',
    street: 'Via Roma',
    street_number: '',
    city: 'Como',
    postal_code: '22100',
    province_name: 'Como',
  },
];

/** `suggest` che risponde subito con due indirizzi finti: nessuna richiesta di rete. */
export const suggestAddresses = (): Observable<readonly FmcAddressSuggestion[]> =>
  of(ADDRESS_SUGGESTIONS);

/** `suggest` che dà errore: il campo resta scrivibile e mostra l'avviso. */
export const suggestOffline = (): Observable<readonly FmcAddressSuggestion[]> =>
  throwError(() => new Error('The service is offline.'));

// ── Form dai metadati ──────────────────────────────────────────────────────────

/** Metadati `OPTIONS` finti, con la forma di fmc-django: tre gruppi (`form_groups`) e campi di vari tipi. */
export const META: FmcFormMetadata = {
  form_groups: [
    {
      key: 'identity',
      label: 'Identity',
      fields: ['name', 'code', 'kind', 'administrator_id', 'services', 'logo'],
    },
    {
      key: 'place',
      label: 'Address',
      fields: ['street', 'street_number', 'city', 'postal_code', 'province_name'],
    },
    {
      key: 'contact',
      label: 'Contacts and billing',
      fields: [
        'phone',
        'email',
        'website',
        'send_invoice',
        'invoice_email',
        'since',
        'next_visit',
        'visit_time',
        'visits_per_year',
        'price',
        'notes',
        'mail_password',
        'internal_code',
      ],
    },
  ],
  actions: {
    POST: {
      name: {
        type: 'string',
        label: 'Company name',
        required: true,
        max_length: 80,
        tooltip: 'The name on the contract, not the trade name.',
      },
      code: { type: 'string', label: 'Code', max_length: 12, help_text: 'Like AL-0001.' },
      kind: {
        type: 'choice',
        label: 'Kind',
        required: true,
        choices: [
          { value: 'condo', display_name: 'Condominium' },
          { value: 'company', display_name: 'Company' },
          { value: 'private', display_name: 'Private' },
        ],
      },
      administrator_id: {
        type: 'field',
        label: 'Administrator',
        choices: [
          { value: 1, display_name: 'Studio Bianchi' },
          { value: 2, display_name: 'Studio Verdi' },
          { value: 3, display_name: 'Studio Neri' },
        ],
      },
      services: {
        type: 'field',
        label: 'Services',
        multiple: true,
        choices: [
          { value: 1, display_name: 'Cleaning' },
          { value: 2, display_name: 'Inspection' },
          { value: 3, display_name: 'Emergency calls' },
        ],
      },
      logo: {
        type: 'image upload',
        label: 'Logo',
        accept: 'image/*',
        max_size: 2 * 1024 * 1024,
        clearable: true,
      },
      street: { type: 'string', label: 'Street', max_length: 120, autocomplete: 'address-line1' },
      street_number: { type: 'string', label: 'Number', max_length: 10 },
      city: { type: 'string', label: 'City', max_length: 60 },
      postal_code: { type: 'string', label: 'Postal code', max_length: 10, input_type: 'text' },
      province_name: { type: 'string', label: 'Province', max_length: 40 },
      phone: { type: 'string', label: 'Phone', max_length: 30, input_type: 'tel' },
      email: { type: 'email', label: 'Email', max_length: 120 },
      website: { type: 'url', label: 'Website', max_length: 200, width: 'full' },
      send_invoice: { type: 'boolean', label: 'Send the invoices by email' },
      invoice_email: { type: 'email', label: 'Invoice email', max_length: 120 },
      since: { type: 'date', label: 'Customer since' },
      next_visit: { type: 'datetime', label: 'Next visit' },
      visit_time: { type: 'time', label: 'Usual time' },
      visits_per_year: {
        type: 'integer',
        label: 'Visits per year',
        min_value: 1,
        max_value: 52,
        initial: 12,
      },
      price: {
        type: 'decimal',
        label: 'Price',
        min_value: 0,
        max_digits: 10,
        decimal_places: 2,
      },
      notes: { type: 'string', label: 'Notes', help_text: 'Only the staff reads them.' },
      mail_password: { type: 'string', label: 'Mailbox password', max_length: 80 },
      internal_code: { type: 'string', label: 'Internal code', max_length: 20 },
    },
  },
};

/** Il record da modificare: ha un segreto già salvato (`mail_password_set`) e un logo già caricato. */
export const META_RECORD: Record<string, unknown> = {
  id: 7,
  // U40: the automatic fields, at the end of the form
  created_by: 'anna',
  created_at: '2026-03-05T10:30:00',
  updated_by: 'bruno',
  updated_at: '2026-12-09T14:05:00',
  name: 'Alpha S.r.l.',
  code: 'AL-0001',
  kind: 'company',
  administrator: { id: 2 },
  services: [1, 3],
  logo_url: SAMPLE_IMAGE,
  street: 'Via Roma',
  street_number: '10',
  city: 'Milano',
  postal_code: '20100',
  province_name: 'Milano',
  phone: '+39 02 1234567',
  email: 'info@example.com',
  website: 'https://www.example.com/alpha',
  send_invoice: false,
  invoice_email: '',
  since: '2024-01-15',
  next_visit: '2026-12-21T09:30:00',
  visit_time: '09:30',
  visits_per_year: 12,
  price: 120.5,
  notes: 'Gate code on the left.',
  mail_password_set: true,
  internal_code: 'X-77',
};

/** Le eccezioni del form, per nome di campo (K02): larghezze, campo attivo solo con un altro, ricerca di indirizzi. */
export const META_CELLS: Readonly<Record<string, FmcFormCell>> = {
  name: { span: 8 },
  code: { span: 4 },
  administrator_id: { autocomplete: true, placeholder: 'Type a name' },
  street: { span: 8, addressSearch: { suggest: suggestAddresses } },
  street_number: { span: 4 },
  postal_code: { span: 3 },
  province_name: { span: 3 },
  invoice_email: { enableWhen: { field: 'send_invoice', equals: true } },
  since: { span: 4 },
  next_visit: { span: 4 },
  visit_time: { span: 4 },
  visits_per_year: { span: 3 },
  price: { span: 3, suffix: '€' },
  mail_password: { span: 6 },
  internal_code: { span: 6 },
};

export const META_NOTES: Readonly<Record<string, string>> = {
  place: 'The address is also used on the invoices.',
};

export const META_LOCKED: readonly string[] = ['internal_code'];

// ── Righe annidate (U33) ───────────────────────────────────────────────────────

export const ROWS_PATH = 'catalog/contracts/';

/** `OPTIONS` of a serializer with nested contacts (`many=True`): DRF gives `child.children`. */
export const ROWS_META: FmcFormMetadata = {
  actions: {
    POST: {
      title: { type: 'string', label: 'Contract', required: true, max_length: 80 },
      starts: { type: 'date', label: 'Starts on' },
      contacts: {
        type: 'field',
        label: 'Contacts',
        help_text: 'Who receives the reports.',
        child: {
          type: 'nested object',
          children: {
            id: { type: 'integer', label: 'ID', read_only: true },
            name: { type: 'string', label: 'Name', max_length: 80 },
            email: { type: 'email', label: 'Email', required: true, max_length: 120 },
            fee: {
              type: 'decimal',
              label: 'Monthly fee',
              max_digits: 8,
              decimal_places: 2,
              allow_null: true,
            },
            since: { type: 'date', label: 'Since', allow_null: true },
            primary: { type: 'boolean', label: 'Primary contact' },
          },
        },
      },
    },
  },
};

export const ROWS_RECORD: Record<string, unknown> = {
  id: 3,
  title: 'Maintenance 2026',
  starts: '2026-01-01',
  contacts: [
    {
      id: 31,
      name: 'Anna Rossi',
      email: 'anna@example.com',
      fee: '1250.00',
      since: '2024-03-01',
      primary: true,
    },
    { id: 32, name: 'Bruno Verdi', email: 'bruno@example.com', fee: '80.50', primary: false },
    { id: 33, name: 'Carla Neri', email: 'anna@example.com', fee: null, primary: false },
  ],
};

export const ROWS_CELLS: Readonly<Record<string, FmcFormCell>> = {
  title: { span: 8 },
  starts: { span: 4 },
  contacts: {
    rows: {
      cells: {
        name: { span: 5 },
        email: { span: 7 },
        fee: { span: 3, suffix: '€' },
        since: { span: 5 },
        primary: { span: 4 },
      },
      // A row left empty is not sent
      include: (row) => !!(row['name'] || row['email']),
      create: () => ({ primary: false }),
    },
  },
};

/** A plan drawn by the page (`fmcFormRows`): visits that move, each with its own list of jobs. */
export const PLAN_META: FmcFormMetadata = {
  actions: {
    POST: {
      visits: {
        type: 'field',
        label: 'Visits',
        child: {
          type: 'nested object',
          children: {
            title: { type: 'string', label: 'Visit', max_length: 40 },
            jobs: {
              type: 'field',
              label: 'Jobs',
              child: {
                type: 'nested object',
                children: { name: { type: 'string', label: 'Job', max_length: 40 } },
              },
            },
          },
        },
      },
    },
  },
};

export const PLAN_RECORD: Record<string, unknown> = {
  id: 7,
  visits: [
    { title: 'Spring visit', jobs: [{ name: 'Clean the tanks' }] },
    { title: 'Autumn visit', jobs: [{ name: 'Check the pumps' }] },
  ],
};

// The page has its own header, so the title of the list is only for screen readers
export const PLAN_CELLS: Readonly<Record<string, FmcFormCell>> = {
  visits: { rows: { labelHidden: true } },
};

// The answer of the fake server: the third row is refused, as DRF writes it
const ROWS_REFUSED = {
  contacts: [{}, {}, { email: ['Another contact already has this email.'] }],
};

// ── Pagina di gestione ─────────────────────────────────────────────────────────

const STATUS_CHOICES = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'closed', label: 'Closed' },
];

const CRUD_COLUMNS: FmcColumn<CatalogRow>[] = [
  { key: 'name', label: 'Customer', bold: true, sub: 'city', sortable: true },
  { key: 'code', label: 'Code', mono: true, sortable: true },
  { key: 'hours', label: 'Hours', type: 'number', suffix: ' h', sortable: true },
  {
    key: 'status',
    label: 'Status',
    type: 'state',
    states: STATUS_VARIANTS,
    labelKey: 'status_display',
  },
];

/** Elenco con filtri e paginazione: 5 righe su pagine da 2, «Reset» spento finché i filtri sono quelli di partenza. */
export const CRUD_FILTERED: FmcCrudConfig<CatalogRow> = {
  title: 'Customers',
  subtitle: 'The list answers from fake data: filters, sorting and pages work.',
  path: 'catalog/customers/',
  singular: 'customer',
  newLabel: 'New customer',
  columns: CRUD_COLUMNS,
  filters: [
    // U27: only the placeholder shows, and it also names the field
    { key: 'search', label: 'Search', type: 'search', placeholder: 'Search by name, city or code' },
    { key: 'status', label: 'Status', type: 'select', options: STATUS_CHOICES },
    { key: 'date_from', keyTo: 'date_to', label: 'Customer since', type: 'date-range' },
  ],
  paginated: true,
  pageSize: 2,
  pageSizeOptions: [2, 5, 10],
  defaultOrdering: 'name',
  form: {
    cells: META_CELLS,
    groupNotes: META_NOTES,
    lockedFields: META_LOCKED,
    width: 'min(760px, 96vw)',
  },
  table: { rowName },
  canCopy: true,
  deleteName: rowName,
};

/** Con un filtro di partenza: parte con «Active» e il «Reset» torna lì. */
export const CRUD_DEFAULT_FILTER: FmcCrudConfig<CatalogRow> = {
  title: 'Active customers',
  path: 'catalog/customers/',
  singular: 'customer',
  columns: CRUD_COLUMNS,
  filters: [
    { key: 'search', label: 'Search' },
    { key: 'status', label: 'Status', type: 'select', options: STATUS_CHOICES },
  ],
  defaultFilters: { status: 'active' },
  collapsibleFilters: true,
  canCreate: false,
  canDelete: false,
  table: { rowName },
};

/** Elenco senza righe: il testo della tabella vuota. */
export const CRUD_EMPTY: FmcCrudConfig<CatalogRow> = {
  title: 'Archived customers',
  path: 'catalog/empty/',
  singular: 'customer',
  columns: CRUD_COLUMNS,
  filters: [{ key: 'search', label: 'Search' }],
  canCreate: false,
  table: { emptyText: 'There are no archived customers.' },
};

/** Elenco dentro un'altra pagina: niente intestazione né filtri propri, solo «New». */
export const CRUD_EMBEDDED: FmcCrudConfig<CatalogRow> = {
  title: 'Customers of the team',
  path: 'catalog/customers/',
  singular: 'customer',
  newLabel: 'New customer',
  columns: CRUD_COLUMNS.slice(0, 2),
  embedded: true,
  canDelete: false,
  table: { rowName },
};

/** I filtri che la pagina che ospita l'elenco incorporato dà con `externalFilters`. */
export const EMBEDDED_FILTERS: Readonly<Record<string, string>> = { status: 'active' };

const USERS_PATH = 'catalog/users/';

const catalogUser = (id: number, username: string, over: Partial<FmcUserRow> = {}): FmcUserRow => ({
  id,
  username,
  email: null,
  is_active: true,
  is_staff: true,
  is_superuser: false,
  last_login: '2026-12-14T08:15:00',
  ...over,
});

// The signed-in user is "anna", not a superuser: disabled actions show their reason (UI65)
export const CURRENT_USER: FmcCurrentUser = { id: 1 };
export const USERS: readonly FmcUserRow[] = [
  catalogUser(1, 'anna', { email: 'anna@example.com' }),
  catalogUser(2, 'bruno', { email: 'bruno@example.com', is_superuser: true }),
  catalogUser(3, 'carla', { is_staff: false, last_login: null }),
  catalogUser(4, 'dario', { is_staff: false, is_active: false }),
];
export const USERS_CONFIG: FmcUsersConfig = { path: USERS_PATH };

const USERS_META: FmcFormMetadata = {
  actions: {
    POST: {
      username: { type: 'string', label: 'Username', required: true, max_length: 150 },
      email: { type: 'email', label: 'Email', max_length: 100, allow_null: true },
      is_active: { type: 'boolean', label: 'Active', initial: true },
      is_staff: { type: 'boolean', label: 'Staff' },
      is_superuser: { type: 'boolean', label: 'Superuser' },
    },
  },
};

const sampleTemporary = () => ({
  temporary_password: ['Demo', 'only', 'n0t', 'Real'].join('-'),
});

/** Fake `FmcAuthApi`: the password change always succeeds, with no requests. */
export const CATALOG_AUTH_API: Pick<FmcAuthApi, 'config' | 'setPassword'> = {
  config: () => of({ login_field: 'username' }),
  setPassword: () => of(undefined),
};

// ── Log page (@fmc/ui/log): a row of every kind, as the API of fmc-django 0.8.0 sends them ──

const LOGS_PATH = 'catalog/logs/';

export const LOGS_CONFIG: FmcLogsConfig = { path: LOGS_PATH, filterGrid: true };

const LOG_CHOICES: FmcLogChoices = {
  domains: [{ value: 'REG', label: 'Registry' }],
  objects: [
    { value: 'AU', label: 'Access' },
    { value: 'CL', label: 'Customers' },
  ],
  severities: [
    { value: 'E', label: 'Error' },
    { value: 'I', label: 'Information' },
    { value: 'W', label: 'Warning' },
  ],
  entities: [{ value: 'registry.Customer', label: 'Customer' }],
  users: [{ value: 3, label: 'm.rossi' }],
};

const logRow = (
  id: number,
  over: Partial<FmcLogRow> & Pick<FmcLogRow, 'code' | 'action' | 'message' | 'detail'>,
): FmcLogRow => ({
  id,
  domain: 'REG',
  domain_display: 'Registry',
  object_code: 'CL',
  object_display: 'Customers',
  severity: 'I',
  severity_display: 'Information',
  entity: 'registry.Customer',
  entity_display: 'Customer',
  object_id: '12',
  record_name: 'Alpha S.r.l.',
  summary: over.message ?? '',
  author_kind: 'user',
  author_display: 'm.rossi',
  created_by: 3,
  created_by_name: 'm.rossi',
  created_at: `2026-12-09T${10 + id}:30:00`,
  ...over,
});

export const LOG_DELETION: FmcLogDetailData = {
  action: 'delete',
  info: 'Delta & Figli',
  data: {
    id: 14,
    name: 'Delta & Figli',
    city: 'Varese',
    manager: 3,
    active: false,
    tags: ['north', 'b2b'],
    documents: [{ type: 'contract', signer: '[REDACTED]' }],
  },
  data_display: { manager: 'm.rossi' },
  data_labels: {
    id: 'ID',
    name: 'Name',
    city: 'City',
    manager: 'Manager',
    active: 'Active',
    tags: 'Tags',
    documents: 'Documents',
    'documents.type': 'Type',
    'documents.signer': 'Signer',
  },
};

export const LOG_REFUSAL: FmcLogDetailData = {
  action: 'rejected',
  info: 'PATCH /api/customers/12/',
  reasons: [
    {
      field: 'vat',
      label: 'VAT number',
      code: 'required',
      message: 'This field is required.',
    },
    { field: 'contacts.0.email', label: 'Contacts › #1 › Email', code: 'invalid' },
    { label: 'Invoices', code: 'protected', count: 3 },
  ],
};

const LOG_ROWS: FmcLogRow[] = [
  logRow(1, {
    code: 'REGCL01I',
    action: 'create',
    message: 'Customer Alpha S.r.l. created',
    detail: { action: 'create' },
  }),
  logRow(2, {
    code: 'REGCL02I',
    action: 'update',
    message: 'Customer Alpha S.r.l. changed: City',
    detail: {
      action: 'update',
      changes: [{ field: 'city', label: 'City', old: 'Como', new: 'Milano' }],
    },
  }),
  logRow(3, {
    code: 'REGCL03I',
    action: 'delete',
    object_id: '14',
    record_name: 'Delta & Figli',
    message: 'Customer Delta & Figli (#14) deleted',
    detail: LOG_DELETION,
  }),
  logRow(4, {
    code: 'REGCL90W',
    action: 'rejected',
    severity: 'W',
    severity_display: 'Warning',
    message: 'Change of customer Alpha S.r.l. refused',
    detail: LOG_REFUSAL,
  }),
  logRow(5, {
    code: 'REGAU04W',
    action: 'login_failed',
    severity: 'W',
    severity_display: 'Warning',
    object_code: 'AU',
    object_display: 'Access',
    entity: '',
    entity_display: '',
    object_id: '',
    record_name: null,
    author_kind: 'anonymous',
    author_display: 'Anonymous',
    created_by: null,
    created_by_name: '',
    message: 'Sign-in failed',
    detail: { action: 'login_failed' },
  }),
  logRow(6, {
    code: 'REGCL04E',
    action: 'bulk',
    severity: 'E',
    severity_display: 'Error',
    object_id: '',
    record_name: null,
    author_kind: 'command',
    author_display: 'Command: import',
    created_by: null,
    created_by_name: 'import',
    message: 'Import of customers stopped: 2 rows out of 40 not read',
    detail: { action: 'bulk', info: 'customers.csv' },
  }),
  // A row written before 0.8.0, from a backend that still sends the old names
  {
    id: 7,
    code: 'REGDB01I',
    service: 'REG',
    subsystem: 'DB',
    type: 'I',
    type_display: 'Information',
    entity: 'registry.Customer',
    object_id: '3',
    action: 'create',
    summary: 'CREATE | Customer #3',
    created_by: null,
    created_by_name: '',
    created_at: '2025-03-02T09:00:00',
    detail: { action: 'create' },
  },
];

/**
 * `FmcCrudApi` finto del catalogo: risponde subito (niente rete) con le righe di `ROWS`, filtrate per
 * `search`, `status`, `date_from` e `date_to`, ordinate per `ordering` e divise in pagine. Il catalogo lo
 * fornisce al posto di quello su `HttpClient`, così non serve `provideHttpClient`.
 */
@Injectable()
export class FmcCatalogCrudApi extends FmcCrudApi {
  override list<T>(path: string, params: FmcQueryParams = {}): Observable<FmcPage<T>> {
    if (path === USERS_PATH) {
      return of({ count: USERS.length, results: [...USERS] as unknown as T[] });
    }
    if (path === LOGS_PATH) {
      return of({ count: LOG_ROWS.length, results: [...LOG_ROWS] as unknown as T[] });
    }
    if (path !== 'catalog/customers/') return of({ count: 0, results: [] });
    const text = (key: string) => String(params[key] ?? '').toLowerCase();
    const search = text('search');
    const status = text('status');
    const from = text('date_from');
    const to = text('date_to');
    let rows = ROWS.filter(
      (row) =>
        (!search || `${row.name} ${row.city} ${row.code}`.toLowerCase().includes(search)) &&
        (!status || row.status === status) &&
        (!from || row.start >= from) &&
        (!to || row.start <= to),
    );
    const ordering = String(params['ordering'] ?? '');
    if (ordering) {
      const key = ordering.replace(/^-/, '') as keyof CatalogRow;
      const sign = ordering.startsWith('-') ? -1 : 1;
      const value = (row: CatalogRow) => row[key] as string | number;
      rows = [...rows].sort((a, b) =>
        value(a) > value(b) ? sign : value(a) < value(b) ? -sign : 0,
      );
    }
    const size = Number(params['page_size'] ?? 0);
    const page = Number(params['page'] ?? 1);
    const results = size ? rows.slice((page - 1) * size, page * size) : rows;
    return of({ count: rows.length, results: results as unknown as T[] });
  }

  override options<T = unknown>(path: string): Observable<T> {
    return of((path === USERS_PATH ? USERS_META : META) as unknown as T);
  }

  override get<T>(path: string, id: FmcId): Observable<T> {
    if (path === LOGS_PATH) return of(LOG_CHOICES as unknown as T);
    return of((ROWS.find((row) => row.id === Number(id)) ?? ROWS[0]) as unknown as T);
  }

  override create<T>(path: string, body: unknown): Observable<T> {
    const created = path === USERS_PATH ? { ...(body as object), ...sampleTemporary() } : body;
    return of(created as T);
  }

  override update<T>(path: string, id: FmcId, body: unknown): Observable<T> {
    if (path === ROWS_PATH) {
      return throwError(() => ({ status: 400, error: ROWS_REFUSED }));
    }
    return of({ id, ...(body as object) } as T);
  }

  override remove(): Observable<void> {
    return of(undefined);
  }

  override action<T>(_path: string, _id: FmcId | null, name: string): Observable<T> {
    return of((name === 'reset-password' ? sampleTemporary() : {}) as T);
  }

  override download(): Observable<FmcDownload> {
    return of({ blob: new Blob(['Sample file'], { type: 'text/plain' }), filename: 'sample.txt' });
  }
}
