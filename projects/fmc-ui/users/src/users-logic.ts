import type { FmcLoginFieldView } from '@fmc/ui/auth';
import type { FmcCrudFilter } from '@fmc/ui/crud';
import type { FmcColumn } from '@fmc/ui/table';
import type { FmcUsersTexts } from '@fmc/ui/texts';
import type { FmcCurrentUser, FmcUserRow, FmcUsersConfig } from './users-types';

// Pure page rules: the server applies the same hierarchy, here it only disables buttons and says why (UI65)

/** Per row action, the reason the row cannot do it; `null` = allowed (UI65). */
export interface FmcUserRestrictions {
  edit: string | null;
  toggleActive: string | null;
  remove: string | null;
  resetPassword: string | null;
  mfaReset: string | null;
}

/** Same user: `1` and `'1'` are the same id; a missing id is nobody. */
export function fmcSameUser(
  a: number | string | null | undefined,
  b: number | string | null | undefined,
): boolean {
  if (a === null || a === undefined || b === null || b === undefined) return false;
  const left = String(a);
  return left !== '' && left === String(b);
}

/** Only a superuser touches a superuser; the self reason wins on the own row; no `currentUser` = not superuser. */
export function fmcUserRestrictions(
  row: FmcUserRow,
  currentUser: FmcCurrentUser | null,
  texts: FmcUsersTexts,
): FmcUserRestrictions {
  if (currentUser && fmcSameUser(row.id, currentUser.id)) {
    return {
      edit: null,
      toggleActive: texts.reasonSelfDisable,
      remove: texts.reasonSelfDelete,
      resetPassword: texts.reasonSelfReset,
      mfaReset: texts.reasonSelfMfa,
    };
  }
  if (row.is_superuser && !currentUser?.is_superuser) {
    const reason = texts.reasonSuperuser;
    return {
      edit: reason,
      toggleActive: reason,
      remove: reason,
      resetPassword: reason,
      mfaReset: reason,
    };
  }
  return { edit: null, toggleActive: null, remove: null, resetPassword: null, mfaReset: null };
}

/** Form fields to lock for the open record (`null` = creation), without duplicates. */
export function fmcLockedUserFields(
  currentUser: FmcCurrentUser | null,
  record: Readonly<Record<string, unknown>> | null,
  loginField: string,
): string[] {
  const locked = new Set<string>();
  if (!currentUser?.is_superuser) {
    locked.add('is_staff');
    locked.add('is_superuser');
  }
  const id = record?.['id'];
  const isSelf =
    currentUser !== null &&
    (typeof id === 'number' || typeof id === 'string') &&
    fmcSameUser(id, currentUser.id);
  if (isSelf) {
    for (const field of [loginField, 'email', 'is_active', 'is_superuser']) locked.add(field);
  }
  return [...locked];
}

/** As `normalize_email` of fmc-django: spaces around and capitals do not count, a missing email is empty. */
function normalizedEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** The edit adds, replaces or removes the email of `record` (`null` = creation, that asks nothing). */
export function fmcUserEmailChanges(
  values: Readonly<Record<string, unknown>>,
  record: Readonly<Record<string, unknown>> | null,
): boolean {
  if (!record || !('email' in values)) return false;
  return normalizedEmail(values['email']) !== normalizedEmail(record['email']);
}

export function fmcUsersColumns<T extends FmcUserRow>(
  login: FmcLoginFieldView,
  texts: FmcUsersTexts,
  extra: readonly FmcColumn<T>[] = [],
): FmcColumn<T>[] {
  const columns: FmcColumn<T>[] = [{ key: login.field, label: login.label, sortable: true }];
  if (login.field !== 'email') {
    columns.push({ key: 'email', label: texts.emailColumn, emptyLabel: texts.noEmail });
  }
  columns.push(
    ...extra,
    {
      key: 'is_active',
      label: texts.statusColumn,
      type: 'badge',
      trueLabel: texts.active,
      falseLabel: texts.disabled,
      falseVariant: 'warning',
    },
    { key: 'is_staff', label: texts.staffColumn, type: 'badge' },
    { key: 'is_superuser', label: texts.superuserColumn, type: 'badge' },
    { key: 'last_login', label: texts.lastLoginColumn, type: 'datetime', emptyLabel: texts.never },
  );
  return columns;
}

/** Query parameter of a filter: `false` removes it, empty means the default. */
function queryKey(given: string | false | undefined, fallback: string): string | null {
  if (given === false) return null;
  return given || fallback;
}

export function fmcUsersFilters(
  login: FmcLoginFieldView,
  texts: FmcUsersTexts,
  config: Pick<FmcUsersConfig, 'filters' | 'searchKey' | 'activeKey' | 'withoutEmailKey'> = {},
): FmcCrudFilter[] {
  const filters: FmcCrudFilter[] = [];

  const search = queryKey(config.searchKey, 'search');
  if (search) {
    // U27: no visible label, the placeholder also names the field
    filters.push({
      key: search,
      label: texts.searchPlaceholder,
      type: 'search',
      placeholder: texts.searchPlaceholder,
    });
  }

  const active = queryKey(config.activeKey, 'is_active');
  if (active) {
    filters.push({
      key: active,
      label: texts.statusColumn,
      type: 'select',
      emptyLabel: texts.statusAny,
      options: [
        { value: '1', label: texts.active },
        { value: '0', label: texts.disabled },
      ],
    });
  }

  // With email as login field every user has one: the filter would be pointless
  const withoutEmail = queryKey(config.withoutEmailKey, 'without_email');
  if (withoutEmail && login.field !== 'email') {
    filters.push({
      key: withoutEmail,
      label: texts.emailColumn,
      type: 'select',
      emptyLabel: texts.emailAny,
      options: [
        { value: '1', label: texts.emailWithout },
        { value: '0', label: texts.emailWith },
      ],
    });
  }

  filters.push(...(config.filters ?? []));
  return filters;
}
