import { InjectionToken } from '@angular/core';

/**
 * Texts of @fmc/ui/log: the detail of a row (`fmc-log-detail`, whose label inputs win over this
 * token) and the page (`fmc-logs-page`). `{count}` is a number of records or of reasons.
 */
export interface FmcLogTexts {
  /** Name of the changes table for screen readers. */
  changes: string;
  field: string;
  before: string;
  after: string;
  /** Titles of the sections of the detail. */
  data: string;
  reasons: string;
  reasonLinked: string;
  reasonMore: string;
  yes: string;
  no: string;
  /** The action of a row on a record, shown by the detail; other actions show none. */
  actionCreated: string;
  actionUpdated: string;
  actionDeleted: string;

  /** Page title when the configuration gives none. */
  title: string;
  empty: string;
  /** Screen-reader text while the choices of the filters are being read. */
  loading: string;
  choicesError: string;

  // Columns and filters
  dateColumn: string;
  areaColumn: string;
  messageColumn: string;
  recordColumn: string;
  authorColumn: string;
  searchPlaceholder: string;
  period: string;
  domain: string;
  object: string;
  severity: string;
  entity: string;
  user: string;
  /** The choice of the user filter for the rows without a user. */
  noUser: string;
  code: string;
  /** Says the wildcards of the code filter. */
  codePlaceholder: string;
  action: string;
  objectId: string;

  // The author of a row the server gives no name of (L32: never empty)
  authorUser: string;
  authorAnonymous: string;
  authorCommand: string;
  authorSystem: string;
  authorUnknown: string;
}

export const FMC_LOG_TEXTS_EN: FmcLogTexts = {
  changes: 'Changes',
  field: 'Field',
  before: 'Before',
  after: 'After',
  data: 'Data',
  reasons: 'Reasons',
  reasonLinked: 'Linked records: {count}',
  reasonMore: 'Other reasons not listed: {count}',
  yes: 'Yes',
  no: 'No',
  actionCreated: 'Created',
  actionUpdated: 'Updated',
  actionDeleted: 'Deleted',
  title: 'Logs',
  empty: 'No log entries to show.',
  loading: 'Loading the filters…',
  choicesError:
    'The choices of the filters could not be loaded: the list works with the other filters.',
  dateColumn: 'Date and time',
  areaColumn: 'App and type',
  messageColumn: 'Message',
  recordColumn: 'Record',
  authorColumn: 'Author',
  searchPlaceholder: 'Search in summary, code, table or author',
  period: 'Period',
  domain: 'App',
  object: 'Type',
  severity: 'Severity',
  entity: 'Entity',
  user: 'User',
  noUser: 'No user',
  code: 'Code',
  codePlaceholder: 'e.g. REGCL0* (* any text, % one character)',
  action: 'Action',
  objectId: 'Record id',
  authorUser: 'User',
  authorAnonymous: 'Anonymous',
  authorCommand: 'Command',
  authorSystem: 'System',
  authorUnknown: 'Unknown author',
};

export const FMC_LOG_TEXTS = new InjectionToken<FmcLogTexts>('FMC_LOG_TEXTS', {
  factory: () => FMC_LOG_TEXTS_EN,
});
