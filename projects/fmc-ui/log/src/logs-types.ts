import type { FmcCrudFilter } from '@fmc/ui/crud';
import type { FmcOption } from '@fmc/ui/form';
import type { FmcColumn } from '@fmc/ui/table';
import type { FmcLogDetailData } from './log-detail';

/**
 * A row of `GET <path>` of the log API of fmc-django 0.8.0. A 0.7.x backend sends `service`,
 * `subsystem`, `type` and `type_display` in place of `domain`, `object_code`, `severity` and
 * `severity_display`, and none of the other fields marked optional.
 */
export interface FmcLogRow {
  id: number;
  code: string;
  domain?: string;
  domain_display?: string;
  object_code?: string;
  object_display?: string;
  severity?: string;
  severity_display?: string;
  service?: string;
  subsystem?: string;
  type?: string;
  type_display?: string;
  entity: string;
  entity_display?: string;
  object_id: string | number | null;
  record_name?: string | null;
  action: string;
  summary: string;
  /** The sentence of the row, already with the name of the record. */
  message?: string;
  author_kind?: 'user' | 'anonymous' | 'command' | 'system';
  author_display?: string;
  created_by: number | string | null;
  created_by_name: string;
  created_at: string;
  detail: FmcLogDetailData | null;
}

/** `GET <path>choices/`: the choices of all the filters. */
export interface FmcLogChoices {
  domains: readonly FmcOption[];
  objects: readonly FmcOption[];
  severities: readonly FmcOption[];
  entities: readonly FmcOption[];
  users: readonly FmcOption[];
}

/** Configuration of `fmc-logs-page`; all optional but the path. */
export interface FmcLogsConfig {
  /** Resource as in `FmcCrudApi` (`system/logs/`): no leading slash, a trailing one. */
  path: string;
  /** Default: `FMC_LOG_TEXTS.title`. */
  title?: string;
  subtitle?: string;
  /** More columns, after the ones of the package; one with the key of a column takes its place. */
  columns?: readonly FmcColumn<FmcLogRow>[];
  /** More filters; one with the key of a filter of the package takes its place. */
  filters?: readonly FmcCrudFilter[];
  /** What the filters open with; the input `initialFilters` wins over it. */
  initialFilters?: Readonly<Record<string, string>>;
  /**
   * Default `false`: the filters closed behind a button (`collapsibleFilters` of the CRUD page).
   * `initialFilters` of this configuration open it too, not only those of the address.
   */
  collapsibleFilters?: boolean;
  /**
   * Default `false`: the filters on two rows of a twelve column grid, the user first; the code has
   * a field only when the address sets it (the free search finds codes too).
   */
  filterGrid?: boolean;
  /** Rows per page at the start (default of the CRUD page: 50). */
  pageSize?: number;
}
