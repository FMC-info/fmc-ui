import { HttpContext, HttpContextToken, provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import {
  FMC_AUTH_PAGES,
  FMC_AUTH_SESSION,
  FMC_LOGIN_FIELD,
  FMC_PROFILE,
  type FmcAuthSession,
  type FmcLoginField,
  type FmcProfileConfig,
} from '@fmc/ui/auth-session';
import { FmcToastService } from '@fmc/ui/feedback';
import { FmcMfaManage, type FmcMfaStatus } from '@fmc/ui/mfa';
import { FMC_PROFILE_TEXTS_EN } from '@fmc/ui/texts';
import { FmcUnsavedChanges, fmcUnsavedChangesGuard } from '@fmc/ui/unsaved-changes';
import { FmcProfilePage } from './profile-page';

@Component({ selector: 'fmc-elsewhere', template: '' })
class Elsewhere {}

const SET_PASSWORD = 'api/auth/users/set_password/';
const CONFIG = 'api/auth/config/';
const MFA_STATUS = 'api/auth/mfa/';
const NO_CONTENT = { status: 204, statusText: 'No Content' };
const BAD_REQUEST = { status: 400, statusText: 'Bad Request' };
const T = FMC_PROFILE_TEXTS_EN;

const MARK = new HttpContextToken<boolean>(() => false);
const marked = (): HttpContext => new HttpContext().set(MARK, true);
const SESSION_MARK = new HttpContextToken<boolean>(() => false);
const sessionMarked = (): HttpContext => new HttpContext().set(SESSION_MARK, true);

interface Person {
  username: string;
  email: string | null;
  name: string;
}
const PERSON: Person = { username: 'mario', email: 'mario@example.it', name: 'Mario Rossi' };

const FIELDS: FmcProfileConfig<Person> = {
  fields: (user) => [
    { label: 'Username', value: user.username },
    { label: 'Email', value: user.email },
    { label: 'Name', value: user.name },
  ],
};

const OFF: FmcMfaStatus = {
  required: false,
  allowed: [],
  registered: [],
  passkeys: [],
  backup_codes_left: 0,
};
const ON: FmcMfaStatus = { ...OFF, allowed: ['totp', 'passkey'] };

const RULES = [
  { rule: 'minlength', value: 15, text: 'At least 15 characters' },
  { rule: 'common', text: 'Not a common password' },
];

interface Options {
  user?: Person;
  field?: FmcLoginField;
  /** The site gives no `FMC_LOGIN_FIELD`: the page reads it from `config/`. */
  readField?: boolean;
  sessionContext?: () => HttpContext;
  mfa?: FmcMfaStatus;
  /** `null`: a backend that does not say the requirements. */
  rules?: readonly object[] | null;
}

describe('FmcProfilePage', () => {
  let fixture: ComponentFixture<FmcProfilePage>;
  let page: HTMLElement;
  let http: HttpTestingController;
  let router: Router;
  let configRead: TestRequest;
  const user = signal<object | null>(PERSON);
  const clear = vi.fn();

  async function settle(): Promise<void> {
    // The shared read of `config/` is a promise: a turn of the loop, then the render
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function open(options: Options = {}): Promise<void> {
    user.set(options.user ?? PERSON);
    const session: FmcAuthSession = {
      user,
      load: () => of({}),
      clear,
      signOut: () => of(undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: FMC_AUTH_SESSION, useValue: session },
        { provide: FMC_PROFILE, useValue: FIELDS },
        {
          provide: FMC_LOGIN_FIELD,
          useValue: options.readField ? null : (options.field ?? 'username'),
        },
        {
          provide: FMC_AUTH_PAGES,
          useValue: {
            context: marked,
            sessionContext: options.sessionContext,
            paths: { login: 'entra' },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(FmcProfilePage);
    page = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const rules = options.rules === undefined ? RULES : options.rules;
    configRead = http.expectOne(CONFIG);
    configRead.flush({
      login_field: 'username',
      ...(rules ? { password_rules: rules } : {}),
    });
    http.expectOne(MFA_STATUS).flush(options.mfa ?? OFF);
    await settle();
  }

  beforeEach(() => clear.mockReset());

  afterEach(() => http.verify());

  function type(id: string, value: string): void {
    const input = page.querySelector<HTMLInputElement>(`#fmc-profile-${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function change(current: string, next: string, confirm = next): Promise<void> {
    type('current', current);
    type('new', next);
    type('confirm', confirm);
    page.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  const field = (id: string) => page.querySelector<HTMLInputElement>(`#fmc-profile-${id}`)!;

  // Texts of the messages the field points to with aria-describedby, one per element with that id
  function describedBy(id: string): string[] {
    const ids = field(id).getAttribute('aria-describedby')?.split(' ') ?? [];
    return ids.map((part) => page.querySelector(`#${part}`)?.textContent?.trim() ?? '');
  }

  // The items of a field whose error is a list, only if the field points to it
  function listed(id: string): string[] {
    const ids = field(id).getAttribute('aria-describedby')?.split(' ') ?? [];
    if (!ids.includes(`fmc-profile-${id}-error`)) return [];
    return Array.from(page.querySelectorAll(`#fmc-profile-${id}-error li`), (li) =>
      (li.textContent ?? '').trim(),
    );
  }

  const head = () => page.querySelector('fmc-message')?.textContent?.trim() ?? '';
  const data = () =>
    Array.from(page.querySelectorAll('dl dt'), (dt) => [
      dt.textContent!.trim(),
      dt.nextElementSibling!.textContent!.trim(),
    ]);
  const toasts = () => TestBed.inject(FmcToastService).messages();
  const subtitle = () => page.querySelector('.fmc-profile-subtitle')!.textContent!.trim();

  it('shows the fields the site declares, read only', async () => {
    await open();

    expect(page.querySelector('h1')!.textContent).toBe(T.title);
    expect(data()).toEqual([
      ['Username', 'mario'],
      ['Email', 'mario@example.it'],
      ['Name', 'Mario Rossi'],
    ]);
    expect(page.querySelector('dl input')).toBeNull();
  });

  it('shows a dash for what is missing, never «null»', async () => {
    await open({ user: { ...PERSON, email: null, name: '' } });

    expect(data().slice(1)).toEqual([
      ['Email', '—'],
      ['Name', '—'],
    ]);
  });

  it.each([
    ['username', T.dataHelpUsername],
    ['email', T.dataHelpEmail],
  ] as const)('explains the data for who signs in with the %s', async (name, help) => {
    await open({ field: name });

    expect(page.querySelector('.fmc-profile-help')!.textContent!.trim()).toBe(help);
  });

  it('with sessionContext uses it for the read and the change, not the one of the guests', async () => {
    await open({ sessionContext: sessionMarked, readField: true });
    expect(configRead.request.context.get(SESSION_MARK)).toBe(true);
    expect(configRead.request.context.get(MARK)).toBe(false);

    await change('current-one', 'another');

    const request = http.expectOne(SET_PASSWORD);
    expect(request.request.context.get(SESSION_MARK)).toBe(true);
    expect(request.request.context.get(MARK)).toBe(false);
    request.flush(null, NO_CONTENT);
  });

  it.each([
    { name: 'sessionContext', sessionContext: sessionMarked, mark: SESSION_MARK },
    { name: 'context', sessionContext: undefined, mark: MARK },
  ])(
    'with the login field given by the site, reads the requirements with $name',
    async ({ sessionContext, mark }) => {
      await open({ sessionContext, field: 'username' });

      expect(configRead.request.context.get(mark)).toBe(true);
    },
  );

  it('with backup codes on screen and the way out refused, says the change and stays usable', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'profile', component: FmcProfilePage, canDeactivate: [fmcUnsavedChangesGuard] },
          { path: 'entra', component: Elsewhere },
        ]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: FMC_AUTH_SESSION,
          useValue: { user, load: () => of({}), clear, signOut: () => of(undefined) },
        },
        { provide: FMC_PROFILE, useValue: FIELDS },
        { provide: FMC_LOGIN_FIELD, useValue: 'username' },
        { provide: FMC_AUTH_PAGES, useValue: { paths: { login: 'entra' } } },
      ],
    });
    user.set(PERSON);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create('/profile');
    // Only the render and the wait of the fixture are used, not its component
    fixture = harness.fixture as unknown as ComponentFixture<FmcProfilePage>;
    page = harness.routeNativeElement as HTMLElement;
    http.expectOne(CONFIG).flush({ login_field: 'username' });
    http.expectOne(MFA_STATUS).flush({ ...ON, registered: ['totp'], backup_codes_left: 8 });
    await settle();
    // New backup codes, on screen and not yet saved
    Array.from(page.querySelectorAll('button'))
      .find((button) => button.textContent!.includes('Create new codes'))!
      .click();
    await settle();
    const own = page.querySelector<HTMLInputElement>('fmc-own-password-field input')!;
    own.value = 'x';
    own.dispatchEvent(new Event('input'));
    page.querySelector<HTMLButtonElement>('.fmc-confirm-dialog-confirm')!.click();
    await settle();
    http.expectOne('api/auth/mfa/backup-codes/').flush({ backup_codes: ['C1'] });
    await settle();
    http.expectOne(MFA_STATUS).flush(ON);
    await settle();
    // No window of the question in this test: the guard refuses, as «stay» does
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await change('current-one', 'another');
    http.expectOne(SET_PASSWORD).flush(null, NO_CONTENT);
    await settle();

    expect(router.url).toBe('/profile');
    expect(head()).toContain(T.changed);
    const submit = page.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.disabled).toBe(false);
    expect(submit.textContent).not.toContain(T.saving);
    expect(page.querySelector('fmc-mfa-backup-codes')).not.toBeNull();
    error.mockRestore();
  });

  it('has the bar of every sheet at the end of the form', async () => {
    await open();

    const bar = page.querySelector('form')!.lastElementChild!;
    expect(bar.classList).toContain('fmc-form-actions');
    expect(Array.from(bar.querySelectorAll('button'), (b) => b.textContent!.trim())).toEqual([
      T.changeSubmit,
    ]);
  });

  it('has no second factor section with both methods off', async () => {
    await open({ mfa: OFF });

    const section = page.querySelector<HTMLElement>('fmc-mfa-manage')!;
    expect(section.hidden).toBe(true);
    expect(section.textContent!.trim()).toBe('');
    expect(subtitle()).toBe(T.subtitle);
  });

  it('has the second factor section with a method on', async () => {
    await open({ mfa: ON });

    const section = page.querySelector<HTMLElement>('fmc-mfa-manage')!;
    expect(fixture.debugElement.query(By.directive(FmcMfaManage))).not.toBeNull();
    expect(section.hidden).toBe(false);
    expect(section.classList).toContain('fmc-profile-card');
    expect(section.textContent).toContain('Two-step verification');
    expect(subtitle()).toBe(T.subtitleTwoStep);
  });

  it('lists under the new password the requirements of the backend', async () => {
    await open();

    const items = page.querySelectorAll('fmc-password-checklist li');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('At least 15 characters');
    expect(items[1].textContent).toContain('Not a common password');
    type('new', 'a-very-long-password');
    await settle();
    expect(items[0].classList).toContain('fmc-checklist-met');
  });

  it('lists nothing with a backend that does not say the requirements', async () => {
    await open({ rules: null });

    expect(page.querySelector('fmc-password-checklist li')).toBeNull();
  });

  it('sends the current password and the new one, with the context of the pages', async () => {
    await open();
    await change('old-one', 'short');

    const request = http.expectOne(SET_PASSWORD);
    expect(request.request.body).toEqual({ current_password: 'old-one', new_password: 'short' });
    expect(request.request.context.get(MARK)).toBe(true);
    request.flush(null, NO_CONTENT);
  });

  it('after the change forgets the session and goes to sign-in with its notice', async () => {
    await open();
    const changes = TestBed.inject(FmcUnsavedChanges);
    expect(changes.hasChanges()).toBe(false);
    await change('old-one', 'another-one');
    expect(changes.hasChanges()).toBe(true);

    http.expectOne(SET_PASSWORD).flush(null, NO_CONTENT);
    await settle();

    expect(clear).toHaveBeenCalledOnce();
    expect(router.navigate).toHaveBeenCalledWith(['/entra'], {
      queryParams: { notice: 'password-changed' },
    });
    // U29: nothing to ask on the way out, and nothing of the passwords is left
    expect(changes.hasChanges()).toBe(false);
    expect([field('current').value, field('new').value, field('confirm').value]).toEqual([
      '',
      '',
      '',
    ]);
    expect(toasts()).toEqual([]);
  });

  it('with two different new passwords sends nothing', async () => {
    await open();
    await change('old-one', 'new-one', 'another-one');

    http.expectNone(SET_PASSWORD);
    expect(describedBy('confirm')).toEqual([T.mismatch]);
  });

  it('says a mismatch at the head until it is corrected', async () => {
    await open();
    await change('old-one', 'new-one', 'another-one');
    expect(head()).toContain(T.checkFields);

    type('confirm', 'new-one');
    await settle();
    expect(head()).not.toContain(T.checkFields);
  });

  it('forgets the mismatch as soon as one of the two fields changes', async () => {
    await open();
    await change('old-one', 'new-one', 'another-one');

    type('confirm', 'new-one');
    await settle();
    expect(describedBy('confirm')).toEqual([]);

    await change('old-one', 'new-one', 'another-one');
    type('new', 'another-one');
    await settle();
    expect(describedBy('confirm')).toEqual([]);
  });

  it('with the current one empty and two different new ones, says both at once', async () => {
    await open();
    document.body.appendChild(page);

    await change('', 'new-one', 'another-one');

    http.expectNone(SET_PASSWORD);
    expect(describedBy('current')).toEqual([T.currentRequired]);
    expect(describedBy('new')).toEqual([]);
    expect(describedBy('confirm')).toEqual([T.mismatch]);
    expect(head()).toContain(T.checkFields);
    expect(document.activeElement).toBe(field('current'));
    page.remove();
  });

  it('focuses the first field in error, also when only the last one is', async () => {
    await open();
    document.body.appendChild(page);

    await change('old-one', 'new-one', 'another-one');

    expect(document.activeElement).toBe(field('confirm'));
    page.remove();
  });

  it('focuses the field the server refused', async () => {
    await open();
    document.body.appendChild(page);
    await change('old-one', 'new-one');

    http.expectOne(SET_PASSWORD).flush({ new_password: ['Too common.'] }, BAD_REQUEST);
    await settle();

    expect(document.activeElement).toBe(field('new'));
    page.remove();
  });

  it('with empty fields sends nothing and ties each message to its field', async () => {
    await open();
    await change('', '');

    http.expectNone(SET_PASSWORD);
    expect(describedBy('current')).toEqual([T.currentRequired]);
    expect(describedBy('new')).toEqual([T.newRequired]);
    expect(describedBy('confirm')).toEqual([T.confirmRequired]);
    expect(field('new').getAttribute('aria-invalid')).toBe('true');
  });

  it('puts the refusals of the server on their fields, each until it changes', async () => {
    await open();
    await change('wrong', '123');
    http
      .expectOne(SET_PASSWORD)
      .flush({ current_password: ['Not correct.'], new_password: ['Too short.'] }, BAD_REQUEST);
    await settle();
    expect(describedBy('current')).toEqual(['Not correct.']);
    expect(describedBy('new')).toEqual(['Too short.']);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();

    type('current', 'right');
    await settle();
    expect(describedBy('current')).toEqual([]);
    expect(describedBy('new')).toEqual(['Too short.']);

    type('new', 'a-much-longer-one');
    await settle();
    expect(describedBy('new')).toEqual([]);
  });

  it('reads every rule the server refuses under the new password', async () => {
    await open();
    await change('old-one', '123');
    http
      .expectOne(SET_PASSWORD)
      .flush({ new_password: ['Too short.', 'Too common.'] }, BAD_REQUEST);
    await settle();

    expect(listed('new')).toEqual(['Too short.', 'Too common.']);
  });

  it('lets each password be shown and tells the password manager what it is', async () => {
    await open();

    expect(field('current').getAttribute('autocomplete')).toBe('current-password');
    expect(field('new').getAttribute('autocomplete')).toBe('new-password');
    expect(field('confirm').getAttribute('autocomplete')).toBe('new-password');
    const toggles = page.querySelectorAll<HTMLButtonElement>('fmc-password-field button');
    expect(toggles).toHaveLength(3);
    toggles[1].click();
    await settle();
    expect(field('new').type).toBe('text');
    expect(field('current').type).toBe('password');
  });

  describe('the message at the head (U10)', () => {
    it('stays for what the browser found until the form is right', async () => {
      await open();
      await change('', '');
      expect(head()).toContain(T.checkFields);

      type('current', 'old-one');
      type('new', 'new-one');
      await settle();
      expect(head()).toContain(T.checkFields);

      type('confirm', 'new-one');
      await settle();
      expect(head()).not.toContain(T.checkFields);
    });

    it('goes when the field the server refused changes', async () => {
      await open();
      await change('wrong', 'new-one');
      http.expectOne(SET_PASSWORD).flush({ current_password: ['Wrong.'] }, BAD_REQUEST);
      await settle();
      expect(head()).toContain(T.checkFields);

      type('current', 'right');
      await settle();
      expect(head()).not.toContain(T.checkFields);
    });

    it('keeps a general error of the server while the person writes', async () => {
      await open();
      await change('old-one', 'new-one');
      http.expectOne(SET_PASSWORD).flush({}, { status: 429, statusText: 'Too Many Requests' });
      await settle();

      type('current', 'other');
      await settle();

      expect(head()).toContain(T.throttled);
    });

    it.each([
      { status: 0, text: T.networkError },
      { status: 500, text: T.serverError },
      { status: 418, text: T.genericError },
    ])('says status $status with its own words, never the body', async ({ status, text }) => {
      await open();
      await change('old-one', 'new-one');
      const request = http.expectOne(SET_PASSWORD);
      if (status === 0) request.error(new ProgressEvent('error'));
      else request.flush({ detail: 'relation does not exist' }, { status, statusText: 'x' });
      await settle();

      expect(head()).toContain(text);
      expect(page.textContent).not.toContain('relation does not exist');
      expect(toasts().map((m) => m.summary)).toEqual([text]);
    });
  });

  // A18: a write is not cancelled by leaving the page, and its outcome is still told
  it.each([
    { name: 'refused', answer: { current_password: ['Wrong.'] }, status: 400, told: T.notChanged },
    { name: 'gone through', answer: null, status: 204, told: T.changed },
  ])('change $name after the page was left: a toast says it', async ({ answer, status, told }) => {
    await open();
    await change('old-one', 'new-one');
    const request = http.expectOne(SET_PASSWORD);
    fixture.destroy();

    expect(request.cancelled).toBe(false);
    request.flush(answer, { status, statusText: 'Answer' });

    expect(toasts().map((m) => m.summary)).toEqual([told]);
    expect(toasts()[0].detail).toBe(answer ? 'Wrong.' : undefined);
  });

  it('says nothing of a change that ends after a wanted sign-out', async () => {
    await open();
    await change('old-one', 'new-one');
    const request = http.expectOne(SET_PASSWORD);
    fixture.destroy();
    TestBed.inject(FmcToastService).clear();

    request.flush(null, NO_CONTENT);

    expect(toasts()).toEqual([]);
  });
});
