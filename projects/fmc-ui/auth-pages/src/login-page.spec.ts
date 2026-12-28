import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  FMC_AUTH_PAGES,
  FMC_AUTH_SESSION,
  FMC_LOGIN_FIELD,
  fmcAuthRoutes,
  type FmcAuthPagesConfig,
  type FmcLoginField,
} from '@fmc/ui/auth-session';
import { FMC_QR_MATRIX, FMC_WEBAUTHN, FmcMfaSetup, FmcMfaVerify } from '@fmc/ui/mfa';
import { FmcLoginPage } from './login-page';
import { MARK, marked, ME, sessionProvider, setCookie, typeIn } from './test-session';

@Component({ selector: 'fmc-elsewhere', template: '' })
class Elsewhere {}

const LOGIN = 'api/auth/login/';
const CSRF = 'api/auth/csrf/';
const CONFIG = 'api/auth/config/';
const NO_CONTENT = { status: 204, statusText: 'No Content' };
const PERSON = { id: 7, password_change_required: false };
const MFA_STEP = {
  mfa_required: true,
  setup_required: false,
  methods: ['totp', 'passkey'],
  ticket: 'ticket-1',
};

describe('FmcLoginPage', () => {
  let fixture: ComponentFixture<unknown>;
  let page: HTMLElement;
  let http: HttpTestingController;
  let router: Router;

  // The page opens from a real route, with its query string (returnUrl, notice)
  async function open(
    options: {
      query?: string;
      field?: FmcLoginField | null;
      config?: FmcAuthPagesConfig;
    } = {},
  ): Promise<void> {
    const { query = '', field = 'username', config = { home: '/home' } } = options;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', component: FmcLoginPage }]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        sessionProvider(),
        { provide: FMC_AUTH_PAGES, useValue: config },
        { provide: FMC_LOGIN_FIELD, useValue: field },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create(`/login${query}`);
    // From here on, the navigations after sign-in are observed, not run
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = harness.fixture;
    page = harness.routeNativeElement as HTMLElement;
  }

  const username = '#fmc-login-username';
  const password = '#fmc-login-password';
  const input = (selector: string) => page.querySelector<HTMLInputElement>(selector)!;
  const button = () => page.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const head = () => page.querySelector('form .alert[role="alert"]')?.textContent?.trim();
  const session = () => TestBed.inject(FMC_AUTH_SESSION);

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function submit(): Promise<void> {
    page.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  async function fillAndSubmit(name = 'mario', secret = 'x'): Promise<void> {
    typeIn(page, username, name);
    typeIn(page, password, secret);
    await submit();
  }

  async function signIn(profile: object = PERSON): Promise<void> {
    await fillAndSubmit();
    http.expectOne(LOGIN).flush(null, NO_CONTENT);
    http.expectOne(ME).flush(profile);
  }

  const labelOf = (id: string): string => {
    const label = page.querySelector(`label[for="${id}"]`)!.cloneNode(true) as HTMLElement;
    label.querySelector('.fmc-field-required')?.remove();
    return label.textContent!.trim();
  };

  const described = (selector: string): string[] =>
    (input(selector).getAttribute('aria-describedby')?.split(' ') ?? []).map(
      (id) => page.querySelector(`#${id}`)?.textContent?.trim() ?? '',
    );

  beforeEach(() => setCookie('abc'));

  afterEach(() => {
    setCookie(null);
    // The components of the second factor start by themselves: their requests are theirs to test
    http.match((request) => request.url.startsWith('api/auth/mfa/'));
    http.verify();
  });

  it('asks for the username as text, and for the password with no minimum length', async () => {
    await open();

    expect(page.querySelector('h1')?.textContent).toBe('Log in');
    expect(labelOf('fmc-login-username')).toBe('Username');
    expect(input(username).type).toBe('text');
    expect(input(username).getAttribute('autocomplete')).toBe('username');
    expect(input(password).getAttribute('autocomplete')).toBe('current-password');
    expect(input(password).getAttribute('placeholder')).toBe('Password');
    expect(input(password).hasAttribute('minlength')).toBe(false);
    expect(page.querySelector('.fmc-auth-legal')).toBeNull();
    expect(button().classList.contains('btn-lg')).toBe(true);
  });

  it('asks for the email with the email login, and sends it under that name', async () => {
    await open({ field: 'email' });

    expect(labelOf('fmc-login-email')).toBe('Email');
    expect(input('#fmc-login-email').type).toBe('email');
    typeIn(page, '#fmc-login-email', 'a@b.it');
    typeIn(page, password, 'x');
    await submit();

    const request = http.expectOne(LOGIN);
    expect(request.request.body).toEqual({ email: 'a@b.it', password: 'x' });
    request.flush(null, NO_CONTENT);
    http.expectOne(ME).flush(PERSON);
  });

  it('with the email login refuses what is not an address, and says which field is missing', async () => {
    await open({ field: 'email' });

    typeIn(page, password, 'x');
    await submit();
    expect(described('#fmc-login-email')).toEqual(['Enter your email.']);

    typeIn(page, '#fmc-login-email', 'mario');
    await submit();
    http.expectNone(LOGIN);
    expect(input('#fmc-login-email').getAttribute('aria-invalid')).toBe('true');
    expect(head()).toBe('Check the highlighted fields.');
  });

  it('reads the login field from the backend when the site does not give it', async () => {
    await open({ field: null });

    expect(page.querySelector('form')).toBeNull();
    expect(page.querySelector('[role="status"]')?.textContent?.trim()).toBe('Loading…');

    http.expectOne(CONFIG).flush({ login_field: 'username' });
    // The shared read of `config/` is a promise: a turn of the loop, then the render
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();
    expect(input(username)).not.toBeNull();
  });

  // A guessed field would turn a username login into an email one, where nobody gets in
  it.each([
    ['the network is down', 0],
    ['the limit is reached', 429],
    ['the server fails', 503],
  ])('shows no form when %s, but the failure and a button that reads again', async (_w, status) => {
    await open({ field: null, config: { context: marked } });
    const request = http.expectOne(CONFIG);
    expect(request.request.context.get(MARK)).toBe(true);
    if (status === 0) request.error(new ProgressEvent('error'));
    else request.flush('boom', { status, statusText: 'x' });
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();

    expect(page.querySelector('form')).toBeNull();
    expect(page.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'The form could not be loaded. Check the connection and try again.',
    );
    expect(button()).toBeNull();
    const retry = page.querySelector<HTMLButtonElement>('button')!;
    expect(retry.textContent?.trim()).toBe('Try again');

    retry.click();
    await settle();
    expect(page.querySelector('[role="status"]')?.textContent?.trim()).toBe('Loading…');
    http.expectOne(CONFIG).flush({ login_field: 'username' });
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();

    expect(input(username)).not.toBeNull();
    expect(page.querySelector('[role="alert"]')).toBeNull();
    // The button pressed is gone: the focus goes to the first field
    expect(document.activeElement).toBe(input(username));
  });

  it('after a failed «Try again» the focus is back on its button', async () => {
    await open({ field: null });
    const fail = async () => {
      http.expectOne(CONFIG).error(new ProgressEvent('error'));
      await new Promise<void>((resolve) => setTimeout(resolve));
      await settle();
    };
    await fail();

    const first = page.querySelector<HTMLButtonElement>('button')!;
    first.focus();
    first.click();
    await settle();
    await fail();

    const retry = page.querySelector<HTMLButtonElement>('button')!;
    expect(retry.textContent?.trim()).toBe('Try again');
    expect(document.activeElement).toBe(retry);
  });

  it('keeps nothing about the person in the storage of the browser after the sign-in', async () => {
    localStorage.clear();
    sessionStorage.clear();
    await open();

    await signIn();

    expect(session().user()).toEqual(PERSON);
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });

  it('does not check the format of a username', async () => {
    await open();

    await fillAndSubmit('not-an@address', 'x');

    const request = http.expectOne(LOGIN);
    expect(request.request.body).toEqual({ username: 'not-an@address', password: 'x' });
    request.flush(null, NO_CONTENT);
    http.expectOne(ME).flush(PERSON);
  });

  it('with an empty form sends nothing, ties each message to its field and focuses the first', async () => {
    await open();
    document.body.appendChild(fixture.nativeElement);

    await submit();

    http.expectNone(LOGIN);
    expect(head()).toBe('Check the highlighted fields.');
    expect(described(username)).toEqual(['Enter your username.']);
    expect(described(password)).toEqual(['Enter your password.']);
    expect(input(username).getAttribute('aria-invalid')).toBe('true');
    expect(input(password).getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input(username));

    typeIn(page, username, 'mario');
    await submit();
    expect(document.activeElement).toBe(input(password));
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('drops the message at the head once the fields are filled', async () => {
    await open();
    await submit();

    typeIn(page, username, 'mario');
    typeIn(page, password, 'x');
    await settle();

    expect(head()).toBeUndefined();
  });

  it.each([
    [400, { non_field_errors: ['Wrong credentials.'] }, 'Wrong credentials.'],
    [429, {}, 'Too many attempts.'],
  ])('keeps a %i at the head, back after «check the fields»', async (status, body, told) => {
    await open();
    await fillAndSubmit();
    http.expectOne(LOGIN).flush(body, { status, statusText: 'Refused' });
    await settle();
    expect(head()).toContain(told);
    expect(button().disabled).toBe(false);
    expect(router.navigateByUrl).not.toHaveBeenCalled();

    typeIn(page, password, '');
    await submit();
    expect(head()).toBe('Check the highlighted fields.');

    typeIn(page, password, 'y');
    await settle();
    expect(head()).toContain(told);
  });

  it.each([
    [0, 'The server cannot be reached.'],
    [503, 'The server had a problem.'],
  ])('with status %i says it itself and shows no body', async (status, told) => {
    await open({ config: { context: marked } });
    await fillAndSubmit();
    const request = http.expectOne(LOGIN);
    expect(request.request.context.get(MARK)).toBe(true);
    if (status === 0) request.error(new ProgressEvent('error'));
    else request.flush('boom', { status, statusText: 'x' });
    await settle();

    expect(head()).toContain(told);
    expect(page.textContent).not.toContain('boom');
  });

  it('passes the context of the site to the cookie, the sign-in and the profile', async () => {
    setCookie(null);
    await open({ config: { context: marked } });
    await fillAndSubmit();

    const csrf = http.expectOne(CSRF);
    expect(csrf.request.context.get(MARK)).toBe(true);
    csrf.flush(null, NO_CONTENT);
    const login = http.expectOne(LOGIN);
    expect(login.request.context.get(MARK)).toBe(true);
    login.flush(null, NO_CONTENT);
    const me = http.expectOne(ME);
    expect(me.request.context.get(MARK)).toBe(true);
    me.flush(PERSON);
  });

  it('on an expired CSRF cookie asks for a new one and signs in', async () => {
    await open();
    await fillAndSubmit();

    http
      .expectOne(LOGIN)
      .flush({ detail: 'CSRF Failed: token.' }, { status: 403, statusText: 'x' });
    http.expectOne(CSRF).flush(null, NO_CONTENT);
    http.expectOne(LOGIN).flush(null, NO_CONTENT);
    http.expectOne(ME).flush(PERSON);

    expect(router.navigateByUrl).toHaveBeenCalledWith('/home');
  });

  it('after a 204 loads the user and goes where the returnUrl asks', async () => {
    await open({ query: `?returnUrl=${encodeURIComponent('/archive?page=2')}` });

    await signIn();

    expect(session().user()).toEqual(PERSON);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/archive?page=2');
  });

  it('without a returnUrl goes home, the root when the site names none', async () => {
    await open({ config: {} });

    await signIn();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it.each(['https://evil.example/', '//evil.example', '/login', '/forgot-password'])(
    'ignores the unsafe returnUrl %s',
    async (returnUrl) => {
      await open({ query: `?returnUrl=${encodeURIComponent(returnUrl)}` });

      await signIn();

      expect(router.navigateByUrl).toHaveBeenCalledWith('/home');
    },
  );

  it('with a temporary password goes to the forced change, not to the returnUrl', async () => {
    await open({ query: `?returnUrl=${encodeURIComponent('/archive')}` });

    await signIn({ ...PERSON, password_change_required: true });

    expect(router.navigateByUrl).toHaveBeenCalledOnce();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/change-password');
  });

  it('turns the button off while signing in, and sends once', async () => {
    await open();
    await fillAndSubmit();

    expect(button().disabled).toBe(true);
    expect(button().textContent).toContain('Signing in…');
    await submit();

    http.expectOne(LOGIN).flush(null, NO_CONTENT);
    http.expectOne(ME).flush(PERSON);
  });

  const verify = () => fixture.debugElement.query(By.directive(FmcMfaVerify));

  async function reachSecondStep(step: object = MFA_STEP): Promise<void> {
    await fillAndSubmit();
    http.expectOne(LOGIN).flush(step);
    await settle();
  }

  it('with the second factor shows the second step and does not enter', async () => {
    await open();

    await reachSecondStep();

    expect(verify().componentInstance.ticket()).toBe('ticket-1');
    expect(page.querySelector('form.fmc-auth-fields')).toBeNull();
    http.expectNone(ME);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(session().user()).toBeNull();
  });

  it('with a mandatory setup shows the setup, and keeps the ticket out of the address', async () => {
    await open();

    await reachSecondStep({ ...MFA_STEP, setup_required: true, ticket: 'ticket-2' });

    expect(fixture.debugElement.query(By.directive(FmcMfaSetup))).not.toBeNull();
    expect(verify()).toBeNull();
    expect(router.url).not.toContain('ticket');
  });

  // A status 0 or 5xx is told by the component of the step: the site must not tell it again
  it.each([
    ['verify', false, 'verify'],
    ['setup', true, 'totp/setup'],
  ])('hands the context of the site to the %s of the second factor', async (_w, forced, url) => {
    await open({ config: { context: marked } });
    await reachSecondStep({ ...MFA_STEP, setup_required: forced, methods: ['totp'] });
    if (!forced) typeIn(page, '#fmc-mfa-code', '123456');
    await settle();

    const request = http.expectOne(`api/auth/mfa/${url}/`);
    expect(request.request.context.get(MARK)).toBe(true);
  });

  /** The sign-in route as `fmcAuthRoutes` mounts it, up to the codes of the first set-up. */
  async function reachFirstCodes(): Promise<RouterTestingHarness> {
    const [mounted] = fmcAuthRoutes({ pages: () => import('@fmc/ui/auth-pages') });
    expect(mounted.canDeactivate).toHaveLength(1);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: FmcLoginPage, canDeactivate: mounted.canDeactivate },
          { path: 'elsewhere', component: Elsewhere },
        ]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        sessionProvider(),
        { provide: FMC_AUTH_PAGES, useValue: { home: '/elsewhere' } },
        { provide: FMC_LOGIN_FIELD, useValue: 'username' },
        // The real library of the QR code would still be loading
        { provide: FMC_QR_MATRIX, useValue: async () => ({ size: 2, cells: [1, 0, 0, 1] }) },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create('/login');
    fixture = harness.fixture;
    page = harness.routeNativeElement as HTMLElement;
    // With nothing to lose the page is left at once
    expect((harness.routeDebugElement!.componentInstance as FmcLoginPage).canLeave()).toBe(true);
    await reachSecondStep({ ...MFA_STEP, setup_required: true, methods: ['totp'] });
    http.expectOne('api/auth/mfa/totp/setup/').flush({ secret: 'K', uri: 'otpauth://totp/x' });
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();
    typeIn(page, '#fmc-mfa-setup-code', '654321');
    await settle();
    http.expectOne('api/auth/mfa/totp/confirm/').flush({ backup_codes: ['AAAA1111'] });
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();
    return harness;
  }

  const stacked = () =>
    [...page.querySelectorAll('.fmc-auth-stack > button')].map((item) => item.textContent!.trim());

  it.each([
    { method: 'totp', primary: 'Confirm' },
    { method: 'passkey', primary: 'Create the passkey' },
  ])(
    'stacks the actions of the set-up of the $method in the card, the primary first',
    async ({ method, primary }) => {
      // jsdom has no passkeys: without a browser that does, the method is not offered
      TestBed.overrideProvider(FMC_WEBAUTHN, { useValue: { supported: () => true } });
      await open();
      await reachSecondStep({ ...MFA_STEP, setup_required: true, methods: [method] });
      await settle();

      expect(page.querySelector('.fmc-form-actions')).toBeNull();
      expect(stacked()).toEqual([primary, 'Back to sign in']);
    },
  );

  it('stacks the actions of the backup codes in the card, «saved» last, away from a slip', async () => {
    await reachFirstCodes();

    expect(page.querySelector('.fmc-form-actions')).toBeNull();
    // The order of the DOM, so that of the screen and of Tab
    expect(stacked()).toEqual([
      'Copy the codes',
      'Download the codes (.txt)',
      'I have saved the codes',
    ]);
  });

  it('once the codes are saved goes on into the site, past the same guard', async () => {
    await reachFirstCodes();

    Array.from(page.querySelectorAll('button'))
      .find((item) => item.textContent!.includes('I have saved the codes'))!
      .click();
    http.expectOne(ME).flush(PERSON);
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();

    expect(router.url).toBe('/elsewhere');
  });

  it('keeps «back» of the browser off the backup codes of the first set-up', async () => {
    await reachFirstCodes();
    // No window of the question here: the guard refuses, as «stay» does
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(await router.navigateByUrl('/elsewhere')).toBe(false);
    expect(router.url).toBe('/login');
    expect(page.querySelector('fmc-mfa-backup-codes')).not.toBeNull();
    error.mockRestore();
  });

  it('after the second step loads the user and goes where asked', async () => {
    await open({ query: `?returnUrl=${encodeURIComponent('/accounting')}` });
    await reachSecondStep();

    verify().componentInstance.done.emit();
    http.expectOne(ME).flush(PERSON);

    expect(router.navigateByUrl).toHaveBeenCalledWith('/accounting');
  });

  it('goes back to the form when the profile cannot be read after the second step', async () => {
    await open();
    await reachSecondStep();

    verify().componentInstance.done.emit();
    http.expectOne(ME).flush('boom', { status: 500, statusText: 'x' });
    await settle();

    expect(head()).toContain('The server had a problem.');
    expect(input(password).value).toBe('');
  });

  it('goes back to the form from the second step', async () => {
    await open();
    await reachSecondStep();

    verify().componentInstance.backToLogin.emit();
    await settle();

    expect(input(username)).not.toBeNull();
    expect(verify()).toBeNull();
  });

  it('invites to sign in with the new password after a change', async () => {
    await open({ query: '?notice=password-changed' });

    expect(page.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Password changed: sign in with the new one.',
    );
  });

  it('can show the password and hide it again, naming the button for what it does', async () => {
    await open();

    page.querySelector<HTMLButtonElement>('button[aria-label="Show password"]')!.click();
    await settle();

    expect(input(password).type).toBe('text');
    expect(page.querySelector('button[aria-label="Show password"]')).toBeNull();
    page.querySelector<HTMLButtonElement>('button[aria-label="Hide password"]')!.click();
    await settle();
    expect(input(password).type).toBe('password');
  });

  it('links to the recovery of the password', async () => {
    await open();

    const link = page.querySelector<HTMLAnchorElement>('a[href="/forgot-password"]');
    expect(link?.textContent?.trim()).toBe('Recover password');
    expect(link?.parentElement?.textContent?.trim()).toBe('Forgot your password? Recover password');
  });

  it('follows the paths of the site, and has no recovery link without recovery', async () => {
    await open({ config: { paths: { recovery: 'recupero' } } });
    expect(page.querySelector('a[href="/recupero"]')).not.toBeNull();

    TestBed.resetTestingModule();
    await open({ config: { recovery: false } });
    expect(page.querySelector('.fmc-auth-forgot')).toBeNull();
  });

  it('writes the sentence of the policies under the button, with the logo of the site', async () => {
    await open({
      config: {
        logo: { src: '/logo.png', alt: 'Acme', width: 560, height: 123 },
        legal: { privacy: '/privacy', cookies: '/cookies' },
      },
    });

    const legal = page.querySelector('.fmc-auth-legal')!;
    expect(legal.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'By signing in you accept the Privacy Policy and the Cookie Policy.',
    );
    expect(Array.from(legal.querySelectorAll('a'), (a) => a.getAttribute('href'))).toEqual([
      '/privacy',
      '/cookies',
    ]);
    expect(button().compareDocumentPosition(legal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const logo = page.querySelector('img')!;
    expect(logo.getAttribute('alt')).toBe('Acme');
    expect(logo.getAttribute('width')).toBe('560');
  });

  it('writes the sentence with the privacy policy alone', async () => {
    await open({ config: { legal: { privacy: '/privacy' } } });

    expect(page.querySelector('.fmc-auth-legal')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'By signing in you accept the Privacy Policy.',
    );
  });

  it('writes the name of the site where there is no logo', async () => {
    await open({ config: { title: 'Acme' } });

    expect(page.querySelector('img')).toBeNull();
    expect(page.querySelector('.fmc-auth-card-logo')?.textContent).toBe('Acme');
  });
});
