import { HttpContext, HttpContextToken, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FMC_LOGIN_FIELD } from '@fmc/ui/auth';
import { FmcCrudPage } from '@fmc/ui/crud';
import { FmcToastService } from '@fmc/ui/feedback';
import { FmcMetaForm, type FmcFormMetadata } from '@fmc/ui/meta-form';
import { chooseOption, optionLabels } from '@fmc/ui/testing';
import { FMC_USERS_TEXTS } from '@fmc/ui/texts';
import { FmcTemporaryPassword } from './temporary-password';
import { browserTraces, holdsSecret, MARKED_USERS_TEXTS } from './test-texts';
import { FmcUsersPage } from './users-page';
import type { FmcCurrentUser, FmcUserRow, FmcUsersConfig } from './users-types';

interface User extends FmcUserRow {
  first_name?: string;
}

const user = (id: number, username: string, over: Partial<User> = {}): User => ({
  id,
  username,
  email: `${username}@example.com`,
  is_active: true,
  is_staff: true,
  is_superuser: false,
  last_login: '2026-11-30T09:30:00Z',
  ...over,
});

const ADMIN = user(1, 'admin', { is_superuser: true });
const ROSSI = user(2, 'rossi');
const BIANCHI = user(3, 'bianchi', {
  is_active: false,
  is_staff: false,
  email: null,
  last_login: null,
});
const VERDI = user(4, 'verdi', { is_superuser: true, last_login: null });
const ROWS = [ADMIN, ROSSI, BIANCHI, VERDI];

const ME_SUPER: FmcCurrentUser = { id: 1, is_superuser: true };
const ME_STAFF: FmcCurrentUser = { id: 2, is_superuser: false };

// Fake values built in pieces: not real secrets, but they must behave like them
const TEMP = ['Zq7m', 'Wk3x', 'Pd9v'].join('-');
const TEMP_2 = ['Hn4c', 'Ry8t', 'Lb2s'].join('-');
// The password of the staff member who acts, asked by delete and reset (fmc-django 0.7.2)
const OWN = ['Mia', 'Chiave', '42'].join('-');
const CREATED = user(9, 'nuovo', { last_login: null });

const META: FmcFormMetadata = {
  actions: {
    POST: {
      username: { type: 'string', required: true, label: 'Username', max_length: 150 },
      email: { type: 'email', label: 'Email address', max_length: 254 },
      first_name: { type: 'string', label: 'First name', max_length: 50 },
      is_staff: { type: 'boolean', label: 'Staff' },
      is_superuser: { type: 'boolean', label: 'Superuser' },
    },
    PUT: {
      username: { type: 'string', required: true, label: 'Username', max_length: 150 },
      email: { type: 'email', label: 'Email address', max_length: 254 },
      first_name: { type: 'string', label: 'First name', max_length: 50 },
      is_active: { type: 'boolean', label: 'Active' },
      is_staff: { type: 'boolean', label: 'Staff' },
      is_superuser: { type: 'boolean', label: 'Superuser' },
    },
  },
};

const MARK = new HttpContextToken<string>(() => 'none');
const NO_CONTENT = { status: 204, statusText: 'No Content' };
const refusal = (status: number) => ({ status, statusText: 'Refused' });

