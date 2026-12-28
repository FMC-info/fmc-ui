import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FMC_AUTH_PAGES, type FmcAuthPagesConfig, type FmcAuthSession } from '@fmc/ui/auth-session';
import { FmcToastService } from '@fmc/ui/feedback';
import { FmcForcedChangePage } from './forced-change-page';
import {
  MARK,
  marked,
  SESSION_MARK,
  sessionMarked,
  sessionProvider,
  setCookie,
  typeIn,
} from './test-session';

const SET_PASSWORD = 'api/auth/users/set_password/';
const CONFIG = 'api/auth/config/';
const NO_CONTENT = { status: 204, statusText: 'No Content' };

describe('FmcForcedChangePage', () => {
  let fixture: ComponentFixture<FmcForcedChangePage>;
  let page: HTMLElement;
  let http: HttpTestingController;
  let router: Router;
  let configRead: TestRequest;
  const clear = vi.fn();
  const signOut = vi.fn<FmcAuthSession['signOut']>();

  async function open(config: FmcAuthPagesConfig = { context: marked }): Promise<void> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        sessionProvider({ clear, signOut }),
        { provide: FMC_AUTH_PAGES, useValue: { paths: { login: 'entra' }, ...config } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(FmcForcedChangePage);
    page = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    // The requirements come from the backend
    configRead = http.expectOne(CONFIG);
    configRead.flush({
      login_field: 'username',
      password_rules: [{ rule: 'minlength', value: 15, text: 'At least 15 characters' }],
    });
    // The shared read of `config/` is a promise: a turn of the loop, then the render
    await new Promise<void>((resolve) => setTimeout(resolve));
    await settle();
  }

  beforeEach(async () => {
    clear.mockReset();
    signOut.mockReset();
    setCookie('abc');
    await open();
  });

  afterEach(() => {
    setCookie(null);
    http.verify();
  });

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function change(current: string, next: string): Promise<void> {
    typeIn(page, '#fmc-forced-current', current);
    typeIn(page, '#fmc-forced-new', next);
    typeIn(page, '#fmc-forced-confirm', next);
    page.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  const signOutButton = () =>
    page.querySelector<HTMLButtonElement>('form button.btn[type="button"]')!;

  it('is one page of the card with one heading, outside any layout', () => {
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    expect(page.querySelector('h1')?.textContent).toContain('Choose a new password');
    expect(page.querySelector('main.fmc-auth-screen fmc-forced-password-change')).not.toBeNull();
    expect(page.querySelector('nav')).toBeNull();
    expect(page.querySelector('fmc-password-checklist')?.textContent).toContain(
      'At least 15 characters',
    );
  });

  it('stacks its actions as the other pages: the submit first and no sticky bar', () => {
    expect(page.querySelector('.fmc-form-actions')).toBeNull();
    const actions = [...page.querySelectorAll('form .fmc-auth-stack > button')];
    expect(actions.map((button) => button.textContent!.trim())).toEqual([
      'Change password',
      'Sign out',
    ]);
    expect(actions.map((button) => button.getAttribute('type'))).toEqual(['submit', 'button']);
  });

  it('reads the requirements with the context of the pages', () => {
    expect(configRead.request.context.get(MARK)).toBe(true);
  });

  it('with sessionContext uses it for every request, not the one of the guests', async () => {
    signOut.mockReturnValue(of(undefined));
    await open({ context: marked, sessionContext: sessionMarked });
    expect(configRead.request.context.get(SESSION_MARK)).toBe(true);
    expect(configRead.request.context.get(MARK)).toBe(false);

    signOutButton().click();
    expect(signOut.mock.calls[0][0]?.get(SESSION_MARK)).toBe(true);
    expect(signOut.mock.calls[0][0]?.get(MARK)).toBe(false);

    await open({ context: marked, sessionContext: sessionMarked });
    await change('temporary', 'short');
    const request = http.expectOne(SET_PASSWORD);
    expect(request.request.context.get(SESSION_MARK)).toBe(true);
    expect(request.request.context.get(MARK)).toBe(false);
    request.flush(null, NO_CONTENT);
  });

  it('after the change forgets the session and goes to sign-in with its notice', async () => {
    await change('temporary', 'short');

    const request = http.expectOne(SET_PASSWORD);
    expect(request.request.body).toEqual({ current_password: 'temporary', new_password: 'short' });
    expect(request.request.context.get(MARK)).toBe(true);
    request.flush(null, NO_CONTENT);

    expect(clear).toHaveBeenCalledOnce();
    expect(router.navigate).toHaveBeenCalledWith(['/entra'], {
      queryParams: { notice: 'password-changed' },
    });
  });

  it('stays on the page with a wrong current password', async () => {
    await change('wrong', 'another-one');
    http
      .expectOne(SET_PASSWORD)
      .flush({ current_password: ['Not correct.'] }, { status: 400, statusText: 'x' });
    await settle();

    expect(page.textContent).toContain('Not correct.');
    expect(clear).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('signs out through the session of the site, with its context', () => {
    signOut.mockReturnValue(of(undefined));

    signOutButton().click();

    expect(signOut).toHaveBeenCalledOnce();
    expect(signOut.mock.calls[0][0]?.get(MARK)).toBe(true);
  });

  it('says with a toast that sign-out failed, and gives the button back', async () => {
    signOut.mockReturnValue(throwError(() => new Error('down')));
    const toasts = TestBed.inject(FmcToastService);

    signOutButton().click();
    await settle();

    expect(toasts.messages().map((m) => [m.severity, m.summary])).toEqual([
      ['error', 'Sign out not completed, try again'],
    ]);
    expect(signOutButton().disabled).toBe(false);
    toasts.clear();
  });
});
