import { HttpContext, HttpContextToken, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcToastService } from '@fmc/ui/feedback';
import { DOWNLOAD_BLOB_REVOKE_MS } from '@fmc/ui/files';
import { FMC_API_BASE } from '@fmc/ui/http';
import { FmcMfaStatus, isFmcMfaLoginStep } from './mfa-api';
import { FmcMfaManage } from './mfa-manage';
import { FmcMfaSetup } from './mfa-setup';
import { FmcMfaVerify } from './mfa-verify';
import { FmcMfaBackupCodes } from './backup-codes';
import { FMC_QR_MATRIX, FMC_WEBAUTHN, FmcWebAuthn, fmcQrPath } from './webauthn';

const BASE = 'api/auth/mfa/';

class FakeWebAuthn implements FmcWebAuthn {
  isSupported = true;
  fail = false;
  supported = () => this.isSupported;
  create = vi.fn(async () => {
    if (this.fail) throw new Error('NotAllowedError');
    return { id: 'new', type: 'public-key' };
  });
  get = vi.fn(async () => {
    if (this.fail) throw new Error('NotAllowedError');
    return { id: 'cred', type: 'public-key' };
  });
}

let http: HttpTestingController;
let webauthn: FakeWebAuthn;

function setup(
  apiBase = '',
  qr = async () => ({ size: 2, cells: [1, 0, 0, 1] as number[] }),
): void {
  webauthn = new FakeWebAuthn();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withXhr()),
      provideHttpClientTesting(),
      { provide: FMC_WEBAUTHN, useValue: webauthn },
      { provide: FMC_QR_MATRIX, useValue: qr },
      { provide: FMC_API_BASE, useValue: apiBase },
    ],
  });
  http = TestBed.inject(HttpTestingController);
}

/** Lascia finire le promesse (firstValueFrom, import, WebAuthn) e il rendering. */
async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }
}

function el(fixture: ComponentFixture<unknown>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<unknown>, text: string): HTMLButtonElement {
  const found = Array.from(el(fixture).querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    b.textContent!.includes(text),
  );
  if (!found) throw new Error(`button not found: ${text}`);
  return found;
}

async function type(fixture: ComponentFixture<unknown>, id: string, value: string): Promise<void> {
  const input = el(fixture).querySelector<HTMLInputElement>(`#${id}`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  await fixture.whenStable();
}

async function submit(fixture: ComponentFixture<unknown>): Promise<void> {
  el(fixture).querySelector('form')!.dispatchEvent(new Event('submit'));
  await fixture.whenStable();
}

describe('fmcQrPath', () => {
  it('draws one unit square per dark module, inside the margin', () => {
    expect(fmcQrPath({ size: 2, cells: [true, false, false, true] }, 2)).toBe(
      'M2 2h1v1h-1zM3 3h1v1h-1z',
    );
    expect(fmcQrPath({ size: 1, cells: [0] })).toBe('');
  });
});

describe('FmcMfaBackupCodes', () => {
  async function create(): Promise<ComponentFixture<FmcMfaBackupCodes>> {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(FmcMfaBackupCodes);
    fixture.componentRef.setInput('codes', ['AAAA1111', 'BBBB2222']);
    await fixture.whenStable();
    return fixture;
  }

  it('copies the codes one per line and says so', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const fixture = await create();
    button(fixture, 'Copy the codes').click();
    await settle(fixture);
    expect(writeText).toHaveBeenCalledWith('AAAA1111\nBBBB2222');
    expect(el(fixture).querySelector('[role="status"]')!.textContent).toContain('copied');
    vi.unstubAllGlobals();
  });

  it('changes the words of a second copy in a row, so it is read again', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: async () => undefined } });
    const fixture = await create();
    const words: string[] = [];
    for (let i = 0; i < 3; i++) {
      button(fixture, 'Copy the codes').click();
      await settle(fixture);
      words.push(el(fixture).querySelector('[role="status"]')!.textContent!);
    }
    expect(words[1]).toBe(`${words[0]}\u00a0`);
    expect(words[2]).toBe(words[0]);
    vi.unstubAllGlobals();
  });

  it('says the outcome above the bar of the buttons, which stays last', async () => {
    const fixture = await create();
    const bar = el(fixture).querySelector('section > .fmc-form-actions')!;
    expect(bar.nextElementSibling).toBeNull();
    expect(bar.previousElementSibling!.getAttribute('role')).toBe('status');
  });

  it('downloads the codes as a .txt file, one per line', async () => {
    // jsdom non ha createObjectURL: si mettono due finte e alla fine si rimettono le originali
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    const created = vi.fn(() => 'blob:codes');
    const revoked = vi.fn();
    URL.createObjectURL = created;
    URL.revokeObjectURL = revoked;
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    try {
      const fixture = await create();
      // L'indirizzo del Blob si libera dopo DOWNLOAD_BLOB_REVOKE_MS: timer finti dal clic in poi
      vi.useFakeTimers();
      button(fixture, 'Download the codes').click();
      const blob = (created.mock.calls[0] as unknown as [Blob])[0];
      expect(await blob.text()).toBe('AAAA1111\nBBBB2222\n');
      const link = click.mock.contexts[0] as HTMLAnchorElement;
      expect(link.download).toBe('backup-codes.txt');
      expect(link.isConnected).toBe(false);
      vi.advanceTimersByTime(DOWNLOAD_BLOB_REVOKE_MS);
      expect(revoked).toHaveBeenCalledWith('blob:codes');
    } finally {
      // Anche se un'asserzione fallisce, gli altri test ritrovano timer, URL e link originali
      vi.useRealTimers();
      click.mockRestore();
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
    }
  });

  it('keeps the codes on screen when the clipboard is refused', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) },
    });
    const fixture = await create();
    button(fixture, 'Copy the codes').click();
    await settle(fixture);
    expect(el(fixture).querySelector('[role="status"]')!.textContent!.trim()).toBe('');
    expect(el(fixture).querySelectorAll('.fmc-mfa-codes li').length).toBe(2);
    vi.unstubAllGlobals();
  });
});

