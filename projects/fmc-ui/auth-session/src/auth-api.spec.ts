import {
  HttpContext,
  HttpContextToken,
  type HttpErrorResponse,
  provideHttpClient,
  withXhr,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FMC_API_BASE } from '@fmc/ui/http';
import { FmcAuthApi, isFmcCsrfFailure } from './auth-api';

const URL_CONFIG = 'api/auth/config/';
const URL_SET_PASSWORD = 'api/auth/users/set_password/';
const URL_CSRF = 'api/auth/csrf/';
const URL_LOGIN = 'api/auth/login/';
const URL_LOGOUT = 'api/auth/logout/';
const URL_RESET = 'api/auth/users/reset_password/';
const URL_CONFIRM = 'api/auth/users/reset_password_confirm/';
const MARK = new HttpContextToken<string>(() => 'none');
const NO_CONTENT = { status: 204, statusText: 'No Content' };
const FORBIDDEN = { status: 403, statusText: 'Forbidden' };
const CSRF_DETAIL = { detail: 'CSRF Failed: CSRF token missing.' };
const STEP = { mfa_required: true, setup_required: false, methods: ['totp'], ticket: 't-1' };
const marked = () => new HttpContext().set(MARK, 'page');

function cookie(value: string | null): void {
  document.cookie = value
    ? `XSRF-TOKEN=${value}`
    : 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
}