@Component({
  imports: [FmcUsersPage],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (alive()) {
      <fmc-users-page
        [currentUser]="current()"
        [config]="config()"
        [context]="context()"
        [initialFilters]="initialFilters()"
        (saved)="saved.push($event)"
        (rowAction)="actions.push([$event.action.key, $event.row.id])"
      />
    }
  `,
})
class Host {
  readonly alive = signal(true);
  readonly current = signal<FmcCurrentUser | null>(ME_SUPER);
  readonly config = signal<FmcUsersConfig<User>>({});
  readonly context = signal<HttpContext | null>(null);
  readonly initialFilters = signal<Record<string, string> | null>(null);
  readonly saved: unknown[] = [];
  readonly actions: [string, number | string][] = [];
  readonly page = viewChild.required(FmcUsersPage);
}

interface Options {
  login?: 'email' | 'username' | null;
  current?: FmcCurrentUser | null;
  config?: FmcUsersConfig<User>;
  context?: HttpContext;
  initialFilters?: Record<string, string>;
}

describe('@fmc/ui/users, FmcUsersPage', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let http: HttpTestingController;
  let consoleSpies: { mockRestore(): void }[] = [];
  let consoleCalls: unknown[][] = [];
  let restoreClipboard: () => void = () => undefined;
  let seenForms: object[] = [];

  const root = () => fixture?.nativeElement as HTMLElement;
  const q = <E extends Element = HTMLElement>(selector: string, within: ParentNode = root()) =>
    within.querySelector(selector) as E;
  const qa = <E extends Element = HTMLElement>(selector: string, within: ParentNode = root()) =>
    Array.from(within.querySelectorAll(selector)) as E[];
  const text = (element: Element | null | undefined) =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await wait(0);
    }
    fixture.detectChanges();
  }

  async function create(options: Options = {}): Promise<void> {
    const login = options.login === undefined ? 'username' : options.login;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: FMC_USERS_TEXTS, useValue: MARKED_USERS_TEXTS },
        ...(login ? [{ provide: FMC_LOGIN_FIELD, useValue: login }] : []),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    seenForms = [];
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    host.current.set(options.current === undefined ? ME_SUPER : options.current);
    host.config.set(options.config ?? {});
    host.context.set(options.context ?? null);
    host.initialFilters.set(options.initialFilters ?? null);
    document.body.appendChild(root());
    await settle();
  }

  async function destroyPage(): Promise<void> {
    host.alive.set(false);
    await settle();
  }

  const isList = (r: { method: string; url: string }) =>
    r.method === 'GET' && r.url === 'api/users/';
  const listRequest = (): TestRequest => http.expectOne(isList);

  /** Answers the list; `check` inspects the request before the answer. */
  async function answerList(
    rows: readonly User[] = ROWS,
    check: (request: TestRequest) => void = () => undefined,
  ): Promise<void> {
    const request = listRequest();
    check(request);
    request.flush({ count: rows.length, results: rows });
    await settle();
  }

  /** Answers every list asked, if any (an action may or may not reload it). */
  async function drainLists(rows: readonly User[] = ROWS): Promise<number> {
    const requests = http.match(isList);
    for (const request of requests) request.flush({ count: rows.length, results: rows });
    await settle();
    return requests.length;
  }

  async function open(options: Options = {}, rows: readonly User[] = ROWS): Promise<void> {
    await create(options);
    await answerList(rows);
  }

  const bodyRows = () => qa<HTMLTableRowElement>('tbody tr.fmc-table-row');
  const rowOf = (name: string) => bodyRows().find((row) => text(row.querySelector('td')) === name)!;
  const cellsOf = (name: string) => qa('td', rowOf(name)).map((cell) => text(cell));
  const headers = () => qa('thead th').map((th) => text(th));
  const button = (within: ParentNode, label: string) =>
    within.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  /** UI65: the reason an action is off, as mouse and screen-reader users read it. */
  function reasonOf(target: HTMLButtonElement): { tip: string | null; spoken: string | null } {
    const wrapper = target.closest('.fmc-disabled-reason');
    const id = target.getAttribute('aria-describedby');
    return {
      tip: wrapper?.getAttribute('data-tip') ?? null,
      spoken: id ? text(document.getElementById(id)) : null,
    };
  }
  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };
  const typeInto = async (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  };
  /** Picks a select option by its text. */
  const pick = async (select: HTMLElement, label: string) => {
    chooseOption(select, label);
    await settle();
  };
  const statusSelect = () => qa('.fmc-crud-filters [role="combobox"]')[0];
  const emailSelect = () => qa('.fmc-crud-filters [role="combobox"]')[1];
  const newButton = () => q<HTMLButtonElement>('.fmc-crud-new');

  const openDialogs = () => qa<HTMLDialogElement>('dialog[open]');
  const confirmDialog = () =>
    openDialogs().find((d) => d.querySelector('.fmc-confirm-dialog-confirm'));
  const confirmButton = () => q<HTMLButtonElement>('.fmc-confirm-dialog-confirm', confirmDialog()!);
  const cancelButton = () => q<HTMLButtonElement>('.fmc-confirm-dialog-cancel', confirmDialog()!);
  const dialogTitle = () => text(q('.fmc-dialog-title', confirmDialog()!));
  const dialogText = () => text(confirmDialog());
  const dialogAlert = () => text(q('[role="alert"]', confirmDialog()!));
  const passwordDialog = () => q<HTMLDialogElement>('fmc-temporary-password dialog[open]');
  const passwordValue = () => q('[translate="no"]', passwordDialog());
  const passwordButton = (label: string) =>
    qa<HTMLButtonElement>('button', passwordDialog()).find((b) => text(b) === label)!;
  const formDialogOpen = () => q('.fmc-form-dialog dialog[open]') !== null;
  const escape = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );

  const toastsText = () => JSON.stringify(TestBed.inject(FmcToastService).messages());
  const toasts = () =>
    TestBed.inject(FmcToastService)
      .messages()
      .map((m) => m.summary);
  const outcomes = () =>
    TestBed.inject(FmcToastService)
      .messages()
      .map((m) => [m.severity, m.summary, m.detail].filter(Boolean).join(' '));

  const ownPasswordField = () =>
    q<HTMLInputElement>(
      '.fmc-users-own-password input',
      confirmDialog() ?? root(),
    ) as HTMLInputElement | null;
  const ownPasswordError = () => text(q('.fmc-own-password-error', confirmDialog()!));

  /** Opens the window of the action; where it asks the password of who acts, types `password`. */
  async function ask(name: string, label: string, password: string | null = OWN): Promise<void> {
    await click(button(rowOf(name), label));
    expect(confirmDialog(), `the window of "${label}"`).toBeDefined();
    const field = ownPasswordField();
    if (field && password !== null) await typeInto(field, password);
  }

  const control = (name: string) => q<HTMLInputElement>(`.fmc-form-dialog [id$="-${name}"]`);
  async function openForm(record: string | null): Promise<void> {
    if (record === null) {
      await click(newButton());
      http.expectOne({ method: 'OPTIONS', url: 'api/users/' }).flush(META);
    } else {
      await click(button(rowOf(record), 'Edit'));
      http
        .expectOne((r) => r.method === 'OPTIONS' && /^api\/users\/\d+\/$/.test(r.url))
        .flush(META);
    }
    await settle();
    const form = fixture.debugElement.query(By.directive(FmcMetaForm));
    if (form) seenForms.push(form.componentInstance as object);
  }
  const submitForm = () => click(q('.fmc-meta-submit'));

  const consoleText = () => JSON.stringify(consoleCalls.map((call) => call.map(String)));
  const occurrences = (secret: string) =>
    document.documentElement.outerHTML.split(secret).length - 1;
  const pageInstance = () =>
    fixture.debugElement.query(By.directive(FmcUsersPage)).componentInstance as object;

  // Instances that saw the password, kept while alive; the form closes before the check: see `openForm`
  function watched(): object[] {
    const found: object[] = [pageInstance(), ...seenForms];
    for (const type of [FmcCrudPage, FmcTemporaryPassword]) {
      const node = fixture.debugElement.query(By.directive(type));
      if (node) found.push(node.componentInstance as object);
    }
    return found;
  }

  /** The secret is nowhere: DOM, attributes, fields, browser, console or toasts. */
  function expectNoTrace(secret: string, instances: readonly object[]): void {
    expect(document.documentElement.outerHTML, 'the page').not.toContain(secret);
    const fields = qa<HTMLInputElement>('input, textarea', document);
    expect(
      fields.some((field) => field.value.includes(secret)),
      'a field',
    ).toBe(false);
    expect(browserTraces(), 'the browser').not.toContain(secret);
    expect(consoleText(), 'the console').not.toContain(secret);
    expect(toastsText(), 'a toast').not.toContain(secret);
    expect(JSON.stringify(host.saved), 'the saved output').not.toContain(secret);
    instances.forEach((instance, i) => {
      expect(
        holdsSecret(instance, [secret], { FmcTemporaryPassword: ['password'] }),
        `the instance ${i} (${instance.constructor.name})`,
      ).toBe(false);
    });
  }

  beforeEach(() => {
    consoleCalls = [];
    consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        consoleCalls.push(args);
      }),
    );
  });

  afterEach(() => {
    try {
      http?.verify({ ignoreCancelled: true });
    } finally {
      restoreClipboard();
      restoreClipboard = () => undefined;
      root()?.remove();
      for (const spy of consoleSpies) spy.mockRestore();
      TestBed.resetTestingModule();
    }
  });

  describe('the list', () => {
    it('asks the first page of the users with the page size, and the order, of the configuration', async () => {
      await create({ config: { pageSize: 10, defaultOrdering: 'username' } });
      const request = listRequest();
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('page_size')).toBe('10');
      expect(request.request.params.get('ordering')).toBe('username');
      request.flush({ count: 0, results: [] });
      await settle();
    });

    it('uses another path when the configuration gives one', async () => {
      await create({ config: { path: 'staff/' } });
      http
        .expectOne((r) => r.method === 'GET' && r.url === 'api/staff/')
        .flush({ count: 0, results: [] });
      await settle();
    });

    it('has a heading from the texts, the new button, and the title of the configuration when it has one', async () => {
      await open();
      expect(text(q('h1'))).toBe('«title»');
      expect(text(newButton())).toBe('«newLabel»');
      host.config.set({ title: 'Staff', subtitle: 'Who can sign in' });
      await settle();
      expect(text(q('h1'))).toBe('Staff');
      expect(text(q('.fmc-crud-subtitle'))).toBe('Who can sign in');
    });

    it('has no new button when the configuration does not allow it', async () => {
      await open({ config: { canCreate: false } });
      expect(newButton()).toBeNull();
    });

    it('shows the username, the email, the project columns, the status, the roles and the last sign-in', async () => {
      await open({
        config: { columns: [{ key: 'first_name', label: 'First name' }] },
      });
      expect(headers().filter(Boolean)).toEqual([
        'Username',
        '«emailColumn»',
        'First name',
        '«statusColumn»',
        '«staffColumn»',
        '«superuserColumn»',
        '«lastLoginColumn»',
        'Actions',
      ]);
    });

    it('has the email as the first column, and only once, when it is the access field', async () => {
      await open({ login: 'email' });
      expect(headers().filter(Boolean)).toEqual([
        'Email',
        '«statusColumn»',
        '«staffColumn»',
        '«superuserColumn»',
        '«lastLoginColumn»',
        'Actions',
      ]);
      expect(cellsOf('rossi@example.com').slice(0, 2)).toEqual(['rossi@example.com', '«active»']);
    });

    it('writes each user in a row: access field, email, status, roles and last sign-in', async () => {
      await open();
      expect(cellsOf('rossi').slice(0, 5)).toEqual([
        'rossi',
        'rossi@example.com',
        '«active»',
        'Yes',
        'No',
      ]);
      expect(cellsOf('rossi')[5]).toMatch(/2026/);
      expect(cellsOf('admin').slice(3, 5)).toEqual(['Yes', 'Yes']);
    });

    it('says «no email», «disabled» and «never» for a user who has none, is disabled and never signed in', async () => {
      await open();
      expect(cellsOf('bianchi').slice(0, 6)).toEqual([
        'bianchi',
        '«noEmail»',
        '«disabled»',
        'No',
        'No',
        '«never»',
      ]);
    });

    it('sorts by the access field with a click on its header', async () => {
      await open();
      const sort = q<HTMLButtonElement>('thead th button[aria-label^="Sort by"]');
      expect(sort.getAttribute('aria-label')).toBe('Sort by Username');
      await click(sort);
      await answerList(ROWS, (request) => {
        expect(request.request.params.get('ordering')).toBe('username');
      });
    });

    it('says the list could not be loaded, and tries again', async () => {
      await create();
      listRequest().flush('boom', refusal(500));
      await settle();
      expect(q('.fmc-crud-error[role="alert"]')).not.toBeNull();
      await click(q('.fmc-crud-retry'));
      await answerList();
      expect(bodyRows()).toHaveLength(4);
    });

    it('passes the HttpContext of the project to the list and to every request that follows', async () => {
      const context = new HttpContext().set(MARK, 'project');
      await open({ context });
      // The list was already answered by open(): later requests carry the same context
      await ask('rossi', '«actionDisable»');
      await click(confirmButton());
      const patch = http.expectOne({ method: 'PATCH', url: 'api/users/2/' });
      expect(patch.request.context.get(MARK)).toBe('project');
      patch.flush({ ...ROSSI, is_active: false });
      await settle();
      const reload = listRequest();
      expect(reload.request.context.get(MARK)).toBe('project');
      reload.flush({ count: 4, results: ROWS });
      await settle();
    });

    it('sends the default context when the project gives none', async () => {
      await create();
      expect(listRequest().request.context.get(MARK)).toBe('none');
      await settle();
    });
  });

  describe('the access field', () => {
    it('waits for the server to say it, without asking the list, with a text for screen readers', async () => {
      await create({ login: null });
      const config = http.expectOne('api/auth/config/');
      http.expectNone(isList);
      const status = qa('[role="status"]').find((s) => text(s).includes('«waiting»'));
      expect(status).toBeDefined();
      expect(bodyRows()).toHaveLength(0);
      config.flush({ login_field: 'username' });
      await settle();
      await answerList();
      expect(text(root())).not.toContain('«waiting»');
      expect(headers().filter(Boolean)[0]).toBe('Username');
      expect(headers().filter(Boolean)[1]).toBe('«emailColumn»');
    });

    it('draws the email as the access field when the server says so', async () => {
      await create({ login: null });
      http.expectOne('api/auth/config/').flush({ login_field: 'email' });
      await settle();
      await answerList();
      expect(headers().filter(Boolean)[0]).toBe('Email');
      expect(headers().filter(Boolean)).not.toContain('Username');
    });

    it('falls back on the email, and asks the list, when the server cannot say it', async () => {
      await create({ login: null });
      http.expectOne('api/auth/config/').flush('boom', refusal(500));
      await settle();
      await answerList();
      expect(headers().filter(Boolean)[0]).toBe('Email');
    });

    it('does not read config/ when the project already knows the access field', async () => {
      await open({ login: 'username' });
      http.expectNone('api/auth/config/');
    });

    it('is destroyed while it waits without asking anything or writing errors', async () => {
      await create({ login: null });
      const config = http.expectOne('api/auth/config/');
      await destroyPage();
      config.flush({ login_field: 'username' });
      await wait(0);
      http.expectNone(isList);
      expect(consoleCalls).toEqual([]);
    });
  });

  describe('the filters', () => {
    it('has a free search with no visible label, the status and, with a username, the email', async () => {
      await open();
      const search = q<HTMLInputElement>('.fmc-crud-filters input[type="search"]');
      expect(search.getAttribute('placeholder')).toBe('«searchPlaceholder»');
      const selects = qa('.fmc-crud-filters [role="combobox"]');
      expect(selects).toHaveLength(2);
      expect(optionLabels(selects[0])).toEqual(['«statusAny»', '«active»', '«disabled»']);
      expect(optionLabels(selects[1])).toEqual(['«emailAny»', '«emailWithout»', '«emailWith»']);
    });

    it('has no filter for the email when the email is the access field', async () => {
      await open({ login: 'email' });
      expect(qa('.fmc-crud-filters [role="combobox"]')).toHaveLength(1);
    });

    it('asks only the active ones with 1 and only the disabled with 0', async () => {
      await open();
      await pick(statusSelect(), '«active»');
      await answerList([ROSSI], (r) => expect(r.request.params.get('is_active')).toBe('1'));
      await pick(statusSelect(), '«disabled»');
      await answerList([BIANCHI], (r) => expect(r.request.params.get('is_active')).toBe('0'));
      await pick(statusSelect(), '«statusAny»');
      await answerList(ROWS, (r) => expect(r.request.params.has('is_active')).toBe(false));
    });

    it('asks the ones without email with 1 and the ones with an email with 0', async () => {
      await open();
      await pick(emailSelect(), '«emailWithout»');
      await answerList([BIANCHI], (r) => expect(r.request.params.get('without_email')).toBe('1'));
      await pick(emailSelect(), '«emailWith»');
      await answerList([ROSSI], (r) => expect(r.request.params.get('without_email')).toBe('0'));
    });

    it('searches after a pause, with the key of the configuration', async () => {
      await open({ config: { searchKey: 'q' } });
      await typeInto(q<HTMLInputElement>('.fmc-crud-filters input[type="search"]'), 'ros');
      http.expectNone(isList);
      await wait(450);
      await settle();
      await answerList([ROSSI], (r) => expect(r.request.params.get('q')).toBe('ros'));
    });

    it('uses the keys of the configuration for the status and the email', async () => {
      await open({ config: { activeKey: 'active', withoutEmailKey: 'no_email' } });
      await pick(statusSelect(), '«active»');
      await answerList([ROSSI], (r) => expect(r.request.params.get('active')).toBe('1'));
      await pick(emailSelect(), '«emailWithout»');
      await answerList([], (r) => {
        expect(r.request.params.get('no_email')).toBe('1');
        expect(r.request.params.get('active')).toBe('1');
      });
    });

    it('opens filtered with initialFilters, with one request (U42)', async () => {
      await create({ initialFilters: { is_active: '0' } });
      await answerList([BIANCHI], (r) => expect(r.request.params.get('is_active')).toBe('0'));
      http.expectNone(isList);
      expect(q<HTMLButtonElement>('.fmc-crud-reset-button').disabled).toBe(false);
    });

    it('takes a filter away with false', async () => {
      await open({ config: { searchKey: false, activeKey: false, withoutEmailKey: false } });
      expect(qa('.fmc-crud-filters input, .fmc-crud-filters [role="combobox"]')).toHaveLength(0);
    });

    it('puts the filters of the project after the standard ones', async () => {
      await open({
        config: { filters: [{ key: 'company', label: 'Company', type: 'text' }] },
      });
      expect(qa('.fmc-crud-filters input, .fmc-crud-filters [role="combobox"]')).toHaveLength(4);
      const labels = qa('.fmc-crud-filters .fmc-field-label').map((label) => text(label));
      expect(labels.at(-1)).toContain('Company');
      expect(labels.slice(0, -1).join(' ')).not.toContain('Company');
    });
  });

  describe('the actions of a row, and why one is not allowed (UI65)', () => {
    const LABELS = {
      edit: 'Edit',
      remove: 'Delete',
      disable: '«actionDisable»',
      enable: '«actionEnable»',
      reset: '«actionResetPassword»',
      mfa: '«actionMfaReset»',
    };
    const ALL = [LABELS.edit, LABELS.remove, LABELS.disable, LABELS.reset, LABELS.mfa];

    function actionsOf(name: string): { on: string[]; off: Record<string, string> } {
      const row = rowOf(name);
      const on: string[] = [];
      const off: Record<string, string> = {};
      for (const label of Object.values(LABELS)) {
        const target = button(row, label);
        if (!target) continue;
        if (!target.disabled) on.push(label);
        else {
          const { tip, spoken } = reasonOf(target);
          expect(spoken, label).toBe(tip);
          off[label] = tip ?? '';
        }
      }
      return { on, off };
    }

    it('lets a superuser do everything to someone else, superusers included', async () => {
      await open();
      expect(actionsOf('rossi')).toEqual({ on: ALL, off: {} });
      expect(actionsOf('verdi')).toEqual({ on: ALL, off: {} });
    });

    it('offers «Enable» to a disabled user and «Disable» to an active one, never both', async () => {
      await open();
      const bianchi = actionsOf('bianchi').on;
      expect(bianchi).toContain(LABELS.enable);
      expect(bianchi).not.toContain(LABELS.disable);
      const rossi = actionsOf('rossi').on;
      expect(rossi).toContain(LABELS.disable);
      expect(rossi).not.toContain(LABELS.enable);
    });

    it('lets one edit oneself, and shows the other actions off with their reasons', async () => {
      await open();
      const { on, off } = actionsOf('admin');
      expect(on).toEqual([LABELS.edit]);
      expect(off).toEqual({
        [LABELS.remove]: '«reasonSelfDelete»',
        [LABELS.disable]: '«reasonSelfDisable»',
        [LABELS.reset]: '«reasonSelfReset»',
        [LABELS.mfa]: '«reasonSelfMfa»',
      });
    });

    it('shows every action off, with «only a superuser», on a superuser when who is signed in is staff', async () => {
      await open({ current: ME_STAFF });
      for (const name of ['admin', 'verdi']) {
        const { on, off } = actionsOf(name);
        expect(on, name).toEqual([]);
        expect(off, name).toEqual({
          [LABELS.edit]: '«reasonSuperuser»',
          [LABELS.remove]: '«reasonSuperuser»',
          [LABELS.disable]: '«reasonSuperuser»',
          [LABELS.reset]: '«reasonSuperuser»',
          [LABELS.mfa]: '«reasonSuperuser»',
        });
      }
    });

    it('lets staff touch whoever is not a superuser, and edit oneself', async () => {
      await open({ current: ME_STAFF });
      expect(actionsOf('bianchi').off).toEqual({});
      const own = actionsOf('rossi');
      expect(own.on).toEqual([LABELS.edit]);
      expect(Object.keys(own.off)).toHaveLength(4);
    });

    it('takes who is signed in for a user who is not a superuser, and for nobody, when there is none', async () => {
      await open({ current: null });
      expect(actionsOf('rossi').off).toEqual({});
      expect(Object.values(actionsOf('verdi').off)).toEqual(Array(5).fill('«reasonSuperuser»'));
    });

    it('takes 2 and "2" for the same user', async () => {
      await open({ current: { id: '2', is_superuser: false } });
      expect(actionsOf('rossi').on).toEqual([LABELS.edit]);
    });

    it('gives the reason of oneself before the one of the superuser', async () => {
      await open({ current: { id: 1, is_superuser: false } });
      const { on, off } = actionsOf('admin');
      expect(on).toEqual([LABELS.edit]);
      expect(off[LABELS.disable]).toBe('«reasonSelfDisable»');
    });

    it('follows who is signed in when the project changes it', async () => {
      await open({ current: ME_SUPER });
      expect(actionsOf('verdi').off).toEqual({});
      host.current.set(ME_STAFF);
      await settle();
      expect(Object.keys(actionsOf('verdi').off)).toHaveLength(5);
    });

    it('does nothing when an action that is off is clicked', async () => {
      await open();
      button(rowOf('admin'), LABELS.remove).click();
      button(rowOf('admin'), LABELS.reset).click();
      await settle();
      expect(confirmDialog()).toBeUndefined();
      http.expectNone((r) => r.method !== 'GET');
    });

    it('takes «Unlock» away when the configuration says so', async () => {
      await open({ config: { mfaReset: false } });
      for (const name of ['admin', 'rossi', 'bianchi', 'verdi']) {
        expect(button(rowOf(name), LABELS.mfa), name).toBeNull();
        expect(button(rowOf(name), LABELS.reset), name).not.toBeNull();
      }
    });

    it('adds the actions of the project, and runs one', async () => {
      await open({
        config: { rowActions: [{ key: 'ping', label: 'Ping', icon: 'bell', action: 'ping' }] },
      });
      await click(button(rowOf('rossi'), 'Ping'));
      const request = http.expectOne({ method: 'POST', url: 'api/users/2/ping/' });
      expect(request.request.body).toEqual({});
      request.flush({});
      await settle();
      await answerList();
    });

    it('gives the project its own action without a request, and never the ones of the page', async () => {
      await open({ config: { rowActions: [{ key: 'note', label: 'Note', icon: 'chat' }] } });
      await click(button(rowOf('rossi'), 'Note'));
      expect(host.actions).toEqual([['note', 2]]);
      expect(openDialogs()).toEqual([]);
      await ask('rossi', '«actionDisable»');
      expect(host.actions).toHaveLength(1);
    });

    it('has no button for the detail or the copy of a user', async () => {
      await open();
      expect(button(rowOf('rossi'), 'View')).toBeNull();
      expect(button(rowOf('rossi'), 'Copy')).toBeNull();
    });
  });

  describe('the form', () => {
    it('opens from «New» with the fields of the metadata and no request but the OPTIONS', async () => {
      await open();
      await openForm(null);
      expect(formDialogOpen()).toBe(true);
      expect(text(q('.fmc-form-dialog .fmc-dialog-title'))).toBe('«newLabel»');
      expect(control('username')).not.toBeNull();
      expect(control('first_name')).not.toBeNull();
    });

    it('opens from a row with the title of the singular and the values of the user', async () => {
      await open();
      await openForm('rossi');
      expect(text(q('.fmc-form-dialog .fmc-dialog-title'))).toBe('Edit «singular»');
      expect(control('username').value).toBe('rossi');
    });

    it('locks nothing for a superuser who creates a user', async () => {
      await open();
      await openForm(null);
      for (const name of ['username', 'email', 'first_name', 'is_staff', 'is_superuser']) {
        expect(control(name).disabled, name).toBe(false);
      }
    });

    it('locks the roles when who is not a superuser creates a user', async () => {
      await open({ current: ME_STAFF });
      await openForm(null);
      expect(control('is_staff').disabled).toBe(true);
      expect(control('is_superuser').disabled).toBe(true);
      expect(control('username').disabled).toBe(false);
      expect(control('email').disabled).toBe(false);
    });

    it('locks nothing when a superuser edits someone else', async () => {
      await open();
      await openForm('rossi');
      for (const name of [
        'username',
        'email',
        'first_name',
        'is_active',
        'is_staff',
        'is_superuser',
      ]) {
        expect(control(name).disabled, name).toBe(false);
      }
    });

    it('locks the access field, the email, the status and the superuser flag on oneself', async () => {
      await open();
      await openForm('admin');
      for (const name of ['username', 'email', 'is_active', 'is_superuser']) {
        expect(control(name).disabled, name).toBe(true);
      }
      expect(control('is_staff').disabled).toBe(false);
      expect(control('first_name').disabled).toBe(false);
    });

    it('locks the email once, and as the access field, when the email is the access field', async () => {
      await open({ login: 'email' });
      await openForm('admin@example.com');
      expect(control('email').disabled).toBe(true);
      expect(control('is_active').disabled).toBe(true);
      expect(control('first_name').disabled).toBe(false);
    });

    it('locks the roles too when who edits oneself is not a superuser', async () => {
      await open({ current: ME_STAFF });
      await openForm('rossi');
      for (const name of ['username', 'email', 'is_active', 'is_staff', 'is_superuser']) {
        expect(control(name).disabled, name).toBe(true);
      }
    });

    it('locks the roles when staff edits someone else', async () => {
      await open({ current: ME_STAFF });
      await openForm('bianchi');
      expect(control('is_staff').disabled).toBe(true);
      expect(control('is_superuser').disabled).toBe(true);
      expect(control('username').disabled).toBe(false);
      expect(control('is_active').disabled).toBe(false);
    });

    it('adds the fields of the project, fixed or by record, to the ones of the page', async () => {
      const seen: (Record<string, unknown> | null)[] = [];
      await open({
        config: {
          form: {
            lockedFields: ['first_name'],
            lockedFieldsFor: (record) => {
              seen.push(record as Record<string, unknown> | null);
              return record ? ['email'] : [];
            },
          },
        },
      });
      await openForm('rossi');
      expect(control('first_name').disabled).toBe(true);
      expect(control('email').disabled).toBe(true);
      expect(control('username').disabled).toBe(false);
      expect(seen.some((record) => record?.['id'] === 2)).toBe(true);
    });

    it('keeps the locks of the page when the project locks other fields on oneself', async () => {
      await open({
        config: { form: { lockedFieldsFor: () => ['first_name'] } },
      });
      await openForm('admin');
      expect(control('first_name').disabled).toBe(true);
      expect(control('is_active').disabled).toBe(true);
    });

    it('does not send a locked field', async () => {
      await open();
      await openForm('admin');
      await typeInto(control('first_name'), 'Ada');
      await submitForm();
      const request = http.expectOne({ method: 'PATCH', url: 'api/users/1/' });
      expect(request.request.body).toMatchObject({ first_name: 'Ada' });
      for (const name of ['username', 'email', 'is_active', 'is_superuser']) {
        expect(request.request.body, name).not.toHaveProperty(name);
      }
      request.flush({ ...ADMIN, first_name: 'Ada' });
      await settle();
      await answerList();
    });

    it('does not send the roles that who is not a superuser cannot give', async () => {
      await open({ current: ME_STAFF });
      await openForm(null);
      await typeInto(control('username'), 'nuovo');
      await submitForm();
      const request = http.expectOne({ method: 'POST', url: 'api/users/' });
      expect(request.request.body).toMatchObject({ username: 'nuovo' });
      expect(request.request.body).not.toHaveProperty('is_staff');
      expect(request.request.body).not.toHaveProperty('is_superuser');
      request.flush({ ...CREATED });
      await settle();
      await answerList();
    });

    it('says when the form has changes that are not saved', async () => {
      await open();
      const page = host.page();
      expect(page.unsavedChanges()).toBe(false);
      await openForm(null);
      expect(page.unsavedChanges()).toBe(false);
      await typeInto(control('username'), 'nuovo');
      expect(page.unsavedChanges()).toBe(true);
      await submitForm();
      http.expectOne({ method: 'POST', url: 'api/users/' }).flush({ ...CREATED });
      await settle();
      await answerList();
      expect(page.unsavedChanges()).toBe(false);
    });

    it('shows what the server refuses under the field, without a password window', async () => {
      await open();
      await openForm(null);
      await typeInto(control('username'), 'rossi');
      await submitForm();
      http
        .expectOne({ method: 'POST', url: 'api/users/' })
        .flush({ username: ['A user with that username already exists.'] }, refusal(400));
      await settle();
      expect(formDialogOpen()).toBe(true);
      expect(text(q('.fmc-form-dialog'))).toContain('A user with that username already exists.');
      expect(passwordDialog()).toBeNull();
      expect(host.saved).toEqual([]);
    });

    it('sends the creation once, even when the form is submitted twice', async () => {
      await open();
      await openForm(null);
      await typeInto(control('username'), 'nuovo');
      const form = q('.fmc-form-dialog form');
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
      const request = http.expectOne({ method: 'POST', url: 'api/users/' });
      request.flush({ ...CREATED });
      await settle();
      await answerList();
    });
  });

  describe('a user is created', () => {
    async function createUser(response: object = { ...CREATED, temporary_password: TEMP }) {
      await openForm(null);
      await typeInto(control('username'), 'nuovo');
      await submitForm();
      const request = http.expectOne({ method: 'POST', url: 'api/users/' });
      request.flush(response);
      await settle();
    }

    it('closes the form and opens the window of the temporary password, with the name of the new user', async () => {
      await open();
      await createUser();
      expect(formDialogOpen()).toBe(false);
      expect(passwordDialog()).not.toBeNull();
      expect(text(passwordValue())).toBe(TEMP);
      expect(text(passwordDialog())).toContain('«passwordIntro nuovo»');
      await answerList([...ROWS, CREATED]);
      expect(bodyRows()).toHaveLength(5);
    });

    it('names the new user with the email when the email is the access field, or with userName', async () => {
      await open({ login: 'email' });
      await createUser({ ...CREATED, temporary_password: TEMP });
      expect(text(passwordDialog())).toContain('«passwordIntro nuovo@example.com»');
      await answerList();
    });

    it('names the new user with the userName of the configuration', async () => {
      await open({ config: { userName: (row) => `Utente ${row.id}` } });
      await createUser();
      expect(text(passwordDialog())).toContain('«passwordIntro Utente 9»');
      await answerList();
    });

    it('does not open the window when the answer has no temporary password', async () => {
      await open();
      await createUser({ ...CREATED });
      expect(formDialogOpen()).toBe(false);
      expect(passwordDialog()).toBeNull();
      expect(openDialogs()).toHaveLength(0);
      expect(text(root())).not.toContain('«passwordWarning»');
      await answerList();
    });

    it('does not open the window for an empty temporary password', async () => {
      await open();
      await createUser({ ...CREATED, temporary_password: '' });
      expect(passwordDialog()).toBeNull();
      await answerList();
    });

    it('emits «saved» once with the user, and never with the temporary password', async () => {
      await open();
      await createUser();
      expect(host.saved).toHaveLength(1);
      expect(host.saved[0]).toMatchObject({ id: 9, username: 'nuovo' });
      expect(host.saved[0]).not.toHaveProperty('temporary_password');
      expect(JSON.stringify(host.saved)).not.toContain(TEMP);
      await answerList();
    });

    it('does not open the window for an edit, and emits «saved» with the answer', async () => {
      await open();
      await openForm('rossi');
      await typeInto(control('first_name'), 'Mario');
      await submitForm();
      http
        .expectOne({ method: 'PATCH', url: 'api/users/2/' })
        .flush({ ...ROSSI, first_name: 'Mario' });
      await settle();
      await answerList();
      expect(passwordDialog()).toBeNull();
      expect(host.saved).toEqual([{ ...ROSSI, first_name: 'Mario' }]);
    });

    it('keeps the password out of the toasts, the console and the browser while the window is open', async () => {
      await open();
      await createUser();
      expect(toastsText()).not.toContain(TEMP);
      expect(consoleText()).not.toContain(TEMP);
      expect(browserTraces()).not.toContain(TEMP);
      expect(occurrences(TEMP)).toBe(1);
      await answerList();
    });

    it('puts the focus on the temporary password window, on «Copy»', async () => {
      await open();
      await createUser();
      expect(document.activeElement).toBe(passwordButton('«copy»'));
      await answerList();
    });

    it('puts the focus on «New» when the window is closed, and nothing is left of the password', async () => {
      await open();
      newButton().focus();
      await openForm(null);
      await typeInto(control('username'), 'nuovo');
      await submitForm();
      http
        .expectOne({ method: 'POST', url: 'api/users/' })
        .flush({ ...CREATED, temporary_password: TEMP });
      await settle();
      await answerList([...ROWS, CREATED]);
      const instances = watched();
      await click(passwordButton('«close»'));
      await wait(0);
      await settle();
      expect(passwordDialog()).toBeNull();
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement).toBe(newButton());
      expectNoTrace(TEMP, instances);
    });

    it('leaves nothing of the password when the window is closed with Esc or the cross', async () => {
      await open();
      await createUser();
      await answerList();
      const instances = watched();
      escape(passwordDialog());
      await settle();
      expect(passwordDialog()).toBeNull();
      expect(document.activeElement).toBe(newButton());
      expectNoTrace(TEMP, instances);

      await createUser({ ...CREATED, temporary_password: TEMP_2 });
      await answerList();
      const again = watched();
      await click(q('.fmc-dialog-close', passwordDialog()));
      expect(passwordDialog()).toBeNull();
      expectNoTrace(TEMP_2, again);
      expectNoTrace(TEMP, again);
    });

    it('does not close with a click outside: the password would be lost', async () => {
      await open();
      await createUser();
      await answerList();
      await click(q('.modal-backdrop', passwordDialog()));
      expect(passwordDialog()).not.toBeNull();
      expect(text(passwordValue())).toBe(TEMP);
    });
  });

  describe('a user is disabled or enabled', () => {
    it('asks first, in red for «Disable», with the name of the user, and does nothing on «Cancel»', async () => {
      await open();
      await ask('rossi', '«actionDisable»');
      expect(dialogTitle()).toBe('«disableTitle rossi»');
      expect(dialogText()).toContain('«disableMessage rossi»');
      expect(text(confirmButton())).toBe('«disableConfirm»');
      expect(text(cancelButton())).toBe('«cancel»');
      expect(confirmButton().classList).toContain('btn-error');
      // A cautious action: the focus starts on Cancel
      expect(document.activeElement).toBe(cancelButton());
      await click(cancelButton());
      expect(confirmDialog()).toBeUndefined();
      http.expectNone((r) => r.method !== 'GET');
    });

    it('disables on confirm: PATCH of is_active, a toast, the list again, the window closed', async () => {
      await open();
      await ask('rossi', '«actionDisable»');
      await click(confirmButton());
      const request = http.expectOne({ method: 'PATCH', url: 'api/users/2/' });
      expect(request.request.body).toEqual({ is_active: false });
      request.flush({ ...ROSSI, is_active: false });
      await settle();
      expect(confirmDialog()).toBeUndefined();
      expect(toasts()).toEqual(['«disableDone»']);
      await answerList([ADMIN, { ...ROSSI, is_active: false }, BIANCHI, VERDI]);
      expect(cellsOf('rossi')[2]).toBe('«disabled»');
    });

    it('says it also at the head of the page, in the one message of the list', async () => {
      await open();
      await ask('rossi', '«actionDisable»');
      await click(confirmButton());
      http
        .expectOne({ method: 'PATCH', url: 'api/users/2/' })
        .flush({ ...ROSSI, is_active: false });
      await settle();
      const messages = qa('fmc-crud-page > fmc-message');
      expect(messages).toHaveLength(1);
      expect(text(messages[0])).toBe('«disableDone»');
      expect(TestBed.inject(FmcToastService).messages()[0]).toMatchObject({ announce: false });
      await answerList([ADMIN, { ...ROSSI, is_active: false }, BIANCHI, VERDI]);
      await ask('bianchi', '«actionEnable»');
      expect(text(q('fmc-crud-page > fmc-message'))).toBe('');
      await click(cancelButton());
    });

    it('asks, without red, before enabling, and sends is_active true', async () => {
      await open();
      await ask('bianchi', '«actionEnable»');
      expect(dialogTitle()).toBe('«enableTitle bianchi»');
      expect(dialogText()).toContain('«enableMessage bianchi»');
      expect(text(confirmButton())).toBe('«enableConfirm»');
      expect(confirmButton().classList).not.toContain('btn-error');
      await click(confirmButton());
      const request = http.expectOne({ method: 'PATCH', url: 'api/users/3/' });
      expect(request.request.body).toEqual({ is_active: true });
      request.flush({ ...BIANCHI, is_active: true });
      await settle();
      expect(toasts()).toEqual(['«enableDone»']);
      await answerList();
    });

    it('names the user with userName in the window', async () => {
      await open({ config: { userName: (row) => `Mario ${row.username}` } });
      await ask('rossi', '«actionDisable»');
      expect(dialogTitle()).toBe('«disableTitle Mario rossi»');
    });

    it('names the user with the email when it is the access field', async () => {
      await open({ login: 'email' });
      await ask('rossi@example.com', '«actionDisable»');
      expect(dialogTitle()).toBe('«disableTitle rossi@example.com»');
    });

    const REFUSALS: [number, object, string][] = [
      [400, { detail: 'Not allowed.' }, 'Not allowed.'],
      [
        403,
        { detail: 'Only a superuser can change a superuser.' },
        'Only a superuser can change a superuser.',
      ],
      [409, { detail: 'Someone else changed it.' }, 'Someone else changed it.'],
      [403, {}, '«genericError»'],
      [500, { detail: 'Traceback: relation auth_user does not exist' }, '«genericError»'],
    ];

    it.each(REFUSALS)(
      'keeps the window open with the reason of a %i inside it',
      async (status, body, shown) => {
        await open();
        await ask('rossi', '«actionDisable»');
        await click(confirmButton());
        http.expectOne({ method: 'PATCH', url: 'api/users/2/' }).flush(body, refusal(status));
        await settle();
        expect(confirmDialog()).toBeDefined();
        expect(dialogAlert()).toContain(shown);
        expect(dialogText()).not.toContain('Traceback');
        expect(confirmButton().disabled).toBe(false);
        expect(toasts()).toEqual([]);
        http.expectNone(isList);
      },
    );

    it('says the server cannot be reached with the generic text, and can try again', async () => {
      await open();
      await ask('rossi', '«actionDisable»');
      await click(confirmButton());
      http.expectOne({ method: 'PATCH', url: 'api/users/2/' }).error(new ProgressEvent('error'));
      await settle();
      expect(dialogAlert()).toContain('«genericError»');
      await click(confirmButton());
      http
        .expectOne({ method: 'PATCH', url: 'api/users/2/' })
        .flush({ ...ROSSI, is_active: false });
      await settle();
      await answerList();
      expect(confirmDialog()).toBeUndefined();
    });

    it('sends once, even when the button is pressed again while the request runs', async () => {
      await open();
      await ask('rossi', '«actionDisable»');
      confirmButton().click();
      confirmButton().click();
      await settle();
      confirmButton().click();
      await settle();
      http
        .expectOne({ method: 'PATCH', url: 'api/users/2/' })
        .flush({ ...ROSSI, is_active: false });
      await settle();
      await answerList();
    });

    it('does not close while the request runs, with Esc, the cross, «Cancel» or a click outside', async () => {
      await open();
      await ask('rossi', '«actionDisable»');
      await click(confirmButton());
      const dialog = confirmDialog()!;
      expect(confirmButton().disabled).toBe(true);
      expect(cancelButton().disabled).toBe(true);
      escape(dialog);
      dialog.querySelector<HTMLElement>('.fmc-dialog-close')?.click();
      dialog.querySelector<HTMLElement>('.modal-backdrop')?.click();
      cancelButton().click();
      await settle();
      expect(confirmDialog()).toBe(dialog);
      http
        .expectOne({ method: 'PATCH', url: 'api/users/2/' })
        .flush({ ...ROSSI, is_active: false });
      await settle();
      expect(confirmDialog()).toBeUndefined();
      await answerList();
    });

    it('puts the focus on «New» when the button of the row is gone with the rows', async () => {
      await open();
      const trigger = button(rowOf('rossi'), '«actionDisable»');
      trigger.focus();
      await click(trigger);
      await click(confirmButton());
      http
        .expectOne({ method: 'PATCH', url: 'api/users/2/' })
        .flush({ ...ROSSI, is_active: false });
      await settle();
      await answerList([ADMIN, BIANCHI, VERDI]);
      expect(trigger.isConnected).toBe(false);
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement).toBe(newButton());
    });
  });

  describe('a user is deleted', () => {
    it('asks first, in red, with the focus on the password, and deletes on confirm with a toast and the list again', async () => {
      await open();
      await ask('rossi', 'Delete', null);
      expect(dialogTitle()).toBe('«deleteTitle rossi»');
      expect(dialogText()).toContain('«deleteMessage rossi»');
      expect(text(confirmButton())).toBe('«deleteConfirm»');
      expect(confirmButton().classList).toContain('btn-error');
      expect(document.activeElement).toBe(ownPasswordField());
      await typeInto(ownPasswordField()!, OWN);
      await click(confirmButton());
      const request = http.expectOne({ method: 'DELETE', url: 'api/users/2/' });
      expect(request.request.body).toEqual({ current_password: OWN });
      request.flush(null, NO_CONTENT);
      await settle();
      expect(confirmDialog()).toBeUndefined();
      expect(toasts()).toEqual(['«deleteDone»']);
      await answerList([ADMIN, BIANCHI, VERDI]);
      expect(bodyRows()).toHaveLength(3);
    });

    it('does nothing on «Cancel»', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(cancelButton());
      expect(confirmDialog()).toBeUndefined();
      http.expectNone((r) => r.method !== 'GET');
    });

    it('puts the focus on «New» when the row of the deleted user is gone', async () => {
      await open();
      const trigger = button(rowOf('rossi'), 'Delete');
      trigger.focus();
      await click(trigger);
      await typeInto(ownPasswordField()!, OWN);
      await click(confirmButton());
      http.expectOne({ method: 'DELETE', url: 'api/users/2/' }).flush(null, NO_CONTENT);
      await settle();
      await answerList([ADMIN, BIANCHI, VERDI]);
      expect(document.activeElement).toBe(newButton());
    });

    it('shows the detail of a 403 inside the window and keeps it open', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(confirmButton());
      http
        .expectOne({ method: 'DELETE', url: 'api/users/2/' })
        .flush({ detail: 'You cannot delete this user.' }, refusal(403));
      await settle();
      expect(dialogAlert()).toContain('You cannot delete this user.');
      expect(dialogTitle()).toBe('«deleteTitle rossi»');
      expect(toasts()).toEqual([]);
    });

    it('shows the detail of any other 409, with no proposal, when the code is not «user_has_traces»', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(confirmButton());
      http
        .expectOne({ method: 'DELETE', url: 'api/users/2/' })
        .flush({ detail: 'Some other conflict.', code: 'something_else' }, refusal(409));
      await settle();
      expect(dialogAlert()).toContain('Some other conflict.');
      expect(dialogTitle()).toBe('«deleteTitle rossi»');
      expect(text(confirmDialog())).not.toContain('«disableConfirm»');
    });

    it('shows the generic text for a 500, whatever its body', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(confirmButton());
      http
        .expectOne({ method: 'DELETE', url: 'api/users/2/' })
        .flush({ detail: 'Traceback: boom' }, refusal(500));
      await settle();
      expect(dialogAlert()).toContain('«genericError»');
      expect(dialogText()).not.toContain('Traceback');
    });

    it('sends once, even when the button is pressed again while the request runs', async () => {
      await open();
      await ask('rossi', 'Delete');
      confirmButton().click();
      confirmButton().click();
      await settle();
      http.expectOne({ method: 'DELETE', url: 'api/users/2/' }).flush(null, NO_CONTENT);
      await settle();
      await answerList();
    });

    describe('when the user left traces (409, «user_has_traces»)', () => {
      const TRACES = {
        detail: 'The user has left traces: 12 activities.',
        code: 'user_has_traces',
      };

      async function refused(name: string): Promise<HTMLDialogElement> {
        await ask(name, 'Delete');
        const before = confirmDialog()!;
        await click(confirmButton());
        http
          .expectOne({ method: 'DELETE', url: `api/users/${name === 'rossi' ? 2 : 3}/` })
          .flush(TRACES, refusal(409));
        await settle();
        return before;
      }

      it('proposes to disable the user in the same window, with the server’s reason', async () => {
        await open();
        const before = await refused('rossi');
        expect(confirmDialog()).toBe(before);
        expect(openDialogs()).toHaveLength(1);
        expect(dialogTitle()).toBe('«tracesTitle rossi»');
        expect(dialogText()).toContain('«tracesMessage');
        expect(dialogText()).toContain('The user has left traces: 12 activities.');
        expect(dialogText()).toContain('rossi');
        expect(text(confirmButton())).toBe('«disableConfirm»');
        expect(confirmButton().disabled).toBe(false);
        expect(toasts()).toEqual([]);
      });

      it('sends the disabling, and not another deletion, on confirm', async () => {
        await open();
        await refused('rossi');
        await click(confirmButton());
        http.expectNone((r) => r.method === 'DELETE');
        const request = http.expectOne({ method: 'PATCH', url: 'api/users/2/' });
        expect(request.request.body).toEqual({ is_active: false });
        request.flush({ ...ROSSI, is_active: false });
        await settle();
        expect(confirmDialog()).toBeUndefined();
        expect(toasts()).toEqual(['«disableDone»']);
        await answerList([ADMIN, { ...ROSSI, is_active: false }, BIANCHI, VERDI]);
      });

      it('sends nothing more on «Cancel»', async () => {
        await open();
        await refused('rossi');
        await click(cancelButton());
        expect(confirmDialog()).toBeUndefined();
        http.expectNone((r) => r.method !== 'GET');
      });

      it('shows what the disabling answers inside the same window', async () => {
        await open();
        await refused('rossi');
        await click(confirmButton());
        http
          .expectOne({ method: 'PATCH', url: 'api/users/2/' })
          .flush({ detail: 'Only a superuser can change a superuser.' }, refusal(403));
        await settle();
        expect(dialogAlert()).toContain('Only a superuser can change a superuser.');
        expect(text(confirmButton())).toBe('«disableConfirm»');
      });

      it('sends the disabling once even when the button is pressed twice', async () => {
        await open();
        await refused('rossi');
        confirmButton().click();
        confirmButton().click();
        await settle();
        http
          .expectOne({ method: 'PATCH', url: 'api/users/2/' })
          .flush({ ...ROSSI, is_active: false });
        await settle();
        await answerList();
      });

      it('has nothing to propose for a user who is already disabled: it explains, and does not offer to disable', async () => {
        await open();
        await refused('bianchi');
        expect(confirmDialog()).toBeDefined();
        expect(dialogText()).toContain('«tracesDisabledMessage');
        expect(dialogText()).toContain('The user has left traces: 12 activities.');
        expect(dialogText()).toContain('bianchi');
        expect(dialogText()).not.toContain('«tracesMessage');
        expect(qa('button', confirmDialog()!).some((b) => text(b) === '«disableConfirm»')).toBe(
          false,
        );
        http.expectNone((r) => r.method === 'PATCH');
        await click(cancelButton());
        expect(confirmDialog()).toBeUndefined();
        http.expectNone((r) => r.method !== 'GET');
      });
    });
  });

  describe('the password is reset', () => {
    const RESET = { method: 'POST', url: 'api/users/2/reset-password/' };
    const openWithoutEmail = () => open({}, [ADMIN, { ...ROSSI, email: null }, BIANCHI, VERDI]);

    it('asks first, saying that the password stops working and the sessions end, with the name', async () => {
      await openWithoutEmail();
      await ask('rossi', '«actionResetPassword»');
      expect(dialogTitle()).toBe('«resetTitle rossi»');
      expect(dialogText()).toContain('«resetMessage rossi»');
      expect(text(confirmButton())).toBe('«resetConfirm»');
      await click(cancelButton());
      expect(confirmDialog()).toBeUndefined();
      http.expectNone((r) => r.method !== 'GET');
    });

    it('sends only the password of who acts, then opens the window of the password with the name of the user', async () => {
      await openWithoutEmail();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      const request = http.expectOne(RESET);
      expect(request.request.body).toEqual({ current_password: OWN });
      request.flush({ temporary_password: TEMP });
      await settle();
      expect(confirmDialog()).toBeUndefined();
      expect(openDialogs()).toHaveLength(1);
      expect(text(passwordValue())).toBe(TEMP);
      expect(text(passwordDialog())).toContain('«passwordIntro rossi»');
      expect(document.activeElement).toBe(passwordButton('«copy»'));
      await drainLists();
    });

    it('shows the password once, and not in a toast, a field or an attribute', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
      expect(occurrences(TEMP)).toBe(1);
      expect(toastsText()).not.toContain(TEMP);
      expect(consoleText()).not.toContain(TEMP);
      expect(browserTraces()).not.toContain(TEMP);
      expect(host.saved).toEqual([]);
    });

    it('asks only once for a user with an email, already as the last resort, and sends confirm true', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      expect(openDialogs()).toHaveLength(1);
      expect(dialogTitle()).toBe('«resetLastResortTitle rossi»');
      expect(dialogText()).toContain('«resetLastResortMessage rossi»');
      expect(text(confirmButton())).toBe('«resetLastResortConfirm»');
      http.expectNone(RESET);
      await click(confirmButton());
      const request = http.expectOne(RESET);
      expect(request.request.body).toEqual({ confirm: true, current_password: OWN });
      request.flush({ temporary_password: TEMP });
      await settle();
      expect(confirmDialog()).toBeUndefined();
      expect(text(passwordValue())).toBe(TEMP);
      await drainLists();
    });

    it('says it is the last resort when the email was added meanwhile (409)', async () => {
      await openWithoutEmail();
      await ask('rossi', '«actionResetPassword»');
      const before = confirmDialog()!;
      await click(confirmButton());
      http
        .expectOne(RESET)
        .flush({ detail: 'This user can recover the password by email.' }, refusal(409));
      await settle();
      expect(confirmDialog()).toBe(before);
      expect(openDialogs()).toHaveLength(1);
      expect(dialogTitle()).toBe('«resetLastResortTitle rossi»');
      expect(dialogText()).toContain('«resetLastResortMessage rossi»');
      expect(text(confirmButton())).toBe('«resetLastResortConfirm»');
      expect(passwordDialog()).toBeNull();
    });

    it('sends again with confirm true after that question, then opens the window', async () => {
      await openWithoutEmail();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ detail: 'Can recover it alone.' }, refusal(409));
      await settle();
      await click(confirmButton());
      const second = http.expectOne(RESET);
      // The password was right (the 409 comes after it): it stays in the field and goes again
      expect(second.request.body).toEqual({ confirm: true, current_password: OWN });
      second.flush({ temporary_password: TEMP });
      await settle();
      expect(confirmDialog()).toBeUndefined();
      expect(text(passwordValue())).toBe(TEMP);
      await drainLists();
    });

    it('sends nothing more when the user cancels after the question', async () => {
      await openWithoutEmail();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ detail: 'Can recover it alone.' }, refusal(409));
      await settle();
      await click(cancelButton());
      expect(confirmDialog()).toBeUndefined();
      expect(passwordDialog()).toBeNull();
      http.expectNone((r) => r.method !== 'GET');
    });

    it('asks the plain question again, without confirm, after a cancelled last-resort question', async () => {
      await openWithoutEmail();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ detail: 'Can recover it alone.' }, refusal(409));
      await settle();
      await click(cancelButton());
      await ask('rossi', '«actionResetPassword»');
      expect(dialogTitle()).toBe('«resetTitle rossi»');
      await click(confirmButton());
      expect(http.expectOne(RESET).request.body).toEqual({ current_password: OWN });
      await settle();
    });

    it('shows a refusal of the hierarchy inside the window, and tries again with the same body', async () => {
      await openWithoutEmail();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ detail: 'You cannot change this user.' }, refusal(403));
      await settle();
      expect(dialogAlert()).toContain('You cannot change this user.');
      expect(dialogTitle()).toBe('«resetTitle rossi»');
      await click(confirmButton());
      expect(http.expectOne(RESET).request.body).toEqual({ current_password: OWN });
      await settle();
    });

    it('shows the refusal of the second sending, without a loop', async () => {
      await openWithoutEmail();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ detail: 'Can recover it alone.' }, refusal(409));
      await settle();
      await click(confirmButton());
      http.expectOne(RESET).flush({ detail: 'Now it is not allowed.' }, refusal(403));
      await settle();
      expect(dialogAlert()).toContain('Now it is not allowed.');
      http.expectNone(RESET);
      expect(passwordDialog()).toBeNull();
    });

    it('says the generic text for a 500 and opens no window', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ detail: 'Traceback: boom' }, refusal(500));
      await settle();
      expect(dialogAlert()).toContain('«genericError»');
      expect(dialogText()).not.toContain('Traceback');
      expect(passwordDialog()).toBeNull();
    });

    it('says so, and can try again, when the answer has no password', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      // The old password may no longer be valid: silence would lock the user out
      http.expectOne(RESET).flush({});
      await settle();
      expect(passwordDialog()).toBeNull();
      expect(dialogAlert()).toContain('«genericError»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      expect(text(passwordValue())).toBe(TEMP);
      await drainLists();
    });

    it('sends once, even when the button is pressed again while the request runs', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      confirmButton().click();
      confirmButton().click();
      await settle();
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
    });

    it('does not close the question while the request runs', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      escape(confirmDialog()!);
      cancelButton().click();
      await settle();
      expect(confirmDialog()).toBeDefined();
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
    });

    it('opens the window with the new password only, and with the outcome of the copy from nothing', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      restoreClipboard = () => Reflect.deleteProperty(navigator, 'clipboard');
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
      await click(passwordButton('«copy»'));
      expect(text(q('[role="status"]', passwordDialog()))).toBe('«copied»');
      await click(passwordButton('«close»'));
      await drainLists();

      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ temporary_password: TEMP_2 });
      await settle();
      await drainLists();
      expect(text(passwordValue())).toBe(TEMP_2);
      expect(occurrences(TEMP)).toBe(0);
      expect(occurrences(TEMP_2)).toBe(1);
      expect(text(q('[role="status"]', passwordDialog()))).toBe('');
      await click(passwordButton('«copy»'));
      expect(writeText).toHaveBeenLastCalledWith(TEMP_2);
    });

    it('leaves nothing of the password when the window is closed', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
      const instances = watched();
      expect(holdsSecret(instances[instances.length - 1], [TEMP])).toBe(true);
      await click(passwordButton('«close»'));
      await wait(0);
      await settle();
      await drainLists();
      expect(passwordDialog()).toBeNull();
      expectNoTrace(TEMP, instances);
    });

    it('gives the focus back to the button of the row when it is still there', async () => {
      await open();
      const trigger = button(rowOf('rossi'), '«actionResetPassword»');
      trigger.focus();
      await click(trigger);
      await typeInto(ownPasswordField()!, OWN);
      await click(confirmButton());
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
      await click(passwordButton('«close»'));
      await wait(0);
      await settle();
      expect(document.activeElement).not.toBe(document.body);
      if (trigger.isConnected) expect(document.activeElement).toBe(trigger);
      else expect(document.activeElement).toBe(newButton());
    });

    it('gives the focus to «New» when the row of the button is gone meanwhile', async () => {
      await open();
      const trigger = button(rowOf('rossi'), '«actionResetPassword»');
      trigger.focus();
      await click(trigger);
      await typeInto(ownPasswordField()!, OWN);
      await click(confirmButton());
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
      // While the dialog is open the list changes (a filter) and the row is gone
      const inDialog = document.activeElement as HTMLElement;
      await pick(statusSelect(), '«disabled»');
      // The choice took the focus: jsdom does not make the page behind a modal dialog inert
      inDialog.focus();
      await answerList([BIANCHI]);
      expect(trigger.isConnected).toBe(false);
      await click(passwordButton('«close»'));
      await wait(0);
      await settle();
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement).toBe(newButton());
    });
  });

  describe('who acts confirms with their own password (delete and reset)', () => {
    const RESET = { method: 'POST', url: 'api/users/2/reset-password/' };
    const DELETE = { method: 'DELETE', url: 'api/users/2/' };
    const WRONG = { current_password: ['‹Invalid password.›'] };

    it('has a password field with its label in the windows of delete, reset and unlock only', async () => {
      await open();
      for (const label of ['Delete', '«actionResetPassword»', '«actionMfaReset»']) {
        await ask('rossi', label, null);
        const field = ownPasswordField()!;
        expect(field, label).not.toBeNull();
        expect(field.type).toBe('password');
        expect(field.getAttribute('autocomplete')).toBe('current-password');
        expect(field.value).toBe('');
        expect(text(document.querySelector(`label[for="${field.id}"]`))).toBe('«ownPasswordLabel»');
        await click(cancelButton());
      }
      await ask('rossi', '«actionDisable»', null);
      expect(ownPasswordField()).toBeNull();
      await click(cancelButton());
      http.expectNone((r) => r.method !== 'GET');
    });

    it('sends nothing without the password, says so under the field and keeps the focus there', async () => {
      await open();
      await ask('rossi', 'Delete', null);
      await click(confirmButton());
      http.expectNone((r) => r.method !== 'GET');
      expect(ownPasswordError()).toBe('«ownPasswordRequired»');
      const field = ownPasswordField()!;
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(document.getElementById(field.getAttribute('aria-describedby')!)).toBe(
        q('.fmc-own-password-error', confirmDialog()!),
      );
      expect(document.activeElement).toBe(field);
      // U34: the hook of the thick border and of the coloured label
      expect(field.closest('.fmc-field')!.classList).toContain('fmc-field-invalid');
      await typeInto(field, OWN);
      expect(q('.fmc-own-password-error', confirmDialog()!)).toBeNull();
      expect(field.closest('.fmc-field')!.classList).not.toContain('fmc-field-invalid');
      await click(confirmButton());
      http.expectOne(DELETE).flush(null, NO_CONTENT);
      await settle();
      await drainLists();
    });

    it('sends the reset of the last resort once, with confirm and the password together', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      const request = http.expectOne(RESET);
      expect(request.request.body).toEqual({ confirm: true, current_password: OWN });
      request.flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
    });

    it('shows a wrong password under the field, empties it, keeps the window and sends again', async () => {
      await open();
      for (const [label, match] of [
        ['Delete', DELETE],
        ['«actionResetPassword»', RESET],
      ] as const) {
        await ask('rossi', label);
        await click(confirmButton());
        http.expectOne(match).flush(WRONG, refusal(400));
        await settle();
        expect(confirmDialog(), label).toBeDefined();
        expect(ownPasswordError()).toBe('‹Invalid password.›');
        expect(q('[role="alert"]', confirmDialog()!)).toBeNull();
        expect(ownPasswordField()!.value).toBe('');
        expect(document.activeElement).toBe(ownPasswordField());
        expect(toasts()).toEqual([]);
        await typeInto(ownPasswordField()!, OWN);
        await click(confirmButton());
        const again = http.expectOne(match);
        expect(again.request.body).toMatchObject({ current_password: OWN });
        again.flush({ detail: '‹Not now.›' }, refusal(403));
        await settle();
        await click(cancelButton());
      }
    });

    it('shows a refusal that is not about the password, such as too many attempts, in the window', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(confirmButton());
      http.expectOne(DELETE).flush({ detail: '‹Too many attempts.›' }, refusal(429));
      await settle();
      expect(dialogAlert()).toContain('‹Too many attempts.›');
      expect(q('.fmc-own-password-error', confirmDialog()!)).toBeNull();
    });

    it('confirms with Enter in the field', async () => {
      await open();
      await ask('rossi', 'Delete');
      ownPasswordField()!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
      await settle();
      http.expectOne(DELETE).flush(null, NO_CONTENT);
      await settle();
      await drainLists();
    });

    it('sends once when Enter is pressed again while the request runs', async () => {
      await open();
      await ask('rossi', 'Delete');
      const enter = () =>
        ownPasswordField()!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        );
      enter();
      enter();
      await settle();
      http.expectOne(DELETE).flush(null, NO_CONTENT);
      await settle();
      await drainLists();
    });

    it('puts the focus back on the empty field at every confirm, not only the first', async () => {
      await open();
      await ask('rossi', 'Delete', null);
      await click(confirmButton());
      confirmButton().focus();
      await click(confirmButton());
      await wait(0);
      expect(document.activeElement).toBe(ownPasswordField());
      expect(q('.fmc-own-password-error', confirmDialog()!).getAttribute('aria-live')).toBe(
        'assertive',
      );
      http.expectNone((r) => r.method !== 'GET');
    });

    it('leaves nothing of the password after a wrong password and after too many attempts', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(confirmButton());
      http.expectOne(DELETE).flush(WRONG, refusal(400));
      await settle();
      expectNoTrace(OWN, watched());
      await typeInto(ownPasswordField()!, OWN);
      await click(confirmButton());
      http.expectOne(DELETE).flush({ detail: '‹Too many attempts.›' }, refusal(429));
      await settle();
      // Kept in the field for another try, as after a 403 or a 500
      expect(ownPasswordField()!.value).toBe(OWN);
      await click(cancelButton());
      expectNoTrace(OWN, watched());
    });

    it('does not ask the password again to disable a user who left traces', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(confirmButton());
      http.expectOne(DELETE).flush({ detail: '‹Traces.›', code: 'user_has_traces' }, refusal(409));
      await settle();
      expect(ownPasswordField()).toBeNull();
      await click(confirmButton());
      const request = http.expectOne({ method: 'PATCH', url: 'api/users/2/' });
      expect(request.request.body).toEqual({ is_active: false });
      request.flush({ ...ROSSI, is_active: false });
      await settle();
      await drainLists();
      expectNoTrace(OWN, watched());
    });

    it('starts from an empty field every time the window opens', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(cancelButton());
      await ask('rossi', '«actionResetPassword»', null);
      expect(ownPasswordField()!.value).toBe('');
      expect(q('.fmc-own-password-error', confirmDialog()!)).toBeNull();
    });

    it('leaves nothing of the password after a cancel, a success or the end of the page', async () => {
      await open();
      await ask('rossi', 'Delete');
      await click(cancelButton());
      expectNoTrace(OWN, watched());
      await ask('rossi', 'Delete');
      await click(confirmButton());
      http.expectOne(DELETE).flush(null, NO_CONTENT);
      await settle();
      await drainLists();
      expectNoTrace(OWN, watched());
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http.expectOne(RESET).flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
      expectNoTrace(OWN, watched());
      await click(passwordButton('«close»'));
      await ask('rossi', 'Delete');
      const instances = watched();
      await destroyPage();
      expectNoTrace(OWN, instances);
    });
  });

  describe('the email of another user asks the password of who acts (fmc-django 0.7.3)', () => {
    const PATCH = { method: 'PATCH', url: 'api/users/2/' };
    const field = () => control('current_password') as HTMLInputElement | null;
    const fieldError = () => {
      const id = (field()?.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
      return id.map((part) => text(document.getElementById(part))).join(' ');
    };
    async function editEmail(value: string, record = 'rossi'): Promise<void> {
      await openForm(record);
      await typeInto(control('email'), value);
    }

    it('shows the field only while the email differs from the one that was loaded', async () => {
      await open();
      await openForm('rossi');
      expect(field()).toBeNull();
      await typeInto(control('first_name'), 'Ada');
      expect(field()).toBeNull();
      await typeInto(control('email'), 'new@example.com');
      expect(field()!.type).toBe('password');
      expect(field()!.getAttribute('autocomplete')).toBe('current-password');
      expect(text(document.querySelector(`label[for="${field()!.id}"]`))).toContain(
        '«ownPasswordLabel»',
      );
      await typeInto(field()!, OWN);
      for (const same of ['rossi@example.com', ' ROSSI@Example.com ']) {
        await typeInto(control('email'), 'new@example.com');
        await typeInto(control('email'), same);
        expect(field(), same).toBeNull();
      }
      // What was typed before is not there when the field comes back
      await typeInto(control('email'), '');
      expect(field()!.value).toBe('');
    });

    it('asks it for an email added to a user who had none', async () => {
      await open();
      await openForm('bianchi');
      expect(field()).toBeNull();
      await typeInto(control('email'), 'bianchi@example.com');
      expect(field()).not.toBeNull();
    });

    it('sends the password with the edit, closes the form and leaves nothing of it', async () => {
      await open();
      await editEmail('new@example.com');
      await typeInto(field()!, OWN);
      await submitForm();
      const request = http.expectOne(PATCH);
      expect(request.request.body).toMatchObject({
        email: 'new@example.com',
        current_password: OWN,
      });
      request.flush({ ...ROSSI, email: 'new@example.com' });
      await settle();
      await answerList();
      expect(formDialogOpen()).toBe(false);
      expect(host.saved).toEqual([{ ...ROSSI, email: 'new@example.com' }]);
      expectNoTrace(OWN, watched());
    });

    it('sends no password when the email does not change', async () => {
      await open();
      await openForm('rossi');
      await typeInto(control('first_name'), 'Ada');
      await submitForm();
      const request = http.expectOne(PATCH);
      expect(request.request.body).toMatchObject({ first_name: 'Ada' });
      expect(request.request.body).not.toHaveProperty('current_password');
      request.flush(ROSSI);
      await settle();
      await answerList();
    });

    it('never asks it to create a user', async () => {
      await open();
      await openForm(null);
      await typeInto(control('username'), 'nuovo');
      await typeInto(control('email'), 'nuovo@example.com');
      expect(field()).toBeNull();
      await submitForm();
      const request = http.expectOne({ method: 'POST', url: 'api/users/' });
      expect(request.request.body).not.toHaveProperty('current_password');
      request.flush({ ...CREATED });
      await settle();
      await answerList();
    });

    it('sends nothing without the password, says so under the field and moves the focus there every time', async () => {
      await open();
      await editEmail('new@example.com');
      for (const time of ['first', 'second']) {
        q('.fmc-meta-submit').focus();
        await submitForm();
        http.expectNone(PATCH);
        expect(field()!.getAttribute('aria-invalid'), time).toBe('true');
        expect(fieldError(), time).toContain('«ownPasswordRequired»');
        expect(document.activeElement, time).toBe(field());
      }
      await typeInto(field()!, OWN);
      expect(field()!.getAttribute('aria-invalid')).toBeNull();
    });

    it('shows a wrong password under the field, empties it, keeps the form and sends again', async () => {
      await open();
      await editEmail('new@example.com');
      await typeInto(field()!, OWN);
      await submitForm();
      http.expectOne(PATCH).flush({ current_password: ['‹Invalid password.›'] }, refusal(400));
      await settle();
      expect(formDialogOpen()).toBe(true);
      expect(fieldError()).toContain('‹Invalid password.›');
      expect(field()!.value).toBe('');
      expect(document.activeElement).toBe(field());
      expect(control('email').value).toBe('new@example.com');
      expectNoTrace(OWN, watched());
      await typeInto(field()!, OWN);
      await submitForm();
      const again = http.expectOne(PATCH);
      expect(again.request.body).toMatchObject({ current_password: OWN });
      again.flush(ROSSI);
      await settle();
      await answerList();
    });

    it('shows the field when the server asks it for an email that changed after the list was read', async () => {
      await open();
      await openForm('rossi');
      await typeInto(control('first_name'), 'Ada');
      await submitForm();
      http.expectOne(PATCH).flush({ current_password: ['‹Required.›'] }, refusal(400));
      await settle();
      expect(fieldError()).toContain('‹Required.›');
      await typeInto(field()!, OWN);
      await submitForm();
      const again = http.expectOne(PATCH);
      expect(again.request.body).toMatchObject({ current_password: OWN });
      again.flush(ROSSI);
      await settle();
      await answerList();
    });

    it('shows how long to wait after too many attempts, in the form', async () => {
      await open();
      await editEmail('new@example.com');
      await typeInto(field()!, OWN);
      await submitForm();
      http.expectOne(PATCH).flush({ detail: '‹Too many attempts.›' }, refusal(429));
      await settle();
      expect(text(q('.fmc-form-dialog .fmc-meta-error'))).toContain('‹Too many attempts.›');
      expect(formDialogOpen()).toBe(true);
    });

    it('leaves nothing of the password when the form is closed or the page ends', async () => {
      await open();
      await editEmail('new@example.com');
      await typeInto(field()!, OWN);
      await click(q('.fmc-meta-cancel'));
      await click(q('.fmc-form-dialog-discard'));
      expect(formDialogOpen()).toBe(false);
      expectNoTrace(OWN, watched());
      await editEmail('new@example.com');
      expect(field()!.value).toBe('');
      await typeInto(field()!, OWN);
      const instances = watched();
      await destroyPage();
      expectNoTrace(OWN, instances);
    });
  });

  describe('the two-step verification is unlocked', () => {
    const MFA = { method: 'POST', url: 'api/users/2/mfa-reset/' };

    it('asks first, then sends the password of who acts, says so with a toast and loads the list again', async () => {
      await open();
      await ask('rossi', '«actionMfaReset»');
      expect(dialogTitle()).toBe('«mfaResetTitle rossi»');
      expect(dialogText()).toContain('«mfaResetMessage rossi»');
      expect(text(confirmButton())).toBe('«mfaResetConfirm»');
      await click(confirmButton());
      const request = http.expectOne(MFA);
      expect(request.request.body).toEqual({ current_password: OWN });
      request.flush(null, NO_CONTENT);
      await settle();
      expect(confirmDialog()).toBeUndefined();
      expect(toasts()).toEqual(['«mfaResetDone»']);
      expectNoTrace(OWN, watched());
      await answerList();
    });

    it('sends nothing without the password, and shows a wrong one under the field', async () => {
      await open();
      await ask('rossi', '«actionMfaReset»', null);
      await click(confirmButton());
      http.expectNone((r) => r.method !== 'GET');
      expect(ownPasswordError()).toBe('«ownPasswordRequired»');
      await typeInto(ownPasswordField()!, OWN);
      await click(confirmButton());
      http.expectOne(MFA).flush({ current_password: ['‹Invalid password.›'] }, refusal(400));
      await settle();
      expect(ownPasswordError()).toBe('‹Invalid password.›');
      expect(ownPasswordField()!.value).toBe('');
      await typeInto(ownPasswordField()!, OWN);
      await click(confirmButton());
      http.expectOne(MFA).flush({ detail: '‹Too many attempts.›' }, refusal(429));
      await settle();
      expect(dialogAlert()).toContain('‹Too many attempts.›');
    });

    it('does nothing on «Cancel»', async () => {
      await open();
      await ask('rossi', '«actionMfaReset»');
      await click(cancelButton());
      expect(confirmDialog()).toBeUndefined();
      http.expectNone((r) => r.method !== 'GET');
    });

    it('keeps the window open with the reason of a refusal', async () => {
      await open();
      await ask('rossi', '«actionMfaReset»');
      await click(confirmButton());
      http.expectOne(MFA).flush({ detail: 'You cannot unlock this user.' }, refusal(403));
      await settle();
      expect(dialogAlert()).toContain('You cannot unlock this user.');
      expect(toasts()).toEqual([]);
    });

    it('sends once, even when the button is pressed again while the request runs', async () => {
      await open();
      await ask('rossi', '«actionMfaReset»');
      confirmButton().click();
      confirmButton().click();
      await settle();
      http.expectOne(MFA).flush(null, NO_CONTENT);
      await settle();
      await answerList();
    });
  });

  describe('the page is destroyed', () => {
    it('during a disabling without errors, windows or toasts when the answer arrives', async () => {
      await open();
      await ask('rossi', '«actionDisable»');
      await click(confirmButton());
      const request = http.expectOne({ method: 'PATCH', url: 'api/users/2/' });
      await destroyPage();
      expect(request.cancelled).toBe(false);
      request.flush({ ...ROSSI, is_active: false });
      await wait(0);
      expect(openDialogs()).toHaveLength(0);
      expect(consoleCalls).toEqual([]);
      http.expectNone(isList);
      expect(outcomes()).toEqual(['success rossi: «disableDone»']);
    });

    it('during a reset: no window, no password anywhere, no errors', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      const request = http.expectOne({ method: 'POST', url: 'api/users/2/reset-password/' });
      const instances = watched();
      await destroyPage();
      expect(request.cancelled).toBe(false);
      request.flush({ temporary_password: TEMP });
      await wait(0);
      expect(passwordDialog()).toBeNull();
      expect(openDialogs()).toHaveLength(0);
      expect(consoleCalls).toEqual([]);
      expectNoTrace(TEMP, instances);
      // The password nobody can see any more: the toast stays and says to reset again
      expect(outcomes()).toEqual(['warn rossi: «passwordLost»']);
    });

    it('during a creation: no window, no password anywhere, no errors', async () => {
      await open();
      await openForm(null);
      await typeInto(control('username'), 'nuovo');
      const instances = watched();
      await submitForm();
      const request = http.expectOne({ method: 'POST', url: 'api/users/' });
      await destroyPage();
      expect(request.cancelled).toBe(false);
      request.flush({ ...CREATED, temporary_password: TEMP });
      await wait(0);
      expect(passwordDialog()).toBeNull();
      expect(openDialogs()).toHaveLength(0);
      expect(consoleCalls).toEqual([]);
      expectNoTrace(TEMP, instances);
      expect(outcomes()).toHaveLength(1);
      expect(outcomes()[0]).toContain('warn nuovo: ');
      expect(outcomes()[0]).toContain('«passwordLost»');
    });

    it('during a deletion refused by the server: the toast says the reason', async () => {
      await open();
      // Delete asks the password of who acts
      await ask('rossi', 'Delete');
      await click(confirmButton());
      const request = http.expectOne({ method: 'DELETE', url: 'api/users/2/' });
      await destroyPage();
      request.flush({ detail: 'It has traces.' }, { status: 409, statusText: 'x' });
      await wait(0);
      expect(outcomes()).toEqual(['error rossi: It has traces.']);
    });

    it('while the window of the password is open: nothing of it is left anywhere', async () => {
      await open();
      await ask('rossi', '«actionResetPassword»');
      await click(confirmButton());
      http
        .expectOne({ method: 'POST', url: 'api/users/2/reset-password/' })
        .flush({ temporary_password: TEMP });
      await settle();
      await drainLists();
      const instances = watched();
      expect(occurrences(TEMP)).toBe(1);
      await destroyPage();
      await wait(0);
      expectNoTrace(TEMP, instances);
    });

    it('while the list is loading, without errors', async () => {
      await create();
      const request = listRequest();
      await destroyPage();
      if (!request.cancelled) request.flush({ count: 0, results: [] });
      await wait(0);
      expect(consoleCalls).toEqual([]);
    });
  });

  describe('a creation that outlives its window or its page', () => {
    const send = async () => {
      await openForm(null);
      await typeInto(control('username'), 'nuovo');
      await submitForm();
      return http.expectOne({ method: 'POST', url: 'api/users/' });
    };

    it('shows the temporary password when only the window was closed, the page alive', async () => {
      await open();
      const request = await send();
      // Nothing to lose: no question, and the creation goes on
      escape(control('username'));
      await settle();
      expect(formDialogOpen()).toBe(false);
      expect(request.cancelled).toBe(false);
      request.flush({ ...CREATED, temporary_password: TEMP });
      await settle();
      expect(passwordDialog()).not.toBeNull();
      expect(text(passwordValue())).toBe(TEMP);
      await drainLists();
    });

    it('tells the project after the page is left, without the password', async () => {
      const heard: unknown[] = [];
      await open({
        config: { form: { savedAway: (response) => (heard.push(response), 'More.') } },
      });
      const request = await send();
      await destroyPage();
      request.flush({ ...CREATED, temporary_password: TEMP });
      await wait(0);
      expect(heard).toEqual([CREATED]);
      expect(JSON.stringify(heard)).not.toContain(TEMP);
      expect(TestBed.inject(FmcToastService).messages()[0].detail).toBe('«passwordLost» More.');
    });

    it('says that the password is lost also when `savedAway` of the project fails', async () => {
      const savedAway = () => {
        throw new Error('site');
      };
      await open({ config: { form: { savedAway } } });
      const request = await send();
      await destroyPage();
      request.flush({ ...CREATED, temporary_password: TEMP });
      await wait(0);
      expect(TestBed.inject(FmcToastService).messages()[0].detail).toBe('«passwordLost»');
      expect(consoleCalls).toEqual([]);
    });
  });

  describe('the page does not know the password after a window is replaced', () => {
    it('shows the second password only, after the first window is closed with the page still alive', async () => {
      await open();
      for (const secret of [TEMP, TEMP_2]) {
        await ask('rossi', '«actionResetPassword»');
        await click(confirmButton());
        http
          .expectOne({ method: 'POST', url: 'api/users/2/reset-password/' })
          .flush({ temporary_password: secret });
        await settle();
        await drainLists();
        expect(text(passwordValue())).toBe(secret);
        const instances = watched();
        await click(passwordButton('«close»'));
        await wait(0);
        await settle();
        await drainLists();
        expectNoTrace(secret, instances);
      }
    });
  });
});
