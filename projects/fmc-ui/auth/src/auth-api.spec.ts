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
import { FmcAuthApi } from './auth-api';

const URL_CONFIG = 'api/auth/config/';
const URL_SET_PASSWORD = 'api/auth/users/set_password/';
const MARK = new HttpContextToken<string>(() => 'none');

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

  afterEach(() => http.verify());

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
    req.flush(null, { status: 204, statusText: 'No Content' });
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
});