describe('FmcAuthApi', () => {
  let http: HttpTestingController;

  function setup(apiBase?: string): FmcAuthApi {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        ...(apiBase === undefined ? [] : [{ provide: FMC_API_BASE, useValue: apiBase }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(FmcAuthApi);
  }

  beforeEach(() => cookie('abc'));

  afterEach(() => {
    cookie(null);
    http.verify();
  });

  it('reads the login field from the public config', () => {
    const api = setup();
    const seen = vi.fn();
    api.config().subscribe(seen);
    const req = http.expectOne(URL_CONFIG);
    expect(req.request.method).toBe('GET');
    req.flush({ login_field: 'username' });
    expect(seen).toHaveBeenCalledWith({ login_field: 'username' });
  });

  it('sends the passwords with the names of the backend and ends on 204', () => {
    const api = setup();
    const done = vi.fn();
    api.setPassword('Old-pass1!', 'New-pass2?', undefined).subscribe({ complete: done });
    const req = http.expectOne(URL_SET_PASSWORD);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      current_password: 'Old-pass1!',
      new_password: 'New-pass2?',
    });
    req.flush(null, NO_CONTENT);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('sends the passwords as they are, spaces included', () => {
    const api = setup();
    api.setPassword(' a ', ' b ').subscribe();
    expect(http.expectOne(URL_SET_PASSWORD).request.body).toEqual({
      current_password: ' a ',
      new_password: ' b ',
    });
  });

  it('passes the error of a refused change to the caller', () => {
    const api = setup();
    const failed = vi.fn<(error: HttpErrorResponse) => void>();
    api.setPassword('a', 'b').subscribe({ error: failed });
    http
      .expectOne(URL_SET_PASSWORD)
      .flush({ current_password: ['Wrong.'] }, { status: 400, statusText: 'Bad Request' });
    expect(failed).toHaveBeenCalledTimes(1);
    expect(failed.mock.calls[0][0].status).toBe(400);
    expect(failed.mock.calls[0][0].error).toEqual({ current_password: ['Wrong.'] });
  });

  it('uses relative addresses and no credentials option, as the other APIs', () => {
    const api = setup();
    api.config().subscribe();
    api.setPassword('a', 'b').subscribe();
    const config = http.expectOne(URL_CONFIG);
    const change = http.expectOne(URL_SET_PASSWORD);
    expect(config.request.withCredentials).toBe(false);
    expect(change.request.withCredentials).toBe(false);
    expect(config.request.url.startsWith('/')).toBe(false);
  });

  it('puts the API base of the project in front of both addresses', () => {
    const api = setup('/it');
    api.config().subscribe();
    api.setPassword('a', 'b').subscribe();
    http.expectOne(`/it/${URL_CONFIG}`);
    http.expectOne(`/it/${URL_SET_PASSWORD}`);
  });

  it('hands the HttpContext of the project to both requests', () => {
    const api = setup();
    const context = new HttpContext().set(MARK, 'project');
    api.config(context).subscribe();
    api.setPassword('a', 'b', context).subscribe();
    expect(http.expectOne(URL_CONFIG).request.context.get(MARK)).toBe('project');
    expect(http.expectOne(URL_SET_PASSWORD).request.context.get(MARK)).toBe('project');
  });

  it('sends the default context when the project gives none', () => {
    const api = setup();
    api.config().subscribe();
    expect(http.expectOne(URL_CONFIG).request.context.get(MARK)).toBe('none');
  });

  describe('sign-in', () => {
    it('answers null on 204: the session is open', () => {
      const api = setup();
      const seen = vi.fn();
      api.login({ username: 'mario', password: ' x ' }).subscribe(seen);
      const req = http.expectOne(URL_LOGIN);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ username: 'mario', password: ' x ' });
      expect(req.request.headers.get('X-XSRF-TOKEN')).toBe('abc');
      req.flush(null, NO_CONTENT);
      expect(seen).toHaveBeenCalledWith(null);
    });

    it('answers the second step with its ticket', () => {
      const api = setup();
      const seen = vi.fn();
      api.login({ email: 'a@b.it', password: 'x' }).subscribe(seen);
      http.expectOne(URL_LOGIN).flush(STEP);
      expect(seen).toHaveBeenCalledWith(STEP);
    });

    it('asks for the CSRF cookie before sending the password, when there is none', () => {
      cookie(null);
      const api = setup();
      api.login({ username: 'mario', password: 'x' }, marked()).subscribe();
      const csrf = http.expectOne(URL_CSRF);
      expect(csrf.request.context.get(MARK)).toBe('page');
      http.expectNone(URL_LOGIN);
      csrf.flush(null, NO_CONTENT);
      const login = http.expectOne(URL_LOGIN);
      expect(login.request.context.get(MARK)).toBe('page');
      login.flush(null, NO_CONTENT);
    });

    it('on a stale cookie asks for a new one and repeats once', () => {
      const api = setup();
      const failed = vi.fn<(error: HttpErrorResponse) => void>();
      api.login({ username: 'mario', password: 'x' }).subscribe({ error: failed });
      http.expectOne(URL_LOGIN).flush(CSRF_DETAIL, FORBIDDEN);
      http.expectOne(URL_CSRF).flush(null, NO_CONTENT);
      http.expectOne(URL_LOGIN).flush(CSRF_DETAIL, FORBIDDEN);
      expect(failed).toHaveBeenCalledTimes(1);
      expect(failed.mock.calls[0][0].status).toBe(403);
    });

    it('does not repeat for a 403 that is not the CSRF one', () => {
      const api = setup();
      api.login({ username: 'mario', password: 'x' }).subscribe({ error: () => undefined });
      http.expectOne(URL_LOGIN).flush({ detail: 'No.' }, FORBIDDEN);
      http.expectNone(URL_CSRF);
    });
  });

  describe('sign-out', () => {
    function run(flush: (api: FmcAuthApi) => void): { done: boolean; failed: boolean } {
      const api = setup();
      const result = { done: false, failed: false };
      api.logout().subscribe({
        next: () => (result.done = true),
        error: () => (result.failed = true),
      });
      flush(api);
      return result;
    }

    it.each([
      [204, null],
      [401, {}],
      [403, {}],
    ])('a %i means signed out', (status, body) => {
      const result = run(() => http.expectOne(URL_LOGOUT).flush(body, { status, statusText: 'x' }));
      expect(result).toEqual({ done: true, failed: false });
    });

    it.each([500, 503])('a %i leaves the session open: the caller is told', (status) => {
      const result = run(() =>
        http.expectOne(URL_LOGOUT).flush('boom', { status, statusText: 'x' }),
      );
      expect(result).toEqual({ done: false, failed: true });
    });

    it('a CSRF failure repeated is not a closed session', () => {
      const result = run(() => {
        http.expectOne(URL_LOGOUT).flush(CSRF_DETAIL, FORBIDDEN);
        http.expectOne(URL_CSRF).flush(null, NO_CONTENT);
        http.expectOne(URL_LOGOUT).flush(CSRF_DETAIL, FORBIDDEN);
      });
      expect(result).toEqual({ done: false, failed: true });
    });

    it('on a stale cookie asks for a new one, repeats and signs out', () => {
      const result = run(() => {
        http.expectOne(URL_LOGOUT).flush(CSRF_DETAIL, FORBIDDEN);
        http.expectOne(URL_CSRF).flush(null, NO_CONTENT);
        http.expectOne(URL_LOGOUT).flush(null, NO_CONTENT);
      });
      expect(result).toEqual({ done: true, failed: false });
    });

    it('asks for the cookie first when there is none, then signs out', () => {
      cookie(null);
      const result = run(() => {
        const csrf = http.expectOne(URL_CSRF);
        http.expectNone(URL_LOGOUT);
        csrf.flush(null, NO_CONTENT);
        http.expectOne(URL_LOGOUT).flush(null, NO_CONTENT);
      });
      expect(result).toEqual({ done: true, failed: false });
    });

    it('with no network leaves the session open: the caller is told', () => {
      const result = run(() => http.expectOne(URL_LOGOUT).error(new ProgressEvent('error')));
      expect(result).toEqual({ done: false, failed: true });
    });

    it('hands the context of the project to the cookie and the sign-out', () => {
      cookie(null);
      const api = setup();
      api.logout(marked()).subscribe();
      const csrf = http.expectOne(URL_CSRF);
      expect(csrf.request.context.get(MARK)).toBe('page');
      csrf.flush(null, NO_CONTENT);
      const out = http.expectOne(URL_LOGOUT);
      expect(out.request.context.get(MARK)).toBe('page');
      out.flush(null, NO_CONTENT);
    });

    it('sends nothing when the cookie cannot be had', () => {
      cookie(null);
      const result = run(() => {
        http.expectOne(URL_CSRF).flush('boom', { status: 500, statusText: 'x' });
        http.expectNone(URL_LOGOUT);
      });
      expect(result).toEqual({ done: false, failed: true });
    });
  });

  describe('password recovery', () => {
    it('sends the login field only, and repeats once on a stale cookie', () => {
      const api = setup();
      const done = vi.fn();
      api.requestReset({ username: 'mario' }, marked()).subscribe({ complete: done });
      const first = http.expectOne(URL_RESET);
      expect(first.request.body).toEqual({ username: 'mario' });
      expect(first.request.context.get(MARK)).toBe('page');
      first.flush(CSRF_DETAIL, FORBIDDEN);
      http.expectOne(URL_CSRF).flush(null, NO_CONTENT);
      http.expectOne(URL_RESET).flush(null, NO_CONTENT);
      expect(done).toHaveBeenCalledTimes(1);
    });

    it('confirms with uid, token and new password in the body, never in the address', () => {
      const api = setup();
      api.confirmReset('MQ', 'tok-1', ' new ', marked()).subscribe();
      const req = http.expectOne(URL_CONFIRM);
      expect(req.request.context.get(MARK)).toBe('page');
      expect(req.request.urlWithParams).not.toContain('tok-1');
      expect(req.request.body).toEqual({ uid: 'MQ', token: 'tok-1', new_password: ' new ' });
      req.flush(CSRF_DETAIL, FORBIDDEN);
      http.expectOne(URL_CSRF).flush(null, NO_CONTENT);
      http.expectOne(URL_CONFIRM).flush(null, NO_CONTENT);
    });
  });

  describe('csrf()', () => {
    it('shares one request among calls made together', () => {
      const api = setup();
      api.csrf().subscribe();
      api.csrf().subscribe();
      http.expectOne(URL_CSRF).flush(null, NO_CONTENT);
    });

    it('asks again once the first is over', () => {
      const api = setup();
      api.csrf().subscribe();
      http.expectOne(URL_CSRF).flush(null, NO_CONTENT);
      api.csrf().subscribe();
      http.expectOne(URL_CSRF).flush(null, NO_CONTENT);
    });
  });

  it('tells a CSRF 403 from the other errors', () => {
    const failure = (status: number, error: unknown) => ({ status, error });
    expect(isFmcCsrfFailure(failure(403, CSRF_DETAIL))).toBe(false);
    const api = setup();
    const seen = vi.fn<(error: HttpErrorResponse) => void>();
    api.setPassword('a', 'b').subscribe({ error: seen });
    http.expectOne(URL_SET_PASSWORD).flush(CSRF_DETAIL, FORBIDDEN);
    expect(isFmcCsrfFailure(seen.mock.calls[0][0])).toBe(true);
    expect(isFmcCsrfFailure(null)).toBe(false);
  });
});
