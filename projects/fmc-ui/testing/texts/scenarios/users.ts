import type { FmcFormMetadata } from '@fmc/ui/meta-form';
import { FmcTemporaryPassword, FmcUsersPage, type FmcUserRow } from '@fmc/ui/users';
import type { Scenario, ScenarioContext } from '../scenario';
import { must, mustAll, typeInto } from './helpers';

// Users panel scenarios; names, emails and the password are marked data (‹...›)

type Row = FmcUserRow & { username: string };

const row = (id: number, name: string, over: Partial<Row> = {}): Row => ({
  id,
  username: `‹${name}›`,
  email: `‹${name}@example.com›`,
  is_active: true,
  is_staff: true,
  is_superuser: false,
  last_login: '2026-11-30T09:30:00Z',
  ...over,
});

const ROWS: Row[] = [
  row(1, 'admin', { is_superuser: true }),
  row(2, 'rossi'),
  row(3, 'bianchi', { is_active: false, is_staff: false, email: null, last_login: null }),
  row(4, 'verdi', { is_superuser: true }),
];
const ME_SUPERUSER = { id: 1, is_superuser: true };
const ME_STAFF = { id: 2, is_superuser: false };

const TEMP = ['‹Zq7m', 'Wk3x', 'Pd9v›'].join('-');
const OWN = ['‹Mia', 'Chiave›'].join('-');

const META: FmcFormMetadata = {
  actions: {
    POST: {
      username: { type: 'string', required: true, label: '‹Username›', max_length: 150 },
      email: { type: 'email', label: '‹Email address›', max_length: 254 },
    },
    PUT: {
      username: { type: 'string', required: true, label: '‹Username›', max_length: 150 },
      email: { type: 'email', label: '‹Email address›', max_length: 254 },
      is_active: { type: 'boolean', label: '‹Active›' },
    },
  },
};

const isList = (r: { method: string; url: string }) => r.method === 'GET' && r.url === 'api/users/';
const NO_CONTENT = { status: 204, statusText: 'No content' };

/** Marked text of a token label, as the scenario sees it in an attribute. */
const mark = (token: string, key: string): string => `«${token}.${key}»`;
const users = (key: string): string => mark('FMC_USERS_TEXTS', key);
const table = (key: string): string => mark('FMC_TABLE_TEXTS', key);

function server(ctx: ScenarioContext) {
  return {
    async list(rows: readonly Row[] = ROWS): Promise<void> {
      ctx.http.expectOne(isList).flush({ count: rows.length, results: rows });
      await ctx.settle();
    },
    /** Answers the list if the page reloaded it (not every action does). */
    async listIfAsked(rows: readonly Row[] = ROWS): Promise<void> {
      for (const request of ctx.http.match(isList)) {
        request.flush({ count: rows.length, results: rows });
      }
      await ctx.settle();
    },
    async answer(
      match: { method: string; url: string },
      body: object | null,
      status = 200,
    ): Promise<void> {
      const request = ctx.http.expectOne(match);
      if (status === 204) request.flush(null, NO_CONTENT);
      else if (status >= 400) request.flush(body ?? {}, { status, statusText: 'Refused' });
      else request.flush(body ?? {});
      await ctx.settle();
    },
  };
}

