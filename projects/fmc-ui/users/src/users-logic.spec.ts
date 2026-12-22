import { FMC_AUTH_TEXTS_EN, fmcLoginFieldView } from '@fmc/ui/auth';
import type { FmcCrudFilter } from '@fmc/ui/crud';
import type { FmcColumn } from '@fmc/ui/table';
import { MARKED_USERS_TEXTS as T } from './test-texts';
import {
  fmcLockedUserFields,
  fmcSameUser,
  fmcUserEmailChanges,
  fmcUserRestrictions,
  fmcUsersColumns,
  fmcUsersFilters,
} from './users-logic';
import type { FmcCurrentUser, FmcUserRow } from './users-types';

const EMAIL_LOGIN = fmcLoginFieldView('email', FMC_AUTH_TEXTS_EN);
const USERNAME_LOGIN = fmcLoginFieldView('username', FMC_AUTH_TEXTS_EN);

const user = (id: number | string, over: Partial<FmcUserRow> = {}): FmcUserRow => ({
  id,
  is_active: true,
  ...over,
});

const ME_SUPER: FmcCurrentUser = { id: 1, is_superuser: true };
const ME_STAFF: FmcCurrentUser = { id: 5, is_superuser: false };
const NO_RESTRICTION = {
  edit: null,
  toggleActive: null,
  remove: null,
  resetPassword: null,
  mfaReset: null,
};
const ALL_SUPERUSER = {
  edit: T.reasonSuperuser,
  toggleActive: T.reasonSuperuser,
  remove: T.reasonSuperuser,
  resetPassword: T.reasonSuperuser,
  mfaReset: T.reasonSuperuser,
};
const ALL_SELF = {
  edit: null,
  toggleActive: T.reasonSelfDisable,
  remove: T.reasonSelfDelete,
  resetPassword: T.reasonSelfReset,
  mfaReset: T.reasonSelfMfa,
};

describe('fmcSameUser', () => {
  it('compares an id as a number or as a text: 1 and "1" are the same user', () => {
    expect(fmcSameUser(1, 1)).toBe(true);
    expect(fmcSameUser(1, '1')).toBe(true);
    expect(fmcSameUser('1', 1)).toBe(true);
    expect(fmcSameUser('7f3a', '7f3a')).toBe(true);
  });

  it('tells two users apart', () => {
    expect(fmcSameUser(1, 2)).toBe(false);
    expect(fmcSameUser('1', 2)).toBe(false);
    expect(fmcSameUser('a', 'A')).toBe(false);
    expect(fmcSameUser(1, 10)).toBe(false);
  });

  it('never matches a missing id, not even with another missing id', () => {
    expect(fmcSameUser(null, null)).toBe(false);
    expect(fmcSameUser(undefined, undefined)).toBe(false);
    expect(fmcSameUser(null, 1)).toBe(false);
    expect(fmcSameUser(1, undefined)).toBe(false);
    expect(fmcSameUser(0, null)).toBe(false);
    expect(fmcSameUser('', '')).toBe(false);
  });
});

describe('fmcUserEmailChanges', () => {
  it('sees an email added, replaced or removed', () => {
    expect(fmcUserEmailChanges({ email: 'a@x.it' }, { id: 2, email: null })).toBe(true);
    expect(fmcUserEmailChanges({ email: 'b@x.it' }, { id: 2, email: 'a@x.it' })).toBe(true);
    expect(fmcUserEmailChanges({ email: '' }, { id: 2, email: 'a@x.it' })).toBe(true);
    expect(fmcUserEmailChanges({ email: null }, { id: 2, email: 'a@x.it' })).toBe(true);
  });

  it('compares as the server does: capitals, spaces around and the kind of empty do not count', () => {
    expect(fmcUserEmailChanges({ email: ' A@X.it ' }, { id: 2, email: 'a@x.it' })).toBe(false);
    expect(fmcUserEmailChanges({ email: '' }, { id: 2, email: null })).toBe(false);
    expect(fmcUserEmailChanges({ email: null }, { id: 2 })).toBe(false);
  });

  it('asks nothing for a creation, nor for a form without the email', () => {
    expect(fmcUserEmailChanges({ email: 'a@x.it' }, null)).toBe(false);
    expect(fmcUserEmailChanges({ username: 'b' }, { id: 2, email: 'a@x.it' })).toBe(false);
  });
});

