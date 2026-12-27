import { InjectionToken } from '@angular/core';

/**
 * Codes of the reasons of a refusal (L32) that fmc-django writes in the log: those of DRF and
 * Django, of the database constraints and its own. A code not listed here is shown as it is.
 */
export type FmcLogReasonCode =
  // Values refused by a field
  | 'required'
  | 'null'
  | 'blank'
  | 'invalid'
  | 'invalid_choice'
  | 'choice'
  | 'value'
  | 'bool'
  | 'max_length'
  | 'min_length'
  | 'max_value'
  | 'min_value'
  | 'max_digits'
  | 'max_decimal_places'
  | 'max_whole_digits'
  | 'step_size'
  | 'incorrect_type'
  | 'does_not_exist'
  | 'no_match'
  | 'not_a_list'
  | 'not_a_dict'
  | 'empty'
  | 'invalid_image'
  | 'invalid_extension'
  | 'file_too_large'
  | 'aspect_ratio'
  | 'null_characters_not_allowed'
  | 'invalid_italian_phone'
  | 'invalid_postal_code'
  | 'invalid_partita_iva'
  | 'partita_iva_check_digit'
  | 'invalid_italian_province'
  | 'date_in_future'
  | 'invalid_ordering'
  | 'reorder_mismatch'
  | 'invalid_smtp_port'
  | 'file_type'
  | 'file_type_mismatch'
  // Fields of fmc-django: duration, web address, lines of text
  | 'format'
  | 'minutes'
  | 'scheme'
  | 'too_many'
  | 'too_long'
  // Other codes of DRF and Django
  | 'date'
  | 'datetime'
  | 'make_aware'
  | 'overflow'
  | 'max_string_length'
  | 'no_name'
  | 'incorrect_match'
  | 'surrogate_characters_not_allowed'
  | 'invalid_date'
  | 'invalid_time'
  | 'invalid_datetime'
  | 'unique_for_date'
  | 'limit_value'
  // Fields and validators of django.contrib.postgres
  | 'item_invalid'
  | 'nested_array_mismatch'
  | 'not_a_string'
  | 'missing_keys'
  | 'extra_keys'
  // Passwords
  | 'password_too_short'
  | 'password_too_similar'
  | 'password_too_common'
  | 'password_entirely_numeric'
  | 'password_no_special_characters'
  | 'password_no_enough_uppercase'
  | 'password_no_enough_lowercase'
  | 'password_no_enough_numeric'
  // Constraints of the database and blocked deletions
  | 'unique'
  | 'unique_together'
  | 'check'
  | 'not_null'
  | 'foreign_key'
  | 'exclusion'
  | 'constraint'
  | 'protected'
  | 'restricted'
  // Refused requests
  | 'parse_error'
  | 'not_authenticated'
  | 'authentication_failed'
  | 'permission_denied'
  | 'password_change_required'
  | 'not_found'
  | 'method_not_allowed'
  | 'not_acceptable'
  | 'unsupported_media_type'
  | 'throttled'
  | 'user_has_traces'
  | 'confirm_required'
  | 'error';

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
  /** What the code of a reason means, shown in its place. */
  reasonCodes: Readonly<Record<FmcLogReasonCode, string>>;
  yes: string;
  no: string;
  /** Written in place of what the backend hides (`[REDACTED]`), as a value and inside a sentence. */
  redacted: string;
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
  reasonCodes: {
    required: 'Missing required value',
    null: 'Empty value not allowed',
    blank: 'Empty text not allowed',
    invalid: 'Invalid value',
    invalid_choice: 'Choice not allowed',
    choice: 'Choice not allowed',
    value: 'Invalid value',
    bool: 'Value is not yes or no',
    max_length: 'Too long',
    min_length: 'Too short',
    max_value: 'Too high',
    min_value: 'Too low',
    max_digits: 'Too many digits',
    max_decimal_places: 'Too many decimal places',
    max_whole_digits: 'Too many digits before the decimal point',
    step_size: 'Value off the allowed steps',
    incorrect_type: 'Wrong type of value',
    does_not_exist: 'Linked record not found',
    no_match: 'Linked record not found',
    not_a_list: 'A list was expected',
    not_a_dict: 'An object was expected',
    empty: 'Empty list or file',
    invalid_image: 'Not a readable image',
    invalid_extension: 'File type not allowed',
    file_too_large: 'File too large',
    aspect_ratio: 'Wrong image proportions',
    null_characters_not_allowed: 'Characters not allowed',
    invalid_italian_phone: 'Invalid telephone number',
    invalid_postal_code: 'Invalid postal code',
    invalid_partita_iva: 'Invalid VAT number',
    partita_iva_check_digit: 'Wrong check digit of the VAT number',
    invalid_italian_province: 'Unknown province code',
    date_in_future: 'Date in the future',
    invalid_ordering: 'Sorting not allowed',
    reorder_mismatch: 'The list to reorder has changed',
    invalid_smtp_port: 'Mail server port not allowed',
    file_type: 'File type not allowed',
    file_type_mismatch: 'File content does not match its type',
    format: 'Wrong format',
    minutes: 'Minutes out of range',
    scheme: 'Only http and https addresses are allowed',
    too_many: 'Too many entries',
    too_long: 'An entry is too long',
    date: 'A date without the time, where both are expected',
    datetime: 'A date with the time, where only the date is expected',
    make_aware: 'Time not valid in the time zone',
    overflow: 'Value out of range',
    max_string_length: 'Number written too long',
    no_name: 'File without a name',
    incorrect_match: 'Link to the wrong record',
    surrogate_characters_not_allowed: 'Characters not allowed',
    invalid_date: 'Date that does not exist',
    invalid_time: 'Time that does not exist',
    invalid_datetime: 'Date and time that do not exist',
    unique_for_date: 'Already exists for this date',
    limit_value: 'Value beyond the limit',
    item_invalid: 'An item of the list is not valid',
    nested_array_mismatch: 'The lists have different lengths',
    not_a_string: 'A value is not a text',
    missing_keys: 'Some keys are missing',
    extra_keys: 'Some keys are not expected',
    password_too_short: 'Password too short',
    password_too_similar: 'Password too similar to the user data',
    password_too_common: 'Password too common',
    password_entirely_numeric: 'Password made of digits only',
    password_no_special_characters: 'Password without special characters',
    password_no_enough_uppercase: 'Password with too few uppercase letters',
    password_no_enough_lowercase: 'Password with too few lowercase letters',
    password_no_enough_numeric: 'Password with too few digits',
    unique: 'Already exists',
    unique_together: 'This combination already exists',
    check: 'A rule of the data is not met',
    not_null: 'Missing value',
    foreign_key: 'Link to another record not valid',
    exclusion: 'Overlaps another record',
    constraint: 'A constraint of the data is not met',
    protected: 'Deletion blocked by linked records',
    restricted: 'Deletion restricted by linked records',
    parse_error: 'Request not readable',
    not_authenticated: 'Not signed in',
    authentication_failed: 'Sign-in failed',
    permission_denied: 'Permission denied',
    password_change_required: 'Password change required',
    not_found: 'Not found',
    method_not_allowed: 'Method not allowed',
    not_acceptable: 'Response format not available',
    unsupported_media_type: 'Content type not supported',
    throttled: 'Too many requests',
    user_has_traces: 'The user has left traces',
    confirm_required: 'Confirmation required',
    error: 'Error',
  },
  yes: 'Yes',
  no: 'No',
  redacted: 'Hidden',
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