const usersPage: Scenario = {
  component: 'FmcUsersPage',
  async run(ctx) {
    const api = server(ctx);

    // The login field comes from the server: the list is not requested until it arrives
    let fixture = await ctx.mount(FmcUsersPage, { currentUser: ME_SUPERUSER });
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('waiting for the access field');
    await api.answer({ method: 'GET', url: 'api/auth/config/' }, { login_field: 'username' });
    await api.list();
    await ctx.check(
      'the list: access field, email, status, roles, last sign-in, filters, the actions off on oneself with the reason',
    );
    for (const filter of mustAll(root, '.fmc-crud-filters [role="combobox"]')) {
      filter.click();
      await ctx.check('the list of a filter is open');
    }
    must(root, '.fmc-crud-filters [aria-expanded="true"]').click();
    await ctx.settle();

    const rowAt = (index: number) => mustAll(root, 'tbody tr.fmc-table-row')[index];
    const action = (index: number, label: string) =>
      must<HTMLButtonElement>(rowAt(index), `button[aria-label="${label}"]`);
    const confirm = () => must<HTMLButtonElement>(root, 'dialog[open] .fmc-confirm-dialog-confirm');
    const cancel = () => must<HTMLButtonElement>(root, 'dialog[open] .fmc-confirm-dialog-cancel');
    const press = async (button: HTMLButtonElement): Promise<void> => {
      button.click();
      await ctx.settle();
    };
    const ask = async (index: number, label: string): Promise<void> => {
      await press(action(index, label));
      must(root, 'dialog[open] .fmc-confirm-dialog-confirm');
    };
    // Delete and reset ask the password of who acts
    const typeOwnPassword = async (): Promise<void> => {
      typeInto(must<HTMLInputElement>(root, 'dialog[open] .fmc-users-own-password input'), OWN);
      await ctx.settle();
    };
    const closePassword = () =>
      press(must<HTMLButtonElement>(root, 'fmc-temporary-password .fmc-dialog-close'));
    const patch = (id: number) => ({ method: 'PATCH', url: `api/users/${id}/` });
    const remove = (id: number) => ({ method: 'DELETE', url: `api/users/${id}/` });
    const reset = (id: number) => ({ method: 'POST', url: `api/users/${id}/reset-password/` });

    await ask(1, users('actionDisable'));
    await ctx.check('asking to disable a user');
    await press(confirm());
    await api.answer(patch(2), { detail: 'Traceback: boom' }, 500);
    await ctx.check('disabling failed: the generic text inside the window');
    await press(confirm());
    await api.answer(patch(2), { ...ROWS[1], is_active: false });
    await api.list([ROWS[0], { ...ROWS[1], is_active: false }, ROWS[2], ROWS[3]]);
    await ctx.check('disabled: a toast says so');

    await ask(2, users('actionEnable'));
    await ctx.check('asking to enable a user');
    await press(confirm());
    await api.answer(patch(3), { ...ROWS[2], is_active: true });
    await api.list();
    await ctx.check('enabled: a toast says so');

    await ask(2, users('actionResetPassword'));
    await ctx.check('asking to reset the password of a user without email');
    await press(cancel());
    await ask(1, users('actionResetPassword'));
    await ctx.check('asking to reset the password of a user with an email: the last resort');
    await press(confirm());
    await ctx.check('the password of who acts is missing: the text under the field');
    await typeOwnPassword();
    await press(confirm());
    await api.answer(reset(2), { current_password: ['‹Invalid password.›'] }, 400);
    await ctx.check('a wrong password of who acts: the server text under the field');
    await typeOwnPassword();
    await press(confirm());
    await api.answer(reset(2), { temporary_password: TEMP });
    await ctx.check('the window of the temporary password');
    await closePassword();
    await api.listIfAsked();

    await ask(1, users('actionMfaReset'));
    await ctx.check('asking to unlock the two-step verification');
    await typeOwnPassword();
    await press(confirm());
    await api.answer({ method: 'POST', url: 'api/users/2/mfa-reset/' }, null, 204);
    await api.list();
    await ctx.check('unlocked: a toast says so');

    const traces = { detail: '‹The user has left traces›', code: 'user_has_traces' };
    await ask(1, table('delete'));
    await ctx.check('asking to delete a user, with the password of who acts');
    await typeOwnPassword();
    await press(confirm());
    await api.answer(remove(2), traces, 409);
    await ctx.check('the user left traces: the same window proposes to disable');
    await press(cancel());

    await ask(2, table('delete'));
    await typeOwnPassword();
    await press(confirm());
    await api.answer(remove(3), traces, 409);
    await ctx.check('the user left traces and is already disabled: nothing to propose');
    await press(cancel());

    await ask(1, table('delete'));
    await typeOwnPassword();
    await press(confirm());
    await api.answer(remove(2), traces, 409);
    await press(confirm());
    await api.answer(patch(2), { ...ROWS[1], is_active: false });
    await api.list();
    await ask(1, table('delete'));
    await typeOwnPassword();
    await press(confirm());
    await api.answer(remove(2), null, 204);
    await api.list([ROWS[0], ROWS[2], ROWS[3]]);
    await ctx.check('deleted: a toast says so');

    await press(must<HTMLButtonElement>(root, '.fmc-crud-new'));
    ctx.http.expectOne({ method: 'OPTIONS', url: 'api/users/' }).flush(META);
    await ctx.settle();
    await ctx.check('the form to create a user');
    typeInto(must<HTMLInputElement>(root, '.fmc-form-dialog [id$="-username"]'), '‹nuovo›');
    await ctx.settle();
    await press(must<HTMLButtonElement>(root, '.fmc-meta-submit'));
    await api.answer(
      { method: 'POST', url: 'api/users/' },
      { ...row(9, 'nuovo'), temporary_password: TEMP },
    );
    await api.list();
    await ctx.check('a user created: the window of the temporary password');
    await closePassword();

    await press(must<HTMLButtonElement>(rowAt(1), `button[aria-label="${table('edit')}"]`));
    ctx.http.expectOne({ method: 'OPTIONS', url: 'api/users/2/' }).flush(META);
    await ctx.settle();
    await ctx.check('the form to edit a user');
    typeInto(must<HTMLInputElement>(root, '.fmc-form-dialog [id$="-email"]'), 'new@example.com');
    await ctx.settle();
    await ctx.check('another email: the form asks the password of who acts');
    await press(must<HTMLButtonElement>(root, '.fmc-meta-submit'));
    await ctx.check('the password of who acts is missing: the text under the field of the form');
    typeInto(must<HTMLInputElement>(root, '.fmc-form-dialog [id$="-current_password"]'), OWN);
    await ctx.settle();
    await press(must<HTMLButtonElement>(root, '.fmc-meta-submit'));
    await api.answer(patch(2), { current_password: ['‹Invalid password.›'] }, 400);
    await ctx.check('a wrong password of who acts: the server text under the field of the form');
    fixture.destroy();

    // UI65: a non-superuser sees every action off on a superuser, with the reason
    fixture = await ctx.mount(FmcUsersPage, { currentUser: ME_STAFF });
    await api.list();
    await ctx.check('who is signed in is not a superuser: the actions off on a superuser');
    fixture.destroy();

    // The page is left while a reset is on its way: the toast names the user and what is lost
    fixture = await ctx.mount(FmcUsersPage, { currentUser: ME_SUPERUSER });
    await api.list();
    const last = fixture.nativeElement as HTMLElement;
    const row2 = mustAll(last, 'tbody tr.fmc-table-row')[2];
    must<HTMLButtonElement>(row2, `button[aria-label="${users('actionResetPassword')}"]`).click();
    await ctx.settle();
    typeInto(must<HTMLInputElement>(last, 'dialog[open] .fmc-users-own-password input'), OWN);
    must<HTMLButtonElement>(last, 'dialog[open] .fmc-confirm-dialog-confirm').click();
    await ctx.settle();
    const away = ctx.http.expectOne(reset(3));
    fixture.destroy();
    away.flush({ temporary_password: TEMP });
    await ctx.check('left during a reset: a toast says that the password is lost');
  },
};

const temporaryPassword: Scenario = {
  component: 'FmcTemporaryPassword',
  async run(ctx) {
    const fixture = await ctx.mount(FmcTemporaryPassword, { password: TEMP, user: '‹Rossi›' });
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('the window opened, with the name of the user');
    fixture.componentRef.setInput('user', '');
    await ctx.check('the window opened, without a name');

    const copy = (): HTMLButtonElement =>
      mustAll<HTMLButtonElement>(root, 'dialog button').find((b) =>
        (b.textContent ?? '').includes(users('copy')),
      )!;
    try {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async () => undefined },
        configurable: true,
      });
      copy().click();
      await ctx.check('the password was copied');
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async () => {
            throw new Error('denied');
          },
        },
        configurable: true,
      });
      copy().click();
      await ctx.check('the copy failed: the password stays to read and select');
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  },
};

export const usersScenarios: readonly Scenario[] = [usersPage, temporaryPassword];