describe('fmcUserRestrictions', () => {
  it('lets a superuser do everything on another user and on another superuser', () => {
    expect(fmcUserRestrictions(user(2), ME_SUPER, T)).toEqual(NO_RESTRICTION);
    expect(fmcUserRestrictions(user(3, { is_superuser: true }), ME_SUPER, T)).toEqual(
      NO_RESTRICTION,
    );
  });

  it('lets staff do everything on a user who is not a superuser', () => {
    expect(fmcUserRestrictions(user(2, { is_staff: true }), ME_STAFF, T)).toEqual(NO_RESTRICTION);
  });

  it('gives every action the reason «only a superuser» on a superuser, for who is not one', () => {
    const row = user(3, { is_superuser: true });
    expect(fmcUserRestrictions(row, ME_STAFF, T)).toEqual(ALL_SUPERUSER);
    expect(fmcUserRestrictions(row, { id: 5 }, T)).toEqual(ALL_SUPERUSER);
  });

  it('treats a missing current user as one who is not a superuser, and who is nobody', () => {
    expect(fmcUserRestrictions(user(3, { is_superuser: true }), null, T)).toEqual(ALL_SUPERUSER);
    expect(fmcUserRestrictions(user(2), null, T)).toEqual(NO_RESTRICTION);
  });

  it('refuses on oneself everything but the edit, with a reason for each action', () => {
    expect(fmcUserRestrictions(user(1, { is_superuser: true }), ME_SUPER, T)).toEqual(ALL_SELF);
    expect(fmcUserRestrictions(user(5), ME_STAFF, T)).toEqual(ALL_SELF);
  });

  it('knows oneself when the id is a number on one side and a text on the other', () => {
    expect(fmcUserRestrictions(user('1', { is_superuser: true }), ME_SUPER, T)).toEqual(ALL_SELF);
    expect(fmcUserRestrictions(user(5), { id: '5' }, T)).toEqual(ALL_SELF);
  });

  it('gives the reason of oneself before the one of the superuser, and lets oneself edit', () => {
    expect(fmcUserRestrictions(user(1, { is_superuser: true }), { id: 1 }, T)).toEqual(ALL_SELF);
  });

  it('gives the reasons from the texts it is given', () => {
    const own = { ...T, reasonSuperuser: 'Solo un superuser.' };
    expect(fmcUserRestrictions(user(3, { is_superuser: true }), ME_STAFF, own).edit).toBe(
      'Solo un superuser.',
    );
  });

  it('points the reason of the password reset to the change of one’s own password', () => {
    // The reason is not a flat refusal: it says where to do it
    expect(fmcUserRestrictions(user(1), ME_SUPER, T).resetPassword).toBe('«reasonSelfReset»');
  });
});

describe('fmcLockedUserFields', () => {
  const locked = (
    current: FmcCurrentUser | null,
    record: Record<string, unknown> | null,
    login = 'username',
  ): string[] => fmcLockedUserFields(current, record, login).slice().sort();

  it('locks nothing for a superuser who creates a user or edits another one', () => {
    expect(locked(ME_SUPER, null)).toEqual([]);
    expect(locked(ME_SUPER, { id: 2, username: 'rossi' })).toEqual([]);
  });

  it('locks the roles in the creation when who is signed in is not a superuser', () => {
    expect(locked(ME_STAFF, null)).toEqual(['is_staff', 'is_superuser']);
    expect(locked(null, null)).toEqual(['is_staff', 'is_superuser']);
  });

  it('locks the roles when staff edits another user', () => {
    expect(locked(ME_STAFF, { id: 2 })).toEqual(['is_staff', 'is_superuser']);
  });

  it('locks the access field, the email, the status and the superuser flag on oneself', () => {
    expect(locked(ME_SUPER, { id: 1 })).toEqual(['email', 'is_active', 'is_superuser', 'username']);
  });

  it('names the access field the project uses, once even when it is the email', () => {
    expect(locked(ME_SUPER, { id: 1 }, 'email')).toEqual(['email', 'is_active', 'is_superuser']);
    expect(locked(ME_SUPER, { id: 1 }, 'login_name')).toEqual([
      'email',
      'is_active',
      'is_superuser',
      'login_name',
    ]);
  });

  it('adds the staff flag when who edits oneself is not a superuser', () => {
    expect(locked(ME_STAFF, { id: 5 })).toEqual([
      'email',
      'is_active',
      'is_staff',
      'is_superuser',
      'username',
    ]);
  });

  it('knows oneself from an id of the other type', () => {
    expect(locked(ME_SUPER, { id: '1' })).toContain('is_active');
    expect(locked({ id: '1', is_superuser: true }, { id: 1 })).toContain('is_active');
  });

  it('does not take a record without an id (a copy, a prefill) for oneself', () => {
    expect(locked(ME_SUPER, { username: 'rossi' })).toEqual([]);
    expect(locked(ME_SUPER, { id: null })).toEqual([]);
  });

  it('never repeats a field', () => {
    const fields = fmcLockedUserFields(ME_STAFF, { id: 5 }, 'email');
    expect(new Set(fields).size).toBe(fields.length);
  });
});

