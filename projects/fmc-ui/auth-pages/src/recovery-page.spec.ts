import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FMC_AUTH_PAGES, FMC_LOGIN_FIELD, type FmcLoginField } from '@fmc/ui/auth-session';
import { FMC_AUTH_TEXTS_EN } from '@fmc/ui/texts';
import { FmcRecoveryPage } from './recovery-page';
import { MARK, marked, setCookie, typeIn } from './test-session';

const RESET = 'api/auth/users/reset_password/';
const CSRF = 'api/auth/csrf/';
const CONFIG = 'api/auth/config/';
const NO_CONTENT = { status: 204, statusText: 'No Content' };

describe('FmcRecoveryPage', () => {
  let fixture: ComponentFixture<FmcRecoveryPage>;
  let page: HTMLElement;
  let http: HttpTestingController;

  async function open(field: FmcLoginField | null = 'username'): Promise<void> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: FMC_AUTH_PAGES, useValue: { context: marked } },
        { provide: FMC_LOGIN_FIELD, useValue: field },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FmcRecoveryPage);
    page = fixture.nativeElement as HTMLElement;
    await settle();
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const name = '#fmc-recovery-username';
  const head = () => page.querySelector('form .alert[role="alert"]')?.textContent?.trim();
  const status = () => page.querySelector('[role="status"]')?.textContent?.trim();

  async function send(value: string, selector = name): Promise<void> {
    typeIn(page, selector, value);
    page.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  beforeEach(() => setCookie('abc'));

  afterEach(() => {
    setCookie(null);
    http.verify();
  });

  it('asks for the username as text and has the link back to sign-in', async () => {
    await open();

    expect(page.querySelector('h1')?.textContent).toBe('Password recovery');
    expect(page.querySelector<HTMLInputElement>(name)?.type).toBe('text');
    expect(page.querySelector(name)?.getAttribute('autocomplete')).toBe('username');
    expect(page.querySelector('a[href="/login"]')?.textContent?.trim()).toBe('← Back to sign in');
    // AU13: who has no email turns to the administrator
    expect(page.querySelector('.fmc-auth-card-subtitle')?.textContent).toBe(
      FMC_AUTH_TEXTS_EN.recoveryUsernameIntro,
    );
  });

  it('after a successful «Try again» the focus goes to the field', async () => {
    await open(null);
    http.expectOne(CONFIG).error(new ProgressEvent('error'));
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();

    page.querySelector<HTMLButtonElement>('button')!.click();
    await settle();
    http.expectOne(CONFIG).flush({ login_field: 'username' });
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();

    expect(document.activeElement).toBe(page.querySelector(name));
  });

  it('after a failed «Try again» the focus is back on its button', async () => {
    await open(null);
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

  it.each(['mario', 'nobody-here', 'mario.rossi'])(
    'sends «%s» and answers the same text for every name',
    async (value) => {
      await open();
      await send(value);

      const request = http.expectOne(RESET);
      expect(request.request.body).toEqual({ username: value });
      expect(request.request.context.get(MARK)).toBe(true);
      request.flush(null, NO_CONTENT);
      await settle();

      expect(status()).toBe(FMC_AUTH_TEXTS_EN.recoveryUsernameSent);
      expect(page.querySelector('form')).toBeNull();
      expect(page.querySelector('.fmc-auth-card-subtitle')).toBeNull();
    },
  );

  it('guesses no field when the read of it fails: says so, and reads again on request', async () => {
    await open(null);
    const request = http.expectOne(CONFIG);
    expect(request.request.context.get(MARK)).toBe(true);
    request.flush('boom', { status: 500, statusText: 'x' });
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();

    expect(page.querySelector('form')).toBeNull();
    expect(page.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'The form could not be loaded. Check the connection and try again.',
    );
    expect(page.querySelector('a[href="/login"]')).not.toBeNull();

    page.querySelector<HTMLButtonElement>('button')!.click();
    await settle();
    http.expectOne(CONFIG).flush({ login_field: 'username' });
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();
    expect(page.querySelector(name)).not.toBeNull();
  });

  it('with the email login sends the email and answers without saying whether it exists', async () => {
    await open('email');
    expect(page.querySelector<HTMLInputElement>('#fmc-recovery-email')?.type).toBe('email');

    await send('not-an-address', '#fmc-recovery-email');
    http.expectNone(RESET);

    await send('a@b.it', '#fmc-recovery-email');
    const request = http.expectOne(RESET);
    expect(request.request.body).toEqual({ email: 'a@b.it' });
    request.flush(null, NO_CONTENT);
    await settle();
    expect(status()).toBe(FMC_AUTH_TEXTS_EN.recoveryEmailSent);
  });

  it('with an empty field sends nothing, says it on the field and focuses it', async () => {
    await open();
    document.body.appendChild(page);

    await send('');

    http.expectNone(RESET);
    const input = page.querySelector(name)!;
    const id = input.getAttribute('aria-describedby')!;
    expect(page.querySelector(`#${id}`)?.textContent?.trim()).toBe('Enter your username.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input);
    expect(head()).toBe('Check the highlighted fields.');

    typeIn(page, name, 'mario');
    await settle();
    expect(head()).toBeUndefined();
    page.remove();
  });

  it('keeps a 429 at the head, back after «check the fields», and the form stays', async () => {
    await open();
    await send('mario');
    http.expectOne(RESET).flush({}, { status: 429, statusText: 'x' });
    await settle();
    expect(head()).toContain('Too many attempts.');
    expect(page.querySelector('form')).not.toBeNull();

    await send('');
    expect(head()).toBe('Check the highlighted fields.');
    typeIn(page, name, 'mario');
    await settle();
    expect(head()).toContain('Too many attempts.');
  });

  it.each([
    [0, 'The server cannot be reached.'],
    [500, 'The server had a problem.'],
    [400, 'Something went wrong.'],
  ])('with status %i says it and shows no body', async (code, told) => {
    await open();
    await send('mario');
    const request = http.expectOne(RESET);
    if (code === 0) request.error(new ProgressEvent('error'));
    else request.flush({ detail: 'internal' }, { status: code, statusText: 'x' });
    await settle();

    expect(head()).toContain(told);
    expect(page.textContent).not.toContain('internal');
  });

  it('on an expired CSRF cookie asks for a new one and sends again', async () => {
    await open();
    await send('mario');
    http
      .expectOne(RESET)
      .flush({ detail: 'CSRF Failed: token.' }, { status: 403, statusText: 'x' });
    http.expectOne(CSRF).flush(null, NO_CONTENT);
    http.expectOne(RESET).flush(null, NO_CONTENT);
    await settle();
    expect(status()).toBe(FMC_AUTH_TEXTS_EN.recoveryUsernameSent);
  });
});