describe('isFmcMfaLoginStep', () => {
  it('recognises only the second-step answer of the login', () => {
    expect(isFmcMfaLoginStep({ mfa_required: true, ticket: 't' })).toBe(true);
    expect(isFmcMfaLoginStep(null)).toBe(false);
    expect(isFmcMfaLoginStep({})).toBe(false);
  });
});

describe('FmcMfaVerify', () => {
  let fixture: ComponentFixture<FmcMfaVerify>;

  async function create(methods: ('totp' | 'passkey')[]): Promise<void> {
    setup();
    fixture = TestBed.createComponent(FmcMfaVerify);
    fixture.componentRef.setInput('ticket', 'T1');
    fixture.componentRef.setInput('methods', methods);
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('sends the app code with the ticket and emits done on 204', async () => {
    await create(['totp']);
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);
    await type(fixture, 'fmc-mfa-code', ' 123456 ');
    await submit(fixture);
    const req = http.expectOne(`${BASE}verify/`);
    expect(req.request.body).toEqual({ ticket: 'T1', method: 'totp', code: '123456' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('shows a wrong code under the field and does not emit done', async () => {
    await create(['totp']);
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);
    await type(fixture, 'fmc-mfa-code', '000000');
    await submit(fixture);
    http
      .expectOne(`${BASE}verify/`)
      .flush({ detail: 'Invalid code.' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    expect(el(fixture).textContent).toContain('Invalid code.');
    expect(done).not.toHaveBeenCalled();
  });

  it('sends the app code by itself at the sixth digit', async () => {
    await create(['totp']);
    await type(fixture, 'fmc-mfa-code', '12345');
    http.expectNone(`${BASE}verify/`);
    await type(fixture, 'fmc-mfa-code', '123456');
    const req = http.expectOne(`${BASE}verify/`);
    expect(req.request.body).toEqual({ ticket: 'T1', method: 'totp', code: '123456' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
  });

  it('ignores Enter while the automatic sending is still running', async () => {
    await create(['totp']);
    await type(fixture, 'fmc-mfa-code', '123456');
    await submit(fixture);
    // Una sola richiesta: expectOne fallisce se ne sono partite due
    http.expectOne(`${BASE}verify/`).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
  });

  it('asks for the code when the field is empty, without calling the backend', async () => {
    await create(['totp']);
    await submit(fixture);
    expect(el(fixture).textContent).toContain('Enter the code.');
  });

  it('switches to a backup code', async () => {
    await create(['totp']);
    button(fixture, 'backup code').click();
    await fixture.whenStable();
    await type(fixture, 'fmc-mfa-backup', 'ABCD2345');
    await submit(fixture);
    const req = http.expectOne(`${BASE}verify/`);
    expect(req.request.body).toEqual({ ticket: 'T1', method: 'backup', code: 'ABCD2345' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
  });

  it('signs in with a passkey: options, browser, verify', async () => {
    await create(['passkey']);
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);
    expect(el(fixture).querySelector('#fmc-mfa-code')).toBeNull();
    button(fixture, 'Use a passkey').click();
    await settle(fixture);
    http.expectOne(`${BASE}passkey/login-options/`).flush({ challenge: 'c' });
    await settle(fixture);
    expect(webauthn.get).toHaveBeenCalledWith({ challenge: 'c' });
    const req = http.expectOne(`${BASE}verify/`);
    expect(req.request.body).toEqual({
      ticket: 'T1',
      method: 'passkey',
      credential: { id: 'cred', type: 'public-key' },
    });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('says so when the passkey request is cancelled', async () => {
    await create(['passkey']);
    webauthn.fail = true;
    button(fixture, 'Use a passkey').click();
    await settle(fixture);
    http.expectOne(`${BASE}passkey/login-options/`).flush({ challenge: 'c' });
    await settle(fixture);
    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain('not used');
  });

  it('emits backToLogin from its button', async () => {
    await create(['totp']);
    const back = vi.fn();
    fixture.componentInstance.backToLogin.subscribe(back);
    button(fixture, 'Back to sign in').click();
    expect(back).toHaveBeenCalledTimes(1);
  });
});

describe('the context of the requests of the second factor', () => {
  const MARK = new HttpContextToken<boolean>(() => false);
  const done = { status: 204, statusText: 'No Content' };

  async function next(fixture: ComponentFixture<unknown>, url: string, body: object | null = {}) {
    await settle(fixture);
    const request = http.expectOne(`${BASE}${url}`);
    expect(request.request.context.get(MARK), url).toBe(true);
    request.flush(body, body ? undefined : done);
    await settle(fixture);
  }

  function open<T>(type: Type<T>, ticket: string, method: 'totp' | 'passkey'): ComponentFixture<T> {
    setup();
    const fixture = TestBed.createComponent(type);
    fixture.componentRef.setInput('ticket', ticket);
    fixture.componentRef.setInput('methods', [method]);
    fixture.componentRef.setInput('context', new HttpContext().set(MARK, true));
    return fixture;
  }

  afterEach(() => http.verify());

  it('is that of the input on the code of the second step', async () => {
    const fixture = open(FmcMfaVerify, 'T1', 'totp');
    await settle(fixture);
    await type(fixture, 'fmc-mfa-code', '123456');
    await next(fixture, 'verify/', null);
  });

  it('is that of the input on the passkey of the second step', async () => {
    const fixture = open(FmcMfaVerify, 'T1', 'passkey');
    await settle(fixture);
    button(fixture, 'Use a passkey').click();
    await next(fixture, 'passkey/login-options/');
    await next(fixture, 'verify/', null);
  });

  it('is that of the input on the setup of the app', async () => {
    const fixture = open(FmcMfaSetup, 'S1', 'totp');
    await next(fixture, 'totp/setup/', { secret: 'JBSWY3DP', uri: 'otpauth://totp/x' });
    await type(fixture, 'fmc-mfa-setup-code', '123456');
    await next(fixture, 'totp/confirm/', { backup_codes: [] });
  });

  it('is that of the input on the setup of a passkey', async () => {
    const fixture = open(FmcMfaSetup, 'S1', 'passkey');
    await settle(fixture);
    await submit(fixture);
    await next(fixture, 'passkey/register-options/');
    await next(fixture, 'passkey/register/', { backup_codes: [] });
  });
});

describe('FmcMfaSetup', () => {
  let fixture: ComponentFixture<FmcMfaSetup>;

  async function create(ticket: string | null, methods: ('totp' | 'passkey')[]): Promise<void> {
    setup();
    fixture = TestBed.createComponent(FmcMfaSetup);
    fixture.componentRef.setInput('ticket', ticket);
    fixture.componentRef.setInput('methods', methods);
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('sets up the app with the ticket, then shows the backup codes once', async () => {
    await create('S1', ['totp', 'passkey']);
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);
    button(fixture, 'Authenticator app').click();
    await settle(fixture);
    const start = http.expectOne(`${BASE}totp/setup/`);
    expect(start.request.body).toEqual({ ticket: 'S1' });
    start.flush({ secret: 'JBSWY3DP', uri: 'otpauth://totp/x' });
    await settle(fixture);
    const qr = el(fixture).querySelector('svg.fmc-mfa-qr')!;
    expect(qr.getAttribute('viewBox')).toBe('0 0 4 4');
    expect(qr.getAttribute('aria-label')).toContain('QR code');
    expect(qr.querySelector('path')!.getAttribute('d')).toBe('M1 1h1v1h-1zM2 2h1v1h-1z');
    expect(el(fixture).textContent).toContain('JBSWY3DP');

    await type(fixture, 'fmc-mfa-setup-code', '654321');
    await submit(fixture);
    const confirm = http.expectOne(`${BASE}totp/confirm/`);
    expect(confirm.request.body).toEqual({ code: '654321', ticket: 'S1' });
    confirm.flush({ backup_codes: ['AAAA1111', 'BBBB2222'] });
    await settle(fixture);
    expect(el(fixture).querySelectorAll('.fmc-mfa-codes li').length).toBe(2);
    expect(done).not.toHaveBeenCalled();
    button(fixture, 'I have saved the codes').click();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('skips the choice with one method and sends no ticket for a logged user', async () => {
    await create(null, ['passkey']);
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);
    await type(fixture, 'fmc-mfa-passkey-name', 'Portatile');
    await submit(fixture);
    await settle(fixture);
    const options = http.expectOne(`${BASE}passkey/register-options/`);
    expect(options.request.body).toEqual({});
    options.flush({ challenge: 'r' });
    await settle(fixture);
    const reg = http.expectOne(`${BASE}passkey/register/`);
    expect(reg.request.body).toEqual({
      credential: { id: 'new', type: 'public-key' },
      name: 'Portatile',
    });
    reg.flush({ backup_codes: [] }, { status: 201, statusText: 'Created' });
    await settle(fixture);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('with one method goes back to the login (ticket) or to the caller (logged user)', async () => {
    await create('S1', ['passkey']);
    const back = vi.fn();
    fixture.componentInstance.backToLogin.subscribe(back);
    expect(el(fixture).textContent).toContain('Your account needs a second step');
    button(fixture, 'Back to sign in').click();
    expect(back).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('ticket', null);
    await fixture.whenStable();
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    button(fixture, 'Back').click();
    expect(cancelled).toHaveBeenCalledTimes(1);
  });

  it('says so when the passkey is the only method and the browser lacks it', async () => {
    setup();
    webauthn.isSupported = false;
    fixture = TestBed.createComponent(FmcMfaSetup);
    fixture.componentRef.setInput('ticket', 'S1');
    fixture.componentRef.setInput('methods', ['passkey']);
    await settle(fixture);
    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain(
      'does not support passkeys',
    );
    expect(button(fixture, 'Back to sign in')).toBeTruthy();
  });

  it('says so when the browser refuses to create the passkey', async () => {
    await create(null, ['passkey']);
    webauthn.fail = true;
    await submit(fixture);
    await settle(fixture);
    http.expectOne(`${BASE}passkey/register-options/`).flush({ challenge: 'r' });
    await settle(fixture);
    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain('not used');
  });

  it('keeps the manual key when the QR cannot be drawn', async () => {
    setup('', async () => Promise.reject(new Error('no qrcode')));
    fixture = TestBed.createComponent(FmcMfaSetup);
    fixture.componentRef.setInput('methods', ['totp']);
    await settle(fixture);
    http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'MANUAL', uri: 'otpauth://x' });
    await settle(fixture);
    expect(el(fixture).querySelector('svg.fmc-mfa-qr')).toBeNull();
    expect(el(fixture).textContent).toContain('MANUAL');
  });

  it('hides the passkey when the browser does not support it', async () => {
    setup();
    webauthn.isSupported = false;
    fixture = TestBed.createComponent(FmcMfaSetup);
    fixture.componentRef.setInput('methods', ['totp', 'passkey']);
    await settle(fixture);
    // Resta solo l'app: la scelta si salta e parte la configurazione
    http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'S', uri: 'otpauth://x' });
    await settle(fixture);
    expect(el(fixture).textContent).not.toContain('Create the passkey');
  });

  it('confirms the first app code by itself at the sixth digit', async () => {
    await create(null, ['totp']);
    http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'S', uri: 'otpauth://x' });
    await settle(fixture);
    await type(fixture, 'fmc-mfa-setup-code', '654321');
    http.expectOne(`${BASE}totp/confirm/`).flush({ backup_codes: [] });
    await settle(fixture);
  });

  it('shows a wrong first code under the field', async () => {
    await create(null, ['totp']);
    http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'S', uri: 'otpauth://x' });
    await settle(fixture);
    await type(fixture, 'fmc-mfa-setup-code', '111111');
    await submit(fixture);
    http
      .expectOne(`${BASE}totp/confirm/`)
      .flush({ detail: 'Invalid code.' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    expect(el(fixture).textContent).toContain('Invalid code.');
  });
});

describe('FmcMfaManage', () => {
  let fixture: ComponentFixture<FmcMfaManage>;
  const STATUS: FmcMfaStatus = {
    required: true,
    allowed: ['totp', 'passkey'],
    registered: ['totp', 'passkey'],
    passkeys: [
      { id: 7, name: 'Portatile', created_at: '2026-12-01T10:00:00Z', last_used_at: null },
    ],
    backup_codes_left: 8,
  };

  async function create(status: FmcMfaStatus = STATUS): Promise<void> {
    setup();
    fixture = TestBed.createComponent(FmcMfaManage);
    await settle(fixture);
    http.expectOne(BASE).flush(status);
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('puts the API base of the project in front of the address', async () => {
    setup('/it');
    fixture = TestBed.createComponent(FmcMfaManage);
    await settle(fixture);
    http.expectOne('/it/api/auth/mfa/').flush(STATUS);
    await settle(fixture);
  });

  it('lists methods, passkeys and the backup codes left', async () => {
    await create();
    const text = el(fixture).textContent!;
    expect(text).toContain('required');
    expect(text).toContain('Active.');
    expect(text).toContain('Portatile');
    expect(text).toContain('Codes left: 8.');
  });

  it('says that two-step verification is not available when no method is on', async () => {
    // Anche con l'obbligo: si dice solo che non è disponibile, non che va tenuto un metodo
    await create({ ...STATUS, required: true, allowed: [], registered: [], passkeys: [] });
    const host = el(fixture);
    expect(host.querySelector('.fmc-mfa-unavailable')!.textContent).toContain(
      'Two-step verification is not available on this site yet.',
    );
    // Nessun pulsante di attivazione (resta solo la X della finestra di conferma, chiusa)
    const actions = [...host.querySelectorAll('button')].filter((b) => !b.closest('fmc-dialog'));
    expect(actions).toHaveLength(0);
    expect(host.textContent).not.toContain('Backup codes');
    expect(host.textContent).not.toContain('at least one method must stay active');
  });

  it('removes a passkey after the confirmation and reloads', async () => {
    await create();
    const add = vi.spyOn(TestBed.inject(FmcToastService), 'add');
    el(fixture).querySelector<HTMLButtonElement>('[aria-label="Remove Portatile"]')!.click();
    await fixture.whenStable();
    const dialog = el(fixture).querySelector('fmc-dialog')!;
    Array.from(dialog.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent!.trim() === 'Remove')!
      .click();
    await settle(fixture);
    const req = http.expectOne(`${BASE}passkeys/7/`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne(BASE).flush({ ...STATUS, registered: ['totp'], passkeys: [] });
    await settle(fixture);
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success' }));
    expect(el(fixture).textContent).toContain('No passkeys.');
    // Also at the head of the section; the toast is then only visual
    expect(el(fixture).querySelector('section > fmc-message')!.textContent!.trim()).not.toBe('');
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ announce: false }));
  });

  it('names «Remove» of a passkey with the word order of the texts (removeNamed)', async () => {
    await create();
    fixture.componentRef.setInput('texts', { removeNamed: '{name}: remove it' });
    await settle(fixture);
    expect(el(fixture).querySelector('[aria-label="Portatile: remove it"]')).not.toBeNull();
  });

  it('shows the refusal of the backend for the last method', async () => {
    await create({ ...STATUS, registered: ['totp'], passkeys: [] });
    button(fixture, 'Remove').click();
    await fixture.whenStable();
    const dialog = el(fixture).querySelector('fmc-dialog')!;
    Array.from(dialog.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent!.trim() === 'Remove')!
      .click();
    await settle(fixture);
    http
      .expectOne(`${BASE}totp/`)
      .flush({ detail: 'Last method.' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain('Last method.');
  });

  it('shows new backup codes once', async () => {
    await create();
    button(fixture, 'Create new codes').click();
    await settle(fixture);
    http.expectOne(`${BASE}backup-codes/`).flush({ backup_codes: ['C1', 'C2', 'C3'] });
    await settle(fixture);
    http.expectOne(BASE).flush({ ...STATUS, backup_codes_left: 3 });
    await settle(fixture);
    expect(el(fixture).querySelectorAll('.fmc-mfa-codes li').length).toBe(3);
    button(fixture, 'I have saved the codes').click();
    await fixture.whenStable();
    expect(el(fixture).textContent).toContain('Codes left: 3.');
  });
});