describe('fmcUsersColumns', () => {
  const keys = (columns: readonly FmcColumn<FmcUserRow>[]): string[] => columns.map((c) => c.key);
  const column = (columns: readonly FmcColumn<FmcUserRow>[], key: string): FmcColumn<FmcUserRow> =>
    columns.find((c) => c.key === key)!;
  const PROJECT: FmcColumn<FmcUserRow> = { key: 'first_name', label: 'First name' };
  const OTHER: FmcColumn<FmcUserRow> = { key: 'company', label: 'Company' };

  it('starts with the email, once, when it is the access field', () => {
    expect(keys(fmcUsersColumns(EMAIL_LOGIN, T))).toEqual([
      'email',
      'is_active',
      'is_staff',
      'is_superuser',
      'last_login',
    ]);
  });

  it('puts the email after the username when the access field is another one', () => {
    expect(keys(fmcUsersColumns(USERNAME_LOGIN, T))).toEqual([
      'username',
      'email',
      'is_active',
      'is_staff',
      'is_superuser',
      'last_login',
    ]);
  });

  it('puts the columns of the project after the name and the email, before the status', () => {
    expect(keys(fmcUsersColumns(USERNAME_LOGIN, T, [PROJECT, OTHER]))).toEqual([
      'username',
      'email',
      'first_name',
      'company',
      'is_active',
      'is_staff',
      'is_superuser',
      'last_login',
    ]);
    expect(keys(fmcUsersColumns(EMAIL_LOGIN, T, [PROJECT])).slice(0, 2)).toEqual([
      'email',
      'first_name',
    ]);
  });

  it('keeps the columns of the project as they are', () => {
    const columns = fmcUsersColumns(EMAIL_LOGIN, T, [PROJECT]);
    expect(column(columns, 'first_name')).toBe(PROJECT);
  });

  it('labels the access field with the one of the login and makes it sortable', () => {
    const email = fmcUsersColumns(EMAIL_LOGIN, T)[0];
    expect(email.label).toBe(EMAIL_LOGIN.label);
    expect(email.sortable).toBe(true);
    const name = fmcUsersColumns(USERNAME_LOGIN, T)[0];
    expect(name.label).toBe(USERNAME_LOGIN.label);
    expect(name.sortable).toBe(true);
  });

  it('says «no email» in the email column of who has none, when it is not the access field', () => {
    const columns = fmcUsersColumns(USERNAME_LOGIN, T);
    expect(column(columns, 'email').label).toBe('«emailColumn»');
    expect(column(columns, 'email').emptyLabel).toBe('«noEmail»');
  });

  it('shows the status as a badge with the texts of active and disabled', () => {
    const status = column(fmcUsersColumns(EMAIL_LOGIN, T), 'is_active');
    expect(status.label).toBe('«statusColumn»');
    expect(status.type).toBe('badge');
    expect(status.trueLabel).toBe('«active»');
    expect(status.falseLabel).toBe('«disabled»');
  });

  it('shows staff and superuser as yes or no badges', () => {
    const columns = fmcUsersColumns(EMAIL_LOGIN, T);
    expect(column(columns, 'is_staff')).toMatchObject({ label: '«staffColumn»', type: 'badge' });
    expect(column(columns, 'is_superuser')).toMatchObject({
      label: '«superuserColumn»',
      type: 'badge',
    });
  });

  it('shows the last sign-in as a date and time, «never» when it is empty', () => {
    const last = column(fmcUsersColumns(EMAIL_LOGIN, T), 'last_login');
    expect(last.label).toBe('«lastLoginColumn»');
    expect(last.type).toBe('datetime');
    expect(last.emptyLabel).toBe('«never»');
  });

  it('does not change the columns it is given', () => {
    const extra = [PROJECT];
    fmcUsersColumns(EMAIL_LOGIN, T, extra);
    expect(extra).toEqual([PROJECT]);
  });
});

