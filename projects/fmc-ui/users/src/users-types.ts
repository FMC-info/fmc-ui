import type { FmcCrudFilter, FmcCrudFormOptions, FmcCrudRowAction } from '@fmc/ui/crud';
import type { FmcColumn } from '@fmc/ui/table';

// Types of @fmc/ui/users (U25, AU13): no project domain (K06), the fields are those of `fmc_django.auth`

/** A user as the list gives it: the fields the page reads, the rest passes through. */
export interface FmcUserRow {
  id: number | string;
  is_active: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
  /** The login field when it is not the email (`fmcLoginField()`). */
  username?: string;
  email?: string | null;
  last_login?: string | null;
}

/** The signed-in user; the page does not ask for it, the project provides it. */
export interface FmcCurrentUser {
  id: number | string;
  is_superuser?: boolean;
}

/** Page configuration; everything is optional. */
export interface FmcUsersConfig<T extends FmcUserRow = FmcUserRow> {
  /** Resource as in `FmcCrudApi`; default `users/`. */
  path?: string;
  /** Title and subtitle; without a title the one of `FMC_USERS_TEXTS`. */
  title?: string;
  subtitle?: string;
  /** Extra columns, after name and email and before the status. */
  columns?: readonly FmcColumn<T>[];
  /** Extra filters, after the built-in ones. */
  filters?: readonly FmcCrudFilter[];
  /** Query parameter of the free search; default `search`, `false` = no search. */
  searchKey?: string | false;
  /** Status filter parameter (active `1`, disabled `0`); default `is_active`, `false` = none. */
  activeKey?: string | false;
  /** Email filter parameter (without `1`, with `0`); default `without_email`, `false` = none. */
  withoutEmailKey?: string | false;
  /** Create and edit form; its locked fields add to those of the page. */
  form?: FmcCrudFormOptions;
  /** Extra row actions, after the built-in ones. */
  rowActions?: readonly FmcCrudRowAction<T>[];
  /** Two-factor reset action; default `true`. */
  mfaReset?: boolean;
  /** Default `true`. */
  canCreate?: boolean;
  pageSize?: number;
  defaultOrdering?: string;
  /** User name in the dialogs; defaults to the login field value. */
  userName?: (row: T) => string;
}
