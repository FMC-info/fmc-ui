import type { FmcCrudFilter } from '@fmc/ui/crud';
import type { FmcOption } from '@fmc/ui/form';
import type { FmcColumn } from '@fmc/ui/table';
import type { FmcLogTexts } from '@fmc/ui/texts';
import type { FmcLogChoices, FmcLogRow } from './logs-types';

// Rules of the log page without the DOM

/** `loaded`, or why the choices are not there: `missing` = a backend without `choices/` (0.7.x). */
export type LogChoices =
  { state: 'loaded'; value: Partial<FmcLogChoices> } | { state: 'failed' | 'missing' };

const given = (value: unknown): boolean => value !== null && value !== undefined && value !== '';

export function logSeverity(row: FmcLogRow): { code: string; label: string } {
  const code = row.severity || row.type || '';
  return { code, label: row.severity_display || row.type_display || code };
}

export function logArea(row: FmcLogRow): { domain: string; object: string } {
  return {
    domain: row.domain_display || row.domain || row.service || '',
    object: row.object_display || row.object_code || row.subsystem || '',
  };
}

/** The name of the record, with the id in a deletion (L31); without a name, the table and the id. */
export function logRecord(row: FmcLogRow): string {
  const id = given(row.object_id) ? `#${row.object_id}` : '';
  if (row.record_name) {
    return row.action === 'delete' && id ? `${row.record_name} (${id})` : row.record_name;
  }
  return [row.entity_display || row.entity, id].filter(Boolean).join(' ') || '—';
}

/** Never empty (L32): the name of the server, or what kind of author it was. */
export function logAuthor(row: FmcLogRow, texts: FmcLogTexts): string {
  const name = row.author_display?.trim() || row.created_by_name?.trim();
  if (name) return name;
  const user = given(row.created_by) ? `${texts.authorUser} #${row.created_by}` : '';
  switch (row.author_kind) {
    case 'anonymous':
      return texts.authorAnonymous;
    case 'command':
      return texts.authorCommand;
    case 'system':
      return texts.authorSystem;
    case 'user':
      return user || texts.authorUser;
    default:
      return user || texts.authorUnknown;
  }
}

/** The own ones, each replaced by the one of the project with its key, then the other ones. */
function withExtra<T extends { key: string }>(own: T[], extra: readonly T[] = []): T[] {
  return [
    ...own.map((item) => extra.find((other) => other.key === item.key) ?? item),
    ...extra.filter((other) => !own.some((item) => item.key === other.key)),
  ];
}

export function logColumns(
  texts: FmcLogTexts,
  extra?: readonly FmcColumn<FmcLogRow>[],
): FmcColumn<FmcLogRow>[] {
  // No column sorts: the log API has one order, the newest first, and takes no `ordering`
  return withExtra<FmcColumn<FmcLogRow>>(
    [
      { key: 'created_at', label: texts.dateColumn, type: 'datetimestack', minWidth: 110 },
      { key: 'severity', label: texts.severity, minWidth: 100 },
      { key: 'code', label: texts.code, mono: true, minWidth: 100 },
      { key: 'area', label: texts.areaColumn, minWidth: 130 },
      { key: 'message', label: texts.messageColumn, minWidth: 240 },
      { key: 'record', label: texts.recordColumn, minWidth: 140 },
      { key: 'author', label: texts.authorColumn, minWidth: 110 },
    ],
    extra,
  );
}

/** The last value of a repeated parameter of the address, as the CRUD page reads it. */
function single(value: unknown): string {
  const last = Array.isArray(value) ? value.filter(given).at(-1) : value;
  return given(last) ? String(last) : '';
}

/** The columns of each filter on the grid: search 4, gap 2, period 6; user 4, then 2 each. */
const GRID: Readonly<Record<string, Pick<FmcCrudFilter, 'span' | 'offset'>>> = {
  search: { span: 4 },
  date_from: { span: 6, offset: 2 },
  created_by: { span: 4 },
  domain: { span: 2 },
  object_code: { span: 2 },
  severity: { span: 2 },
  entity: { span: 2 },
  code: { span: 2 },
  action: { span: 2 },
  object_id: { span: 2 },
};

export function logFilters(
  texts: FmcLogTexts,
  choices: LogChoices,
  initial: Readonly<Record<string, unknown>>,
  extra?: readonly FmcCrudFilter[],
  grid = false,
): FmcCrudFilter[] {
  const loaded = choices.state === 'loaded' ? choices.value : null;
  // A 0.7.x backend ignores or refuses domain, object_code, severity and created_by=none
  const old = choices.state === 'missing';

  // Without the choices a select stays only for a value of the address, which is then its choice.
  // A value that is not among the choices is added to them: dropped, the list would widen
  const select = (
    key: string,
    label: string,
    options: readonly FmcOption[] | undefined,
    first: readonly FmcOption[] = [],
  ): FmcCrudFilter[] => {
    const value = single(initial[key]);
    if (!loaded && !value) return [];
    const list = loaded
      ? [...first, ...(options ?? []).filter((o) => !first.some((f) => f.value === o.value))]
      : first.filter((f) => f.value === value);
    if (value && !list.some((o) => String(o.value) === value)) list.push({ value, label: value });
    return [{ key, label, type: 'select', options: list }];
  };
  const ofUser = () =>
    old && single(initial['created_by']) === 'none'
      ? []
      : select('created_by', texts.user, loaded?.users, [{ value: 'none', label: texts.noUser }]);

  // Shown only when the address sets them: a link to the history of a record
  const fromAddress = (key: string, label: string, placeholder = label): FmcCrudFilter[] =>
    single(initial[key]) ? [{ key, label, type: 'text', placeholder }] : [];

  const vocabulary = old
    ? []
    : [
        ...select('domain', texts.domain, loaded?.domains),
        ...select('object_code', texts.object, loaded?.objects),
        ...select('severity', texts.severity, loaded?.severities),
      ];
  const entity = select('entity', texts.entity, loaded?.entities);
  const code: FmcCrudFilter = {
    key: 'code',
    label: texts.code,
    type: 'text',
    placeholder: texts.codePlaceholder,
  };

  const filters = withExtra<FmcCrudFilter>(
    [
      {
        key: 'search',
        label: texts.searchPlaceholder,
        type: 'search',
        placeholder: texts.searchPlaceholder,
      },
      {
        key: 'date_from',
        keyTo: 'date_to',
        label: texts.period,
        // A 0.7.x backend takes days only
        type: old ? 'date-range' : 'datetime-range',
      },
      // On the grid the user opens the second row, and the free search stands for the code
      ...(grid ? [...ofUser(), ...vocabulary, ...entity] : [...vocabulary, ...entity, ...ofUser()]),
      ...(grid ? fromAddress('code', code.label, code.placeholder) : [code]),
      ...fromAddress('action', texts.action),
      ...fromAddress('object_id', texts.objectId),
    ],
    extra,
  );
  // A filter of the project keeps the place of the one it replaces, unless it says its own
  return grid ? filters.map((filter) => ({ ...GRID[filter.key], ...filter })) : filters;
}