describe('fmcUsersFilters', () => {
  const byKey = (filters: readonly FmcCrudFilter[], key: string): FmcCrudFilter =>
    filters.find((f) => f.key === key)!;
  const EXTRA: FmcCrudFilter = { key: 'company', label: 'Company' };

  it('has the search and the status when the access field is the email', () => {
    const filters = fmcUsersFilters(EMAIL_LOGIN, T);
    expect(filters.map((f) => f.key)).toEqual(['search', 'is_active']);
  });

  it('has a free search with no visible label (U27) that names itself with the placeholder', () => {
    const search = byKey(fmcUsersFilters(EMAIL_LOGIN, T), 'search');
    expect(search.type).toBe('search');
    expect(search.placeholder).toBe('«searchPlaceholder»');
  });

  it('filters the status: active is 1 and disabled is 0', () => {
    const status = byKey(fmcUsersFilters(EMAIL_LOGIN, T), 'is_active');
    expect(status.type).toBe('select');
    expect(status.label).toBe('«statusColumn»');
    expect(status.emptyLabel).toBe('«statusAny»');
    expect(status.options).toEqual([
      { value: '1', label: '«active»' },
      { value: '0', label: '«disabled»' },
    ]);
  });

  it('adds the email filter when the access field is not the email: without is 1, with is 0', () => {
    const filters = fmcUsersFilters(USERNAME_LOGIN, T);
    expect(filters.map((f) => f.key)).toEqual(['search', 'is_active', 'without_email']);
    const email = byKey(filters, 'without_email');
    expect(email.type).toBe('select');
    expect(email.label).toBe('«emailColumn»');
    expect(email.emptyLabel).toBe('«emailAny»');
    expect(email.options).toEqual([
      { value: '1', label: '«emailWithout»' },
      { value: '0', label: '«emailWith»' },
    ]);
  });

  it('puts the filters of the project last', () => {
    const filters = fmcUsersFilters(USERNAME_LOGIN, T, { filters: [EXTRA] });
    expect(filters.map((f) => f.key)).toEqual(['search', 'is_active', 'without_email', 'company']);
    expect(filters.at(-1)).toBe(EXTRA);
  });

  it('uses the query keys of the configuration', () => {
    const filters = fmcUsersFilters(USERNAME_LOGIN, T, {
      searchKey: 'q',
      activeKey: 'active',
      withoutEmailKey: 'no_email',
    });
    expect(filters.map((f) => f.key)).toEqual(['q', 'active', 'no_email']);
  });

  it('takes a filter away with false', () => {
    expect(fmcUsersFilters(USERNAME_LOGIN, T, { searchKey: false }).map((f) => f.key)).toEqual([
      'is_active',
      'without_email',
    ]);
    expect(fmcUsersFilters(USERNAME_LOGIN, T, { activeKey: false }).map((f) => f.key)).toEqual([
      'search',
      'without_email',
    ]);
    expect(
      fmcUsersFilters(USERNAME_LOGIN, T, { withoutEmailKey: false }).map((f) => f.key),
    ).toEqual(['search', 'is_active']);
    expect(
      fmcUsersFilters(USERNAME_LOGIN, T, {
        searchKey: false,
        activeKey: false,
        withoutEmailKey: false,
        filters: [EXTRA],
      }),
    ).toEqual([EXTRA]);
  });

  it('never has the email filter when the access field is the email, whatever the key', () => {
    const filters = fmcUsersFilters(EMAIL_LOGIN, T, { withoutEmailKey: 'no_email' });
    expect(filters.map((f) => f.key)).toEqual(['search', 'is_active']);
  });
});
