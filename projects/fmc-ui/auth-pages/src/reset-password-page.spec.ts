import { Location } from '@angular/common';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { FMC_AUTH_PAGES, type FmcAuthPagesConfig } from '@fmc/ui/auth-session';
import { FmcResetPasswordPage } from './reset-password-page';
import { MARK, marked, setCookie, typeIn } from './test-session';

const CONFIRM = 'api/auth/users/reset_password_confirm/';
const CONFIG = 'api/auth/config/';
const LINK = '#uid=MQ&token=cu6-4b';
const NO_CONTENT = { status: 204, statusText: 'No Content' };
const BAD = { status: 400, statusText: 'Bad Request' };
const CHECK = 'Check the highlighted fields.';

@Component({ selector: 'fmc-elsewhere', template: '' })
class Elsewhere {}

describe('FmcResetPasswordPage', () => {
  let fixture: ComponentFixture<unknown>;
  let harness: RouterTestingHarness;
  let page: HTMLElement;
  let http: HttpTestingController;
  let router: Router;

  async function open(fragment = LINK, config: FmcAuthPagesConfig = {}): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'reset-password', component: FmcResetPasswordPage },
          { path: 'entra', component: Elsewhere },
        ]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: FMC_AUTH_PAGES,
          useValue: { context: marked, paths: { login: 'entra' }, ...config },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create(`/reset-password${fragment}`);
    fixture = harness.fixture;
    page = harness.routeNativeElement as HTMLElement;
    // In the document, so that the focus can be checked
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    for (const request of http.match(CONFIG)) {
      expect(request.request.context.get(MARK)).toBe(true);
      request.flush({
        login_field: 'username',
        password_rules: [{ rule: 'minlength', value: 15, text: 'At least 15 characters' }],
      });
    }
    // The rules of the checklist are a promise, the address is cleaned after the render
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function write(selector: string, value: string): Promise<void> {
    typeIn(page, selector, value);
    await settle();
  }

  async function submit(next: string, confirm = next): Promise<void> {
    typeIn(page, '#fmc-reset-new', next);
    typeIn(page, '#fmc-reset-confirm', confirm);
    page.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  const field = (id: string) => page.querySelector<HTMLInputElement>(`#${id}`)!;
  const head = () => page.querySelector('form .alert[role="alert"]')?.textContent?.trim();
  const sendButton = () => page.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const askAgain = () => page.querySelector<HTMLAnchorElement>('a[href="/forgot-password"]');

  // Texts of the messages the field points to with aria-describedby
  function describedBy(id: string): string[] {
    const ids = field(id).getAttribute('aria-describedby')?.split(' ') ?? [];
    return ids.map((item) => page.querySelector(`#${item}`)?.textContent?.trim() ?? '');
  }

  // The items of a field whose error is a list, only if the field points to it
  function listed(id: string): string[] {
    const ids = field(id).getAttribute('aria-describedby')?.split(' ') ?? [];
    if (!ids.includes(`${id}-error`)) return [];
    return Array.from(page.querySelectorAll(`#${id}-error li`), (li) =>
      (li.textContent ?? '').trim(),
    );
  }

  beforeEach(() => setCookie('abc'));

  afterEach(() => {
    setCookie(null);
    fixture.nativeElement.remove();
    http.verify();
  });

  it('with uid and token in the fragment shows the form, with the rules of the server', async () => {
    await open();

    expect(page.querySelector('h1')?.textContent).toBe('New password');
    expect(page.querySelector('.fmc-auth-card-subtitle')?.textContent).toBe(
      'Choose a new password for your account.',
    );
    expect(page.querySelector('form')).not.toBeNull();
    expect(page.querySelector('fmc-password-checklist')?.textContent).toContain(
      'At least 15 characters',
    );
    expect(page.querySelector('a[href="/entra"]')?.textContent?.trim()).toBe('← Back to sign in');
  });

  it('takes uid and token out of the address at once (AU05)', async () => {
    await open();

    expect(router.url).toBe('/reset-password#link');
    expect(TestBed.inject(Location).path(true)).toBe('/reset-password#link');
  });

  it('keeps the query of the address while it cleans the fragment', async () => {
    await open(`?lang=it${LINK}`);

    expect(router.url).toBe('/reset-password?lang=it#link');
  });

  it('sends uid and token in the body, never in the address', async () => {
    await open();
    await submit('nuova1');

    const request = http.expectOne(CONFIRM);
    expect(request.request.body).toEqual({ uid: 'MQ', token: 'cu6-4b', new_password: 'nuova1' });
    expect(request.request.urlWithParams).not.toContain('cu6-4b');
    expect(request.request.context.get(MARK)).toBe(true);
    request.flush(null, NO_CONTENT);
  });

  it('after the change goes to sign-in with its notice, and «back» skips this page', async () => {
    await open();
    await submit('nuova1');
    const navigate = vi.spyOn(router, 'navigate');

    http.expectOne(CONFIRM).flush(null, NO_CONTENT);
    await settle();

    expect(router.url).toBe('/entra?notice=password-changed');
    expect(navigate.mock.calls[0][1]?.replaceUrl).toBe(true);
  });

  it('sends one request while the first one runs', async () => {
    await open();
    await submit('nuova1');

    expect(sendButton().disabled).toBe(true);
    expect(sendButton().textContent).toContain('Saving…');
    await submit('nuova1');

    http.expectOne(CONFIRM).flush({}, { status: 429, statusText: 'x' });
  });

  it('with two different values sends nothing, says it on the second and focuses it', async () => {
    await open();

    await submit('nuova1', 'nuova2');

    http.expectNone(CONFIRM);
    expect(describedBy('fmc-reset-confirm')).toEqual(['The two passwords do not match.']);
    expect(head()).toBe(CHECK);
    expect(document.activeElement).toBe(field('fmc-reset-confirm'));
  });

  it.each(['fmc-reset-new', 'fmc-reset-confirm'])(
    '«do not match» goes away as soon as #%s is edited',
    async (id) => {
      await open();
      await submit('nuova1', 'nuova2');
      expect(page.querySelector('#fmc-reset-confirm-error')).not.toBeNull();

      await write(`#${id}`, 'nuova3');

      expect(page.querySelector('#fmc-reset-confirm-error')).toBeNull();
      expect(head()).toBeUndefined();
    },
  );

  it('with empty fields sends nothing, names each one and focuses the first', async () => {
    await open();

    await submit('', '');

    http.expectNone(CONFIRM);
    expect(describedBy('fmc-reset-new')).toEqual(['Enter the new password.']);
    expect(describedBy('fmc-reset-confirm')).toEqual(['Repeat the new password.']);
    expect(field('fmc-reset-new').getAttribute('aria-invalid')).toBe('true');
    expect(head()).toBe(CHECK);
    expect(document.activeElement).toBe(field('fmc-reset-new'));

    await write('#fmc-reset-new', 'nuova1');
    await write('#fmc-reset-confirm', 'nuova1');
    expect(head()).toBeUndefined();
  });

  it('with the second field alone empty focuses that one', async () => {
    await open();

    await submit('nuova1', '');

    expect(document.activeElement).toBe(field('fmc-reset-confirm'));
  });

  it('tells the password managers that both values are new, and lets them be shown', async () => {
    await open();

    expect(field('fmc-reset-new').getAttribute('autocomplete')).toBe('new-password');
    expect(field('fmc-reset-confirm').getAttribute('autocomplete')).toBe('new-password');
    const toggles = page.querySelectorAll<HTMLButtonElement>('fmc-password-field button');
    expect(toggles).toHaveLength(2);
    toggles[0].click();
    await settle();
    expect(field('fmc-reset-new').type).toBe('text');
  });

  it('puts the rules refused by the server on the field, one per line, until it is edited', async () => {
    await open();
    await submit('123');

    http.expectOne(CONFIRM).flush({ new_password: ['Too short.', 'Too common.'] }, BAD);
    await settle();

    // One line per rule, in the box the field points to, read out as an alert
    expect(listed('fmc-reset-new')).toEqual(['Too short.', 'Too common.']);
    expect(page.querySelector('#fmc-reset-new-error')?.getAttribute('role')).toBe('alert');
    expect(head()).toBe(CHECK);
    expect(document.activeElement).toBe(field('fmc-reset-new'));
    expect(sendButton().disabled).toBe(false);

    await write('#fmc-reset-new', '1234');
    expect(describedBy('fmc-reset-new')).toEqual([]);
    expect(head()).toBeUndefined();
  });

  it.each(['token', 'uid'])(
    'with a refused %s drops the form and leads to a new link',
    async (key) => {
      await open();
      await submit('nuova1');

      http.expectOne(CONFIRM).flush({ [key]: ['Invalid.'] }, BAD);
      await settle();

      expect(page.querySelector('[role="alert"]')?.textContent).toContain(
        'The link is not valid or has expired.',
      );
      expect(page.querySelector('form')).toBeNull();
      expect(page.querySelector('.fmc-auth-card-subtitle')).toBeNull();
      expect(askAgain()?.textContent?.trim()).toBe('Ask for a new one');
      expect(document.activeElement).toBe(askAgain());
    },
  );

  it('without recovery offers no new link, and the focus goes to «back to sign in»', async () => {
    await open(LINK, { recovery: false });
    await submit('nuova1');

    http.expectOne(CONFIRM).flush({ token: ['Invalid.'] }, BAD);
    await settle();

    expect(askAgain()).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('a[href="/entra"]'));
  });

  it.each([
    ['', '/reset-password'],
    ['#link', '/reset-password#link'],
    ['#uid=MQ', '/reset-password#link'],
    ['#token=abc', '/reset-password#link'],
    ['#uid=MQ&amp;token=abc', '/reset-password#link'],
    ['#anything', '/reset-password#link'],
  ])(
    'opened with «%s» says the link is not valid, asks nothing and keeps no secret (AU05)',
    async (fragment, address) => {
      await open(fragment);

      expect(router.url).toBe(address);
      expect(TestBed.inject(Location).path(true)).toBe(address);
      expect(page.querySelector('form')).toBeNull();
      expect(page.querySelector('[role="alert"]')?.textContent).toContain(
        'The link is not valid or has expired.',
      );
      expect(askAgain()).not.toBeNull();
    },
  );

  it.each([
    [0, 'The server cannot be reached.'],
    [500, 'The server had a problem.'],
    [400, 'Something went wrong.'],
    [429, 'Too many attempts.'],
  ])('with status %i says it at the head, shows no body and keeps the form', async (code, told) => {
    await open();
    await submit('nuova1');
    // In a browser the disabled button drops the focus
    (document.activeElement as HTMLElement | null)?.blur();

    const request = http.expectOne(CONFIRM);
    if (code === 0) request.error(new ProgressEvent('error'));
    else request.flush({ detail: 'internal' }, { status: code, statusText: 'x' });
    await settle();

    expect(head()).toContain(told);
    expect(page.textContent).not.toContain('internal');
    expect(sendButton().disabled).toBe(false);
    expect(document.activeElement).toBe(sendButton());
  });

  it('with another link in the same tab starts again, and drops the answer on the one before', async () => {
    await open();
    await submit('nuova1');
    const first = http.expectOne(CONFIRM);

    await harness.navigateByUrl('/reset-password#uid=Mg&token=zz-1');
    for (const request of http.match(CONFIG)) request.flush({ login_field: 'username' });
    await settle();

    expect(first.cancelled).toBe(true);
    expect(router.url).toBe('/reset-password#link');
    expect(field('fmc-reset-new').value).toBe('');
    expect(sendButton().disabled).toBe(false);
    await submit('nuova2');
    const second = http.expectOne(CONFIRM);
    expect(second.request.body).toEqual({ uid: 'Mg', token: 'zz-1', new_password: 'nuova2' });
    second.flush(null, NO_CONTENT);
  });

  it('left while the request runs, does not pull the user back', async () => {
    await open();
    await submit('nuova1');
    const request = http.expectOne(CONFIRM);

    await harness.navigateByUrl('/entra');

    expect(request.cancelled).toBe(true);
    expect(router.url).toBe('/entra');
  });
});
