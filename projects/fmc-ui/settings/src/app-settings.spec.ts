import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcToastService } from '@fmc/ui/feedback';
import { FMC_API_BASE } from '@fmc/ui/http';
import { FmcAppSettings, type FmcAppSettingsData } from './app-settings';

const URL_SETTINGS = 'api/manage/system/settings/';

const DATA: FmcAppSettingsData = {
  mail_host: 'smtp.example.org',
  mail_port: 587,
  mail_username: 'mailer',
  mail_password_set: true,
  mail_use_tls: true,
  mail_use_ssl: false,
  mail_from_email: 'noreply@example.org',
  notify_recipients: 'a@example.org\nb@example.org',
  simulate_send: false,
  updated_at: '2026-12-10T10:00:00Z',
};

describe('FmcAppSettings', () => {
  let fixture: ComponentFixture<FmcAppSettings>;
  let el: HTMLElement;
  let http: HttpTestingController;

  const field = (id: string) =>
    el.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#fmc-settings-${id}`)!;
  const type = async (id: string, value: string) => {
    const input = field(id);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const buttons = () => Array.from(el.querySelectorAll<HTMLButtonElement>('button[type]'));
  const saveButton = () => el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const cancelButton = () =>
    buttons().find((b) => b.textContent!.trim() === 'Cancel') as HTMLButtonElement;

  const load = async (data: FmcAppSettingsData = DATA) => {
    http.expectOne(URL_SETTINGS).flush(data);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FmcAppSettings);
    el = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => http.verify());

  it('shows a spinner with hidden text while loading', async () => {
    await fixture.whenStable();
    expect(el.querySelector('.loading.loading-spinner')).not.toBeNull();
    expect(el.querySelector('.sr-only')!.textContent).toContain('Loading');
    http.expectOne(URL_SETTINGS).flush(DATA);
  });

  it('shows an alert if the settings do not load', async () => {
    http.expectOne(URL_SETTINGS).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el.querySelector('.alert-error[role="alert"]')).not.toBeNull();
    expect(el.querySelector('form')).toBeNull();
  });

  it('fills the fields with the loaded values, with the password empty', async () => {
    await load();
    expect(field('host').value).toBe('smtp.example.org');
    expect(field('port').value).toBe('587');
    expect(field('username').value).toBe('mailer');
    expect(field('password').value).toBe('');
    expect((field('tls') as HTMLInputElement).checked).toBe(true);
    expect((field('ssl') as HTMLInputElement).checked).toBe(false);
    expect(field('from').value).toBe('noreply@example.org');
    expect(field('recipients').value).toBe('a@example.org\nb@example.org');
    expect(el.querySelectorAll('h2').length).toBe(2);
  });

  it('says whether a password is saved', async () => {
    await load();
    expect(el.querySelector('#fmc-settings-password-help')!.textContent).toContain(
      'Saved. Leave empty',
    );
  });

  it('says when no password is saved', async () => {
    await load({ ...DATA, mail_password_set: false });
    expect(el.querySelector('#fmc-settings-password-help')!.textContent).toContain(
      'Not saved. Leave empty',
    );
  });

  it('keeps the simulated sending notice visible while the mode is on', async () => {
    await load({ ...DATA, simulate_send: true });
    const status = el.querySelector('#fmc-settings-simulate-status')!;
    expect(status.textContent).toContain('only to the sender');
    expect(el.querySelector('#fmc-settings-simulate-tip')).toBeNull();
    const box = field('simulate') as HTMLInputElement;
    box.click();
    await fixture.whenStable();
    expect(el.querySelector('#fmc-settings-simulate-status')).toBeNull();
  });

  describe('a page left while it saves', () => {
    const messages = () =>
      TestBed.inject(FmcToastService)
        .messages()
        .map((m) => [m.severity, m.summary, m.detail ?? null]);
    const send = async () => {
      await load();
      await type('host', 'smtp.other.org');
      saveButton().click();
      const request = http.expectOne(URL_SETTINGS);
      fixture.destroy();
      expect(request.cancelled).toBe(false);
      return request;
    };

    it('lets the save reach its end, and says it', async () => {
      (await send()).flush({ ...DATA, mail_host: 'smtp.other.org' });
      expect(messages()).toEqual([['success', 'Settings saved.', null]]);
    });

    it('says only that something failed once the toasts have been cleared', async () => {
      const request = await send();
      TestBed.inject(FmcToastService).clear();
      request.flush({ mail_host: ['Unknown server.'] }, { status: 400, statusText: 'x' });
      expect(messages()).toEqual([['error', 'A change did not complete.', null]]);
    });

    it('says why it was refused, with the fields by their labels', async () => {
      (await send()).flush(
        { mail_host: ['Unknown server.'], detail: 'Try later.' },
        { status: 400, statusText: 'x' },
      );
      expect(messages()).toEqual([
        ['error', 'The settings could not be saved.', 'SMTP server: Unknown server. Try later.'],
      ]);
    });
  });

  it('sends only the changed fields, without an empty password', async () => {
    await load();
    await type('host', 'smtp.other.org');
    saveButton().click();
    const req = http.expectOne(URL_SETTINGS);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ mail_host: 'smtp.other.org' });
    req.flush({ ...DATA, mail_host: 'smtp.other.org' });
    await fixture.whenStable();
  });

  // fmc-django 0.8.4: a project edits the durations of the log in a tab of its own
  it('leaves the durations of the log alone: not shown and never sent', async () => {
    await load({
      ...DATA,
      log_retention_days: null,
      log_error_retention_days: 900,
      log_system_retention_days: null,
      log_retention_defaults: {
        log_retention_days: 365,
        log_error_retention_days: 730,
        log_system_retention_days: null,
      },
    });
    await type('host', 'smtp.other.org');
    saveButton().click();
    const request = http.expectOne(URL_SETTINGS);
    expect(request.request.body).toEqual({ mail_host: 'smtp.other.org' });
    request.flush({ ...DATA, mail_host: 'smtp.other.org' });
    await fixture.whenStable();
    TestBed.inject(FmcToastService).clear();
  });

  it('includes the password only when filled, then empties it', async () => {
    await load();
    await type('password', 'segreta');
    saveButton().click();
    const req = http.expectOne(URL_SETTINGS);
    expect(req.request.body).toEqual({ mail_password: 'segreta' });
    req.flush(DATA);
    await fixture.whenStable();
    expect(field('password').value).toBe('');
  });

  it('disables the save button while saving', async () => {
    await load();
    await type('host', 'x.example.org');
    saveButton().click();
    await fixture.whenStable();
    expect(saveButton().disabled).toBe(true);
    expect(saveButton().querySelector('.loading-spinner')).not.toBeNull();
    http.expectOne(URL_SETTINGS).flush({ ...DATA, mail_host: 'x.example.org' });
    await fixture.whenStable();
    expect(saveButton().disabled).toBe(false);
  });

  it('shows a 400 error under its field and detail in the alert', async () => {
    await load();
    await type('host', 'x.example.org');
    saveButton().click();
    http
      .expectOne(URL_SETTINGS)
      .flush(
        { mail_use_ssl: ['Non usare SSL insieme a TLS.'], detail: 'Richiesta non valida.' },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();
    expect(el.querySelector('#fmc-settings-ssl-error')!.textContent).toContain(
      'Non usare SSL insieme a TLS.',
    );
    expect(field('ssl').getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('.alert-error[role="alert"]')!.textContent).toContain(
      'Richiesta non valida.',
    );
  });

  it('has a message at the head also when only fields were refused, until the next action', async () => {
    await load();
    await type('host', 'x.example.org');
    saveButton().click();
    http
      .expectOne(URL_SETTINGS)
      .flush({ mail_host: ['Unknown server.'] }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    const head = () => el.querySelector('.alert-error[role="alert"]');
    expect(head()!.textContent!.trim()).toBe('Check the highlighted fields.');
    cancelButton().click();
    await fixture.whenStable();
    expect(head()).toBeNull();
  });

  it('restores the saved values with Cancel, disabled when nothing changed', async () => {
    await load();
    expect(cancelButton().disabled).toBe(true);
    await type('host', 'changed.example.org');
    expect(cancelButton().disabled).toBe(false);
    cancelButton().click();
    await fixture.whenStable();
    expect(field('host').value).toBe('smtp.example.org');
    expect(cancelButton().disabled).toBe(true);
  });

  it('has Cancel and then Save, the main action last, in the bar of the buttons', async () => {
    await load();
    const bar = el.querySelector('form .fmc-form-actions')!;
    expect([...bar.querySelectorAll('button')]).toEqual([cancelButton(), saveButton()]);
  });

  it('shows a success toast after saving', async () => {
    const toast = TestBed.inject(FmcToastService);
    await load();
    await type('host', 'x.example.org');
    saveButton().click();
    http.expectOne(URL_SETTINGS).flush({ ...DATA, mail_host: 'x.example.org' });
    await fixture.whenStable();
    expect(toast.messages().map((m) => [m.severity, m.summary])).toEqual([
      ['success', 'Settings saved.'],
    ]);
  });

  it('says the save also at the head of the card, until the next action', async () => {
    const toast = TestBed.inject(FmcToastService);
    await load();
    await type('host', 'x.example.org');
    saveButton().click();
    http.expectOne(URL_SETTINGS).flush({ ...DATA, mail_host: 'x.example.org' });
    await fixture.whenStable();
    const head = () => el.querySelector('.card-body > fmc-message');
    expect(head()?.textContent).toContain('Settings saved.');
    // Announced once: by the message
    expect(toast.messages()[0]).toMatchObject({ announce: false });
    await type('host', 'y.example.org');
    cancelButton().click();
    await fixture.whenStable();
    expect(head()?.textContent?.trim()).toBe('');
  });

  it('takes the texts from the input, keeping the English defaults for the rest', async () => {
    fixture.componentRef.setInput('texts', { save: 'Salva' });
    await load();
    expect(saveButton().textContent).toContain('Salva');
    expect(cancelButton()).toBeDefined();
  });
});

describe('FmcAppSettings with an API base', () => {
  it('puts the base of the project in front of the address', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: FMC_API_BASE, useValue: '/it' },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(FmcAppSettings);
    await fixture.whenStable();
    http.expectOne('/it/api/manage/system/settings/').flush(DATA);
    http.verify();
  });
});
