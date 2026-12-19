import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FMC_API_BASE } from '@fmc/ui/http';
import { FMC_AUTH_TEXTS, FMC_AUTH_TEXTS_EN } from '@fmc/ui/texts';
import type { FmcLoginField } from './auth-api';
import {
  FMC_LOGIN_FIELD,
  fmcLoginField,
  fmcLoginFieldView,
  type FmcLoginFieldView,
} from './login-field';
import { MARKED_AUTH_TEXTS } from './test-texts';

const URL_CONFIG = 'api/auth/config/';
const FAILURE = { status: 500, statusText: 'Server Error' };

describe('fmcLoginFieldView', () => {
  it('shows an email field for the email login', () => {
    expect(fmcLoginFieldView('email', MARKED_AUTH_TEXTS)).toEqual({
      field: 'email',
      label: '«loginEmailLabel»',
      type: 'email',
      autocomplete: 'username',
      recoveryIntro: '«recoveryEmailIntro»',
      recoverySent: '«recoveryEmailSent»',
    });
  });

  it('shows a text field for the username login', () => {
    expect(fmcLoginFieldView('username', MARKED_AUTH_TEXTS)).toEqual({
      field: 'username',
      label: '«loginUsernameLabel»',
      type: 'text',
      autocomplete: 'username',
      recoveryIntro: '«recoveryUsernameIntro»',
      recoverySent: '«recoveryUsernameSent»',
    });
  });

  it('treats an unknown field as the username', () => {
    // Un backend più nuovo del pacchetto: il campo di testo funziona sempre, quello email no
    expect(fmcLoginFieldView('phone', MARKED_AUTH_TEXTS)).toEqual(
      fmcLoginFieldView('username', MARKED_AUTH_TEXTS),
    );
    expect(fmcLoginFieldView('', MARKED_AUTH_TEXTS).type).toBe('text');
  });

  it('takes every text from the texts it is given', () => {
    const other = { ...MARKED_AUTH_TEXTS, loginUsernameLabel: 'Utente' };
    expect(fmcLoginFieldView('username', other).label).toBe('Utente');
  });

  it('answers the username recovery with a text that reveals nothing about the user', () => {
    const view = fmcLoginFieldView('username', FMC_AUTH_TEXTS_EN);
    expect(view.recoverySent).toBe(FMC_AUTH_TEXTS_EN.recoveryUsernameSent);
    // Rimanda all'amministratore e non promette una mail: l'utente può non averla
    expect(view.recoverySent).toMatch(/administrator/i);
    expect(view.recoverySent).not.toMatch(/\b(exists?|registered|not found|unknown|sent to)\b/i);
    expect(view.recoverySent).not.toBe(fmcLoginFieldView('email', FMC_AUTH_TEXTS_EN).recoverySent);
  });
});

describe('FMC_LOGIN_FIELD', () => {
  it('is null by default', () => {
    expect(TestBed.inject(FMC_LOGIN_FIELD)).toBeNull();
  });
});

describe('fmcLoginField', () => {
  let http: HttpTestingController;

  function setup(extra: object[] = []): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: FMC_AUTH_TEXTS, useValue: MARKED_AUTH_TEXTS },
        ...extra,
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  const read = () => TestBed.runInInjectionContext(() => fmcLoginField());
  /** Lascia finire le promesse e le sottoscrizioni dopo il flush. */
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

  afterEach(() => http.verify());

  it('is ready at once, with no request, when the project provides the field', () => {
    setup([{ provide: FMC_LOGIN_FIELD, useValue: 'username' satisfies FmcLoginField }]);
    const view = read();
    expect(view()).toEqual(fmcLoginFieldView('username', MARKED_AUTH_TEXTS));
    http.expectNone(URL_CONFIG);
  });

  it('reads the config once and is null until the answer arrives', async () => {
    setup();
    const view = read();
    expect(view()).toBeNull();
    const req = http.expectOne(URL_CONFIG);
    expect(req.request.method).toBe('GET');
    req.flush({ login_field: 'username' });
    await settle();
    expect(view()).toEqual(fmcLoginFieldView('username', MARKED_AUTH_TEXTS));
  });

  it('turns the answer into the view with the texts of the project', async () => {
    setup();
    const view = read();
    http.expectOne(URL_CONFIG).flush({ login_field: 'email' });
    await settle();
    expect(view()?.label).toBe('«loginEmailLabel»');
    expect(view()?.type).toBe('email');
  });

  it('treats an unknown login_field as the username', async () => {
    setup();
    const view = read();
    http.expectOne(URL_CONFIG).flush({ login_field: 'phone' });
    await settle();
    const expected: FmcLoginFieldView = fmcLoginFieldView('username', MARKED_AUTH_TEXTS);
    expect(view()).toEqual(expected);
    expect(view()?.type).toBe('text');
  });

  it('makes one request for the whole app, even for calls at the same time', async () => {
    setup();
    const first = read();
    const second = read();
    // expectOne fallisce se le richieste sono due
    http.expectOne(URL_CONFIG).flush({ login_field: 'username' });
    await settle();
    expect(first()?.field).toBe('username');
    expect(second()?.field).toBe('username');
    const third = read();
    await settle();
    expect(third()?.field).toBe('username');
    http.expectNone(URL_CONFIG);
  });

  it('falls back to the email when the request fails', async () => {
    setup();
    const view = read();
    http.expectOne(URL_CONFIG).flush({}, FAILURE);
    await settle();
    expect(view()).toEqual(fmcLoginFieldView('email', MARKED_AUTH_TEXTS));
  });

  it('tries again on the next call after a failure', async () => {
    setup();
    read();
    http.expectOne(URL_CONFIG).flush({}, FAILURE);
    await settle();
    const again = read();
    expect(again()).toBeNull();
    http.expectOne(URL_CONFIG).flush({ login_field: 'username' });
    await settle();
    expect(again()?.field).toBe('username');
  });

  it('treats an answer without a login_field as a failure, and does not remember it', async () => {
    // Un 200 che non è la configurazione: un backend più vecchio o l'index.html dell'app
    for (const body of [{}, { login_field: null }, { login_field: '' }, null, []]) {
      TestBed.resetTestingModule();
      setup();
      const view = read();
      http.expectOne(URL_CONFIG).flush(body);
      await settle();
      expect(view()?.field, JSON.stringify(body)).toBe('email');
      const again = read();
      http.expectOne(URL_CONFIG).flush({ login_field: 'username' });
      await settle();
      expect(again()?.field).toBe('username');
    }
  });

  it('puts the API base of the project in front of the address', async () => {
    setup([{ provide: FMC_API_BASE, useValue: '/it' }]);
    read();
    http.expectOne(`/it/${URL_CONFIG}`).flush({ login_field: 'email' });
    await settle();
  });

  it('does not share the answer between two applications', async () => {
    setup();
    read();
    http.expectOne(URL_CONFIG).flush({ login_field: 'username' });
    await settle();
    TestBed.resetTestingModule();
    setup();
    const view = read();
    expect(view()).toBeNull();
    http.expectOne(URL_CONFIG).flush({ login_field: 'email' });
    await settle();
    expect(view()?.field).toBe('email');
  });
});
