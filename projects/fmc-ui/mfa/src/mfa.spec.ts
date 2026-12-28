import { HttpContext, HttpContextToken, provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { type Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcToastService } from '@fmc/ui/feedback';
import { DOWNLOAD_BLOB_REVOKE_MS } from '@fmc/ui/files';
import { FMC_API_BASE } from '@fmc/ui/http';
import { FMC_MFA_TEXTS_EN } from '@fmc/ui/texts';
import { FmcUnsavedChanges } from '@fmc/ui/unsaved-changes';
import { FmcMfaApi, FmcMfaStatus, isFmcMfaLoginStep } from './mfa-api';
import { FmcMfaManage } from './mfa-manage';
import { FmcMfaSetup } from './mfa-setup';
import { FMC_MFA_MANAGE_STYLES, FMC_MFA_VERIFY_STYLES } from './mfa-styles';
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

// The password of who acts, built so that it reads as a mark, not as a secret
const OWN = ['mia', 'chiave', 'mario'].join('-');

/** The field of the window that asks the password, `null` while the window is closed. */
function ownField(fixture: ComponentFixture<unknown>): HTMLInputElement | null {
  return el(fixture).querySelector<HTMLInputElement>('fmc-own-password-field input');
}

function windowButton(
  fixture: ComponentFixture<unknown>,
  which: 'confirm' | 'cancel',
): HTMLButtonElement {
  return el(fixture).querySelector<HTMLButtonElement>(`.fmc-confirm-dialog-${which}`)!;
}

function pressEscape(fixture: ComponentFixture<unknown>): void {
  el(fixture)
    .querySelector('dialog[open]')!
    .dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
}

/** The title of the section of the component (never that of the window). */
function sectionTitle(fixture: ComponentFixture<unknown>): HTMLElement {
  return el(fixture).querySelector<HTMLElement>('h2.fmc-mfa-title')!;
}

/** Writes the password in the window (empty leaves it as it is) and confirms. */
async function confirmWith(fixture: ComponentFixture<unknown>, value = OWN): Promise<void> {
  const field = ownField(fixture);
  if (!field) throw new Error('the window of the password is not open');
  if (value) {
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }
  windowButton(fixture, 'confirm').click();
  await settle(fixture);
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

  it('makes its buttons 44 px on touch screens, with every way to sign in (X01)', async () => {
    // jsdom applies no media query: the style of the component is read
    expect(FMC_MFA_VERIFY_STYLES).toMatch(
      /@media \(pointer: coarse\)\s*\{\s*\.fmc-mfa-verify \.btn\s*\{\s*--size: 2\.75rem;/,
    );
    await create(['totp', 'passkey']);
    // The style really is that of the component
    const sheets = [...document.querySelectorAll('style')].map((sheet) => sheet.textContent);
    expect(sheets.some((css) => css!.includes('.fmc-mfa-verify'))).toBe(true);
    const buttons = () => [...el(fixture).querySelectorAll('button.btn')];
    const covered = () => buttons().every((item) => item.closest('.fmc-mfa-verify'));
    expect(buttons().length).toBe(4);
    expect(covered()).toBe(true);
    button(fixture, 'backup code').click();
    await fixture.whenStable();
    expect(buttons().length).toBe(3);
    expect(covered()).toBe(true);
  });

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

  it('keeps every btn in the bar of the form, which is 44 px on touch (X01)', async () => {
    const outside = () =>
      [...el(fixture).querySelectorAll('section .btn')].filter(
        (item) => !item.closest('.fmc-form-actions'),
      );
    const inside = () => el(fixture).querySelectorAll('.fmc-form-actions .btn').length;
    await create('S1', ['totp', 'passkey']);
    expect([outside(), inside()]).toEqual([[], 1]);

    button(fixture, 'Passkey').click();
    await settle(fixture);
    expect([outside(), inside()]).toEqual([[], 2]);
    button(fixture, 'Back').click();
    await settle(fixture);

    button(fixture, 'Authenticator app').click();
    await settle(fixture);
    http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'K', uri: 'otpauth://totp/x' });
    await settle(fixture);
    expect([outside(), inside()]).toEqual([[], 2]);

    await type(fixture, 'fmc-mfa-setup-code', '654321');
    await submit(fixture);
    http.expectOne(`${BASE}totp/confirm/`).flush({ backup_codes: ['AAAA1111'] });
    await settle(fixture);
    // The backup codes: their three buttons
    expect([outside(), inside()]).toEqual([[], 3]);
  });

  /** Up to the request that turns a method on and answers with the codes, still waiting. */
  async function turningOn(method: 'totp' | 'passkey'): Promise<TestRequest> {
    await create('S1', [method]);
    if (method === 'totp') {
      http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'K', uri: 'otpauth://totp/x' });
      await settle(fixture);
      await type(fixture, 'fmc-mfa-setup-code', '654321');
      await submit(fixture);
      return http.expectOne(`${BASE}totp/confirm/`);
    }
    await submit(fixture);
    http.expectOne(`${BASE}passkey/register-options/`).flush({ challenge: 'r' });
    await settle(fixture);
    return http.expectOne(`${BASE}passkey/register/`);
  }

  it.each(['totp', 'passkey'] as const)(
    'holds the page while the %s is turned on, then asks before leaving the codes',
    async (method) => {
      const running = await turningOn(method);
      const changes = TestBed.inject(FmcUnsavedChanges);
      expect(changes.confirmLeave()).toBe(false);

      running.flush({ backup_codes: ['AAAA1111'] });
      await settle(fixture);
      expect(changes.hasChanges()).toBe(true);

      button(fixture, 'I have saved the codes').click();
      expect(changes.hasChanges()).toBe(false);
      expect(changes.confirmLeave()).toBe(true);
    },
  );

  it.each(['totp', 'passkey'] as const)(
    'left while the %s is turned on, says the codes were never shown',
    async (method) => {
      const running = await turningOn(method);
      fixture.destroy();

      running.flush({ backup_codes: ['AAAA1111'] });
      await new Promise((resolve) => setTimeout(resolve));

      expect(
        TestBed.inject(FmcToastService)
          .messages()
          .map((m) => m.summary),
      ).toEqual([FMC_MFA_TEXTS_EN.codesNotShown]);
    },
  );

  it.each(['totp', 'passkey'] as const)(
    'has no way back while the %s is being turned on',
    async (method) => {
      const running = await turningOn(method);
      expect(button(fixture, 'Back to sign in').disabled).toBe(true);

      running.flush({ detail: 'No.' }, { status: 400, statusText: 'x' });
      await settle(fixture);
      expect(button(fixture, 'Back to sign in').disabled).toBe(false);
    },
  );

  it.each([500, 0])(
    'left while a method is turned on and the answer is %i, says the codes are in doubt',
    async (status) => {
      const running = await turningOn('totp');
      fixture.destroy();

      if (status === 0) running.error(new ProgressEvent('error'));
      else running.flush({}, { status, statusText: 'x' });
      await new Promise((resolve) => setTimeout(resolve));

      expect(
        TestBed.inject(FmcToastService)
          .messages()
          .map((m) => m.summary),
      ).toEqual([FMC_MFA_TEXTS_EN.codesNotShown]);
    },
  );

  it('left while the browser asks for the passkey, registers nothing', async () => {
    await create('S1', ['passkey']);
    let answer!: (credential: { id: string; type: string }) => void;
    webauthn.create.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await submit(fixture);
    http.expectOne(`${BASE}passkey/register-options/`).flush({ challenge: 'r' });
    await settle(fixture);
    fixture.destroy();

    answer({ id: 'new', type: 'public-key' });
    await new Promise((resolve) => setTimeout(resolve));

    http.expectNone(`${BASE}passkey/register/`);
  });

  it('left while a wrong first code is checked, has no codes to speak of', async () => {
    const running = await turningOn('totp');
    fixture.destroy();

    running.flush({ detail: 'Invalid code.' }, { status: 400, statusText: 'x' });
    await new Promise((resolve) => setTimeout(resolve));

    expect(TestBed.inject(FmcToastService).messages()).toEqual([]);
  });

  it('skips the choice with one method and sends no ticket for a logged user', async () => {
    await create(null, ['passkey']);
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);
    await type(fixture, 'fmc-mfa-passkey-name', 'Portatile');
    await submit(fixture);
    await settle(fixture);
    // fmc-django 0.9.0: the password first, and the browser is not asked before it
    http.expectNone(`${BASE}passkey/register-options/`);
    expect(webauthn.create).not.toHaveBeenCalled();
    await confirmWith(fixture);
    const options = http.expectOne(`${BASE}passkey/register-options/`);
    expect(options.request.body).toEqual({ current_password: OWN });
    options.flush({ challenge: 'r' });
    await settle(fixture);
    expect(ownField(fixture)).toBeNull();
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
    await confirmWith(fixture);
    http.expectOne(`${BASE}passkey/register-options/`).flush({ challenge: 'r' });
    await settle(fixture);
    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain('not used');
  });

  it('asks no password with the ticket of the login', async () => {
    await create('S1', ['passkey']);
    await submit(fixture);
    await settle(fixture);
    expect(ownField(fixture)).toBeNull();
    const options = http.expectOne(`${BASE}passkey/register-options/`);
    expect(options.request.body).toEqual({ ticket: 'S1' });
    options.flush({ challenge: 'r' });
    await settle(fixture);
    const reg = http.expectOne(`${BASE}passkey/register/`);
    expect(reg.request.body).toEqual({
      credential: { id: 'new', type: 'public-key' },
      name: '',
      ticket: 'S1',
    });
    reg.flush({ backup_codes: [] });
    await settle(fixture);
  });

  it('shows neither key nor QR before the password, and goes back when the window is given up', async () => {
    await create(null, ['totp']);
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    expect(ownField(fixture)).not.toBeNull();
    expect(el(fixture).querySelector('svg.fmc-mfa-qr')).toBeNull();
    http.expectNone(`${BASE}totp/setup/`);

    windowButton(fixture, 'cancel').click();
    await settle(fixture);
    expect(cancelled).toHaveBeenCalledOnce();
    expect(ownField(fixture)).toBeNull();
  });

  it('with two methods a window given up leaves the choice', async () => {
    await create(null, ['totp', 'passkey']);
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    button(fixture, 'Authenticator app').click();
    await settle(fixture);
    windowButton(fixture, 'cancel').click();
    await settle(fixture);
    expect(cancelled).not.toHaveBeenCalled();
    expect(el(fixture).querySelectorAll('.fmc-mfa-choice')).toHaveLength(2);
  });

  it('says at the head a refusal of the first step that is not about the password', async () => {
    await create(null, ['totp']);
    await confirmWith(fixture);
    http
      .expectOne(`${BASE}totp/setup/`)
      .flush({ detail: 'Already active.' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    expect(ownField(fixture)).toBeNull();
    expect(el(fixture).querySelector('.fmc-mfa-error')!.textContent).toContain('Already active.');
    expect(el(fixture).querySelector('svg.fmc-mfa-qr')).toBeNull();
  });

  it('with one method, a first step refused leaves the focus on the title', async () => {
    await create(null, ['totp']);
    await confirmWith(fixture);
    http
      .expectOne(`${BASE}totp/setup/`)
      .flush({ detail: 'Already active.' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    expect(document.activeElement).toBe(sectionTitle(fixture));
  });

  it('never asks the browser for a passkey after a wrong password', async () => {
    await create(null, ['passkey']);
    await submit(fixture);
    await settle(fixture);
    await confirmWith(fixture);
    http
      .expectOne(`${BASE}passkey/register-options/`)
      .flush(
        { current_password: ['Invalid password.'] },
        { status: 400, statusText: 'Bad Request' },
      );
    await settle(fixture);
    expect(webauthn.create).not.toHaveBeenCalled();
    expect(ownField(fixture)).not.toBeNull();
  });

  it('keeps the manual key when the QR cannot be drawn', async () => {
    setup('', async () => Promise.reject(new Error('no qrcode')));
    fixture = TestBed.createComponent(FmcMfaSetup);
    fixture.componentRef.setInput('methods', ['totp']);
    await settle(fixture);
    await confirmWith(fixture);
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
    await confirmWith(fixture);
    http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'S', uri: 'otpauth://x' });
    await settle(fixture);
    expect(el(fixture).textContent).not.toContain('Create the passkey');
  });

  it('confirms the first app code by itself at the sixth digit', async () => {
    await create(null, ['totp']);
    await confirmWith(fixture);
    http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'S', uri: 'otpauth://x' });
    await settle(fixture);
    await type(fixture, 'fmc-mfa-setup-code', '654321');
    http.expectOne(`${BASE}totp/confirm/`).flush({ backup_codes: [] });
    await settle(fixture);
  });

  it('shows a wrong first code under the field', async () => {
    await create(null, ['totp']);
    await confirmWith(fixture);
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
    stored: { totp: true, passkeys: 1 },
  };
  const APP_LEFT: FmcMfaStatus = {
    ...STATUS,
    registered: ['totp'],
    passkeys: [],
    stored: { totp: true, passkeys: 0 },
  };
  const PASSKEY_ONLY: FmcMfaStatus = {
    ...STATUS,
    registered: ['passkey'],
    stored: { totp: false, passkeys: 1 },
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
    await create({
      ...STATUS,
      required: true,
      allowed: [],
      registered: [],
      passkeys: [],
      // With nothing registered the backend keeps no codes
      backup_codes_left: 0,
      stored: { totp: false, passkeys: 0 },
    });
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
    await settle(fixture);
    await confirmWith(fixture);
    const req = http.expectOne(`${BASE}passkeys/7/`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ current_password: OWN });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne(BASE).flush(APP_LEFT);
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

  it('names «Remove» of the app from its own text (removeAppNamed)', async () => {
    await create();
    expect(el(fixture).querySelector('[aria-label="Remove the authenticator app"]')).not.toBeNull();
    fixture.componentRef.setInput('texts', { removeAppNamed: 'Drop the app' });
    await settle(fixture);
    expect(el(fixture).querySelector('.fmc-mfa-block .btn-error')!.getAttribute('aria-label')).toBe(
      'Drop the app',
    );
  });

  it('makes its buttons 44 px on touch screens, over `btn-sm`', async () => {
    // jsdom applies no media query: the style of the component is read
    expect(FMC_MFA_MANAGE_STYLES).toMatch(
      /@media \(pointer: coarse\)\s*\{\s*\.fmc-mfa-manage \.btn\s*\{\s*--size: 2\.75rem;/,
    );
    await create();
    const buttons = [...el(fixture).querySelectorAll('section button.btn')];
    expect(buttons.length).toBeGreaterThan(0);
    for (const item of buttons) expect(item.closest('.fmc-mfa-manage')).not.toBeNull();
  });

  it('left while a removal runs, ends it without touching the gone page', async () => {
    await create();
    const add = vi.spyOn(TestBed.inject(FmcToastService), 'add');
    const removal = fixture.componentInstance['askRemoval']({ kind: 'totp' });
    await settle(fixture);
    await confirmWith(fixture);
    const request = http.expectOne(`${BASE}totp/`);
    fixture.destroy();

    request.flush(null, { status: 204, statusText: 'No Content' });
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne(BASE).flush(PASSKEY_ONLY);

    await expect(removal).resolves.toBeUndefined();
    // The outcome is still told, by the toast, which now is read aloud too
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', announce: true }),
      expect.anything(),
    );
  });

  const changes = () => TestBed.inject(FmcUnsavedChanges);
  const messages = () => TestBed.inject(FmcToastService).messages();

  /** Up to the request of the new codes, still waiting for its answer. */
  async function askNewCodes(): Promise<TestRequest> {
    await create();
    button(fixture, 'Create new codes').click();
    await settle(fixture);
    await confirmWith(fixture);
    return http.expectOne(`${BASE}backup-codes/`);
  }

  it('holds the page while the new codes are made, then asks before leaving them', async () => {
    const running = await askNewCodes();
    expect(changes().confirmLeave()).toBe(false);

    running.flush({ backup_codes: ['C1'] });
    await settle(fixture);
    http.expectOne(BASE).flush(STATUS);
    await settle(fixture);
    expect(changes().hasChanges()).toBe(true);

    button(fixture, 'I have saved the codes').click();
    await settle(fixture);
    expect(changes().hasChanges()).toBe(false);
    expect(changes().confirmLeave()).toBe(true);
    expect(messages()).toEqual([]);
  });

  const NOTHING_YET: FmcMfaStatus = {
    ...STATUS,
    required: false,
    registered: [],
    passkeys: [],
    backup_codes_left: 0,
    stored: { totp: false, passkeys: 0 },
  };

  /** From the list, up to the request that confirms the app, still waiting for its answer. */
  async function confirmingApp(status: FmcMfaStatus): Promise<TestRequest> {
    await create(status);
    button(fixture, 'Set up the app').click();
    await settle(fixture);
    await confirmWith(fixture);
    http.expectOne(`${BASE}totp/setup/`).flush({ secret: 'K', uri: 'otpauth://totp/x' });
    await settle(fixture);
    await type(fixture, 'fmc-mfa-setup-code', '654321');
    return http.expectOne(`${BASE}totp/confirm/`);
  }

  it.each([
    { name: 'succeeds', status: 200 },
    { name: 'gets no answer', status: 0 },
  ])(
    'reads the status again when the set-up it hosts is gone and its request $name',
    async (end) => {
      const running = await confirmingApp(PASSKEY_ONLY);
      fixture.componentInstance['backToList']();
      await settle(fixture);
      expect(el(fixture).querySelector('fmc-mfa-setup')).toBeNull();

      if (end.status === 0) running.error(new ProgressEvent('error'));
      else running.flush({ backup_codes: [] });
      await settle(fixture);

      http.expectOne(BASE).flush(STATUS);
      await settle(fixture);
      expect(el(fixture).textContent).toContain('Active.');
    },
  );

  // With codes left the backend makes no new ones for a method more: the old ones are in no doubt
  it.each([
    { name: 'the first method', status: NOTHING_YET, told: 'codesNotShown' as const },
    { name: 'a method more', status: PASSKEY_ONLY, told: 'genericError' as const },
  ])('with no answer while $name is turned on, says what is in doubt', async (method) => {
    const running = await confirmingApp(method.status);

    running.flush({ detail: 'internal' }, { status: 500, statusText: 'x' });
    await settle(fixture);
    http.expectOne(BASE).flush(STATUS);
    await settle(fixture);

    const setUp = el(fixture).querySelector('fmc-mfa-setup')!;
    expect(setUp.querySelector('.fmc-mfa-error')!.textContent!.trim()).toBe(
      FMC_MFA_TEXTS_EN[method.told],
    );
    expect(messages()).toEqual([]);
  });

  it.each([
    { name: 'the first method', status: NOTHING_YET, told: 'codesNotShown' as const },
    { name: 'a method more', status: PASSKEY_ONLY, told: 'genericError' as const },
  ])('left with no answer while $name is turned on, the toast says as much', async (method) => {
    const running = await confirmingApp(method.status);
    fixture.destroy();

    running.error(new ProgressEvent('error'));
    await new Promise((resolve) => setTimeout(resolve));

    expect(messages().map((m) => m.summary)).toEqual([FMC_MFA_TEXTS_EN[method.told]]);
  });

  // Also with the section hidden when nothing is left to show (profile page)
  it.each([false, true])(
    'with no answer to a removal says so and reads the list again (hideUnavailable %s)',
    async (hideUnavailable) => {
      const last: FmcMfaStatus = { ...APP_LEFT, required: false, allowed: [] };
      await create(last);
      fixture.componentRef.setInput('hideUnavailable', hideUnavailable);
      const opener = button(fixture, 'Remove');
      opener.focus();
      opener.click();
      await settle(fixture);
      await confirmWith(fixture);
      http.expectOne(`${BASE}totp/`).error(new ProgressEvent('error'));
      await settle(fixture);

      http.expectOne(BASE).flush({ ...NOTHING_YET, allowed: [] });
      await settle(fixture);

      expect(el(fixture).hidden).toBe(false);
      expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain(
        FMC_MFA_TEXTS_EN.removeUnknown,
      );
      // The method is gone from the list: it was removed after all
      expect(el(fixture).querySelector('h3')).toBeNull();
      expect(messages()).toEqual([]);
      // Its button went with it: the focus is on the title, not lost
      expect(opener.isConnected).toBe(false);
      expect(document.activeElement).toBe(sectionTitle(fixture));
    },
  );

  it.each([
    { name: 'the app', selector: '.fmc-mfa-block .btn-error', url: 'totp/' },
    { name: 'a passkey', selector: '[aria-label="Remove Portatile"]', url: 'passkeys/7/' },
  ])(
    'leaves the focus on the button when $name is still there after all',
    async ({ selector, url }) => {
      await create();
      const opener = el(fixture).querySelector<HTMLButtonElement>(selector)!;
      opener.focus();
      opener.click();
      await settle(fixture);
      await confirmWith(fixture);
      http.expectOne(`${BASE}${url}`).error(new ProgressEvent('error'));
      await settle(fixture);
      http.expectOne(BASE).flush(STATUS);
      await settle(fixture);

      expect(document.activeElement).toBe(opener);
    },
  );

  it('moves the focus to the title when the passkey turns out to be gone', async () => {
    await create();
    const opener = el(fixture).querySelector<HTMLButtonElement>('[aria-label="Remove Portatile"]')!;
    opener.focus();
    opener.click();
    await settle(fixture);
    await confirmWith(fixture);
    http.expectOne(`${BASE}passkeys/7/`).error(new ProgressEvent('error'));
    await settle(fixture);
    http.expectOne(BASE).flush(APP_LEFT);
    await settle(fixture);

    expect(document.activeElement).toBe(sectionTitle(fixture));
  });

  it('keeps «not known» at the head when the list cannot be read either', async () => {
    await create(APP_LEFT);
    button(fixture, 'Remove').click();
    await settle(fixture);
    await confirmWith(fixture);
    http.expectOne(`${BASE}totp/`).flush({}, { status: 500, statusText: 'x' });
    await settle(fixture);

    http.expectOne(BASE).flush({}, { status: 500, statusText: 'x' });
    await settle(fixture);

    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain(
      FMC_MFA_TEXTS_EN.removeUnknown,
    );
  });

  it('lets go of the page when the password of the new codes is refused', async () => {
    const running = await askNewCodes();
    running.flush({ current_password: ['Wrong.'] }, { status: 400, statusText: 'x' });
    await settle(fixture);

    expect(changes().confirmLeave()).toBe(true);
    expect(messages()).toEqual([]);
  });

  it.each([
    { name: 'codes never shown', status: 200, told: 'codesNotShown' as const },
    { name: 'a refusal', status: 429, told: 'codesNotMade' as const },
    { name: 'a server failure', status: 500, told: 'codesNotShown' as const },
    { name: 'no answer', status: 0, told: 'codesNotShown' as const },
  ])('left while the new codes are made, a toast that stays says $name', async (end) => {
    const running = await askNewCodes();
    fixture.destroy();
    // The hold went with the page: the request still runs, the other routes are free
    expect(changes().confirmLeave()).toBe(true);

    if (end.status === 0) running.error(new ProgressEvent('error'));
    else running.flush({ backup_codes: ['C1'] }, { status: end.status, statusText: 'x' });
    await new Promise((resolve) => setTimeout(resolve));
    if (end.status === 200) http.expectOne(BASE).flush(STATUS);

    expect(messages().map((m) => [m.severity, m.summary, m.life])).toEqual([
      ['error', FMC_MFA_TEXTS_EN[end.told], 0],
    ]);
    expect(changes().confirmLeave()).toBe(true);
  });

  it('after a sign-out, the toast of the codes says nothing of the user before', async () => {
    const running = await askNewCodes();
    fixture.destroy();
    TestBed.inject(FmcToastService).clear();

    running.flush({ backup_codes: ['C1'] });
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne(BASE).flush(STATUS);

    expect(messages().map((m) => m.summary)).toEqual(['A change did not complete.']);
  });

  it.each([
    { name: 'a wrong password', status: 400, body: { current_password: ['Wrong.'] } },
    { name: 'a refusal', status: 400, body: { detail: 'Last method.' }, detail: 'Last method.' },
    { name: 'a server failure', status: 500, body: { detail: 'internal' }, unknown: true },
    { name: 'no answer', status: 0, body: {}, unknown: true },
  ])('left while a removal ends in $name, a toast that stays says what is known', async (end) => {
    await create(APP_LEFT);
    button(fixture, 'Remove').click();
    await settle(fixture);
    await confirmWith(fixture);
    const request = http.expectOne(`${BASE}totp/`);
    fixture.destroy();

    if (end.status === 0) request.error(new ProgressEvent('error'));
    else request.flush(end.body, { status: end.status, statusText: 'x' });
    await new Promise((resolve) => setTimeout(resolve));

    const told = end.unknown ? FMC_MFA_TEXTS_EN.removeUnknown : FMC_MFA_TEXTS_EN.removeFailed;
    expect(messages().map((m) => [m.severity, m.summary, m.detail, m.life])).toEqual([
      ['error', told, end.detail, 0],
    ]);
  });

  it('shows the refusal of the backend for the last method', async () => {
    await create(APP_LEFT);
    button(fixture, 'Remove').click();
    await settle(fixture);
    await confirmWith(fixture);
    http
      .expectOne(`${BASE}totp/`)
      .flush({ detail: 'Last method.' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    expect(ownField(fixture)).toBeNull();
    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain('Last method.');
    // Said at the head: no toast for who is still on the page
    expect(TestBed.inject(FmcToastService).messages()).toEqual([]);
  });

  it('shows new backup codes once', async () => {
    await create();
    button(fixture, 'Create new codes').click();
    await settle(fixture);
    await confirmWith(fixture);
    const renewal = http.expectOne(`${BASE}backup-codes/`);
    expect(renewal.request.body).toEqual({ current_password: OWN });
    renewal.flush({ backup_codes: ['C1', 'C2', 'C3'] });
    await settle(fixture);
    http.expectOne(BASE).flush({ ...STATUS, backup_codes_left: 3 });
    await settle(fixture);
    expect(el(fixture).querySelectorAll('.fmc-mfa-codes li').length).toBe(3);
    button(fixture, 'I have saved the codes').click();
    await fixture.whenStable();
    expect(el(fixture).textContent).toContain('Codes left: 3.');
  });

  // The five actions of a signed-in user: how each one starts and where it goes
  const ACTIONS = [
    {
      name: 'setting up the app',
      status: {
        ...STATUS,
        required: false,
        registered: [],
        passkeys: [],
        stored: { totp: false, passkeys: 0 },
      },
      start: () => button(fixture, 'Set up the app').click(),
      method: 'POST',
      url: 'totp/setup/',
      answer: { secret: 'S', uri: 'otpauth://x' },
      reloads: false,
    },
    {
      name: 'adding a passkey',
      status: STATUS,
      start: async () => {
        button(fixture, 'Add a passkey').click();
        await settle(fixture);
        await submit(fixture);
      },
      method: 'POST',
      url: 'passkey/register-options/',
      answer: { challenge: 'r' },
      reloads: false,
    },
    {
      name: 'creating new codes',
      status: STATUS,
      start: () => button(fixture, 'Create new codes').click(),
      method: 'POST',
      url: 'backup-codes/',
      answer: { backup_codes: ['C1'] },
      reloads: true,
      // With no answer the old codes may be gone: a generic failure would not say it
      lost: 'The new backup codes were never shown',
    },
    {
      name: 'removing the app',
      status: STATUS,
      start: () => button(fixture, 'Remove').click(),
      method: 'DELETE',
      url: 'totp/',
      answer: null,
      reloads: true,
      lost: 'It is not known whether the method was removed',
      // The list may be old: read again
      rereads: true,
    },
    {
      name: 'removing a passkey',
      status: STATUS,
      start: () =>
        el(fixture).querySelector<HTMLButtonElement>('[aria-label="Remove Portatile"]')!.click(),
      method: 'DELETE',
      url: 'passkeys/7/',
      answer: null,
      reloads: true,
      lost: 'It is not known whether the method was removed',
      rereads: true,
    },
  ];

  it.each(ACTIONS)(
    '$name asks the password: missing, wrong, too many attempts, right',
    async (action) => {
      await create(action.status);
      const request = { method: action.method, url: `${BASE}${action.url}` };
      await action.start();
      await settle(fixture);

      // Missing: nothing is sent, the text is under the field, which has the focus
      await confirmWith(fixture, '');
      http.expectNone(request);
      const field = ownField(fixture)!;
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(el(fixture).querySelector('.fmc-own-password-error')!.textContent).toContain(
        'Enter your password.',
      );
      expect(document.activeElement).toBe(field);

      // Wrong: the text of the server under the field, which empties and takes the focus back
      await confirmWith(fixture);
      const wrong = http.expectOne(request);
      expect(wrong.request.body).toEqual({ current_password: OWN });
      (document.activeElement as HTMLElement).blur();
      wrong.flush(
        { current_password: ['Invalid password.'] },
        { status: 400, statusText: 'Bad Request' },
      );
      await settle(fixture);
      expect(document.activeElement).toBe(ownField(fixture));
      expect(el(fixture).querySelector('.fmc-own-password-error')!.textContent).toContain(
        'Invalid password.',
      );
      expect(ownField(fixture)!.value).toBe('');
      expect(el(fixture).querySelector('.fmc-confirm-dialog-error')).toBeNull();

      // Too many attempts: a message in the window, which stays
      await confirmWith(fixture);
      http
        .expectOne(request)
        .flush({ detail: 'Too many attempts.' }, { status: 429, statusText: 'Too Many Requests' });
      await settle(fixture);
      expect(el(fixture).querySelector('.fmc-confirm-dialog-error')!.textContent).toContain(
        'Too many attempts.',
      );

      // Right: the window closes and nothing of the password is left
      await confirmWith(fixture);
      http
        .expectOne(request)
        .flush(
          action.answer,
          action.answer ? undefined : { status: 204, statusText: 'No Content' },
        );
      await settle(fixture);
      if (action.reloads) http.expectOne(BASE).flush(action.status);
      await settle(fixture);
      expect(ownField(fixture)).toBeNull();
      expect(
        [...el(fixture).querySelectorAll('input')].some((input) => input.value.includes(OWN)),
      ).toBe(false);
      // The browser ceremony of the passkey goes on after the window
      if (action.url === 'passkey/register-options/') {
        http.expectOne(`${BASE}passkey/register/`).flush({ backup_codes: [] });
        await settle(fixture);
        http.expectOne(BASE).flush(action.status);
        await settle(fixture);
      }
    },
  );

  it('a window given up sends nothing', async () => {
    await create();
    button(fixture, 'Create new codes').click();
    await settle(fixture);
    windowButton(fixture, 'cancel').click();
    await settle(fixture);
    expect(ownField(fixture)).toBeNull();
    http.expectNone(`${BASE}backup-codes/`);
  });

  it('sends one request for a confirmation given more than once', async () => {
    await create();
    button(fixture, 'Create new codes').click();
    await settle(fixture);
    const field = ownField(fixture)!;
    field.value = OWN;
    field.dispatchEvent(new Event('input'));
    const enter = () => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    enter();
    enter();
    windowButton(fixture, 'confirm').click();
    await settle(fixture);
    // Also while the request is running
    enter();
    await settle(fixture);
    const requests = http.match(`${BASE}backup-codes/`);
    expect(requests).toHaveLength(1);
    requests[0].flush({ backup_codes: ['C1'] });
    await settle(fixture);
    http.expectOne(BASE).flush(STATUS);
    await settle(fixture);
  });

  it.each([
    { how: 'Escape', leave: () => pressEscape(fixture) },
    { how: '«Cancel»', leave: () => windowButton(fixture, 'cancel').click() },
  ])('$how closes the window and gives the focus back to its button', async ({ leave }) => {
    await create();
    const opener = button(fixture, 'Create new codes');
    opener.focus();
    opener.click();
    await settle(fixture);
    expect(document.activeElement).toBe(ownField(fixture));
    leave();
    await settle(fixture);
    expect(ownField(fixture)).toBeNull();
    expect(document.activeElement).toBe(opener);
    http.expectNone(`${BASE}backup-codes/`);
  });

  it('cannot be left while the request is running', async () => {
    await create();
    button(fixture, 'Create new codes').click();
    await settle(fixture);
    await confirmWith(fixture);
    const running = http.expectOne(`${BASE}backup-codes/`);
    expect(windowButton(fixture, 'cancel').disabled).toBe(true);
    pressEscape(fixture);
    await settle(fixture);
    expect(ownField(fixture)).not.toBeNull();
    running.flush({ backup_codes: ['C1'] });
    await settle(fixture);
    http.expectOne(BASE).flush(STATUS);
    await settle(fixture);
  });

  it.each(ACTIONS.flatMap((action) => [500, 0].map((status) => ({ ...action, failed: status }))))(
    '$name with status $failed closes the window and says what is known',
    async (action) => {
      await create(action.status);
      await action.start();
      await settle(fixture);
      await confirmWith(fixture);
      const request = http.expectOne({ method: action.method, url: `${BASE}${action.url}` });
      if (action.failed === 0) request.error(new ProgressEvent('error'));
      else request.flush({ detail: 'relation does not exist' }, { status: 500, statusText: 'x' });
      await settle(fixture);
      if ('rereads' in action) {
        http.expectOne(BASE).flush(action.status);
        await settle(fixture);
      }
      expect(ownField(fixture)).toBeNull();
      const lost = 'lost' in action ? action.lost : undefined;
      expect(el(fixture).textContent).toContain(lost ?? 'Something went wrong. Try again.');
      expect(el(fixture).textContent).not.toContain('relation does not exist');
    },
  );

  it.each([
    { name: 'a passkey', selector: '[aria-label="Remove Portatile"]', url: 'passkeys/7/' },
    { name: 'the app', selector: '.fmc-mfa-block .btn-error', url: 'totp/' },
  ])('after removing $name the focus goes to the title', async ({ selector, url }) => {
    await create();
    const opener = el(fixture).querySelector<HTMLButtonElement>(selector)!;
    opener.focus();
    opener.click();
    await settle(fixture);
    await confirmWith(fixture);
    http.expectOne(`${BASE}${url}`).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne(BASE).flush(url === 'totp/' ? PASSKEY_ONLY : APP_LEFT);
    await settle(fixture);
    expect(opener.isConnected).toBe(false);
    expect(document.activeElement).toBe(sectionTitle(fixture));
  });

  /** The buttons of the section, not those of the window. */
  const actions = () =>
    [...el(fixture).querySelectorAll('section button')].map((b) => b.textContent!.trim());

  const headings = () => [...el(fixture).querySelectorAll('h3')].map((h) => h.textContent!.trim());

  // Every method on or off, saved or not, with codes left or all used, as the backend answers
  const BOTH = [true, false];
  const COMBINATIONS = BOTH.flatMap((appOn) =>
    BOTH.flatMap((appSaved) =>
      BOTH.flatMap((keyOn) =>
        BOTH.flatMap((keySaved) =>
          [8, 0].map((codes) => ({ appOn, appSaved, keyOn, keySaved, codes })),
        ),
      ),
    ),
  );

  it.each(COMBINATIONS)(
    'app on $appOn saved $appSaved, passkey on $keyOn saved $keySaved, codes $codes',
    async ({ appOn, appSaved, keyOn, keySaved, codes }) => {
      const allowed: FmcMfaStatus['allowed'] = [];
      const registered: FmcMfaStatus['registered'] = [];
      if (appOn) allowed.push('totp');
      if (keyOn) allowed.push('passkey');
      if (appOn && appSaved) registered.push('totp');
      if (keyOn && keySaved) registered.push('passkey');
      // With nothing saved the backend keeps no codes
      const left = appSaved || keySaved ? codes : 0;
      await create({
        required: false,
        allowed,
        registered,
        passkeys: keySaved ? STATUS.passkeys : [],
        backup_codes_left: left,
        stored: { totp: appSaved, passkeys: keySaved ? 1 : 0 },
      });

      const app = appOn || appSaved;
      const key = keyOn || keySaved;
      const backup = allowed.length > 0 && (registered.length > 0 || left === 0);
      expect(headings()).toEqual([
        ...(app ? ['Authenticator app'] : []),
        ...(key ? ['Passkeys'] : []),
        ...(backup ? ['Backup codes'] : []),
      ]);
      expect(actions()).toEqual([
        ...(app ? [appSaved ? 'Remove' : 'Set up the app'] : []),
        ...(keySaved ? ['Remove'] : []),
        ...(keyOn ? ['Add a passkey'] : []),
        ...(registered.length ? ['Create new codes'] : []),
      ]);
      const off = Number(!appOn && appSaved) + Number(!keyOn && keySaved);
      expect(el(fixture).querySelectorAll('.fmc-mfa-off')).toHaveLength(off);
      expect(el(fixture).textContent!.includes('Active.')).toBe(appOn && appSaved);
      expect(el(fixture).textContent!.includes('Not active.')).toBe(appOn && !appSaved);
      expect(!!el(fixture).querySelector('.fmc-mfa-unavailable')).toBe(!app && !key);
    },
  );

  it('removes an app switched off with the password, and offers nothing to set up', async () => {
    const off: FmcMfaStatus = {
      ...APP_LEFT,
      required: false,
      allowed: ['passkey'],
      registered: [],
    };
    await create(off);
    expect(el(fixture).querySelector('.fmc-mfa-off')!.textContent).toContain('Switched off');
    button(fixture, 'Remove').click();
    await settle(fixture);
    await confirmWith(fixture);
    const removal = http.expectOne(`${BASE}totp/`);
    expect(removal.request.method).toBe('DELETE');
    expect(removal.request.body).toEqual({ current_password: OWN });
    removal.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http
      .expectOne(BASE)
      .flush({ ...off, backup_codes_left: 0, stored: { totp: false, passkeys: 0 } });
    await settle(fixture);
    expect(headings()).not.toContain('Authenticator app');
    expect(actions()).not.toContain('Set up the app');
    expect(el(fixture).querySelector('section > fmc-message')!.textContent).toContain(
      'Method removed.',
    );
    expect(document.activeElement).toBe(sectionTitle(fixture));
  });

  // A 0.8.x backend sends no `stored`: nothing is guessed about an app switched off
  const OLD: FmcMfaStatus = {
    required: false,
    allowed: [],
    registered: [],
    passkeys: [],
    backup_codes_left: 8,
  };

  it('without `stored` says nothing of an app switched off, whatever the codes left', async () => {
    await create(OLD);
    expect(headings()).toEqual([]);
    expect(actions()).toEqual([]);
    expect(el(fixture).querySelector('.fmc-mfa-unavailable')).not.toBeNull();
  });

  it('without `stored` still lists the passkeys switched off, only to be removed', async () => {
    await create({ ...OLD, passkeys: STATUS.passkeys });
    expect(headings()).toEqual(['Passkeys']);
    expect(actions()).toEqual(['Remove']);
    expect(el(fixture).querySelectorAll('.fmc-mfa-off')).toHaveLength(1);
  });

  it('without `stored` takes an app switched on from `registered`, and hides codes of no use', async () => {
    await create({ ...OLD, allowed: ['totp', 'passkey'], registered: ['totp'] });
    expect(el(fixture).textContent).toContain('Active.');
    expect(actions()).toEqual(['Remove', 'Add a passkey', 'Create new codes']);
    fixture.destroy();
    TestBed.resetTestingModule();

    await create({ ...OLD, allowed: ['passkey'] });
    expect(headings()).toEqual(['Passkeys']);
    expect(actions()).toEqual(['Add a passkey']);
  });
});

describe('FmcMfaManage with hideUnavailable (the profile page)', () => {
  let fixture: ComponentFixture<FmcMfaManage>;
  const NOTHING: FmcMfaStatus = {
    required: false,
    allowed: [],
    registered: [],
    passkeys: [],
    backup_codes_left: 0,
    stored: { totp: false, passkeys: 0 },
  };
  const PASSKEY_LEFT: FmcMfaStatus = {
    ...NOTHING,
    passkeys: [
      { id: 7, name: 'Portatile', created_at: '2026-12-01T10:00:00Z', last_used_at: null },
    ],
    backup_codes_left: 8,
    stored: { totp: false, passkeys: 1 },
  };

  async function open(): Promise<void> {
    setup();
    fixture = TestBed.createComponent(FmcMfaManage);
    fixture.componentRef.setInput('hideUnavailable', true);
    await settle(fixture);
  }

  async function answer(status: FmcMfaStatus): Promise<void> {
    http.expectOne(BASE).flush(status);
    await settle(fixture);
  }

  afterEach(() => http.verify());

  it('draws nothing while the status is unknown, and with nothing switched on nor saved', async () => {
    await open();
    expect(el(fixture).hidden).toBe(true);
    expect(el(fixture).textContent!.trim()).toBe('');
    await answer(NOTHING);
    expect(el(fixture).hidden).toBe(true);
    expect(el(fixture).textContent!.trim()).toBe('');
    expect(fixture.componentInstance.shown()).toBe(false);
  });

  // The app is named by `stored`, not by codes left: it shows also with every code used
  it.each([
    { name: 'a passkey', status: PASSKEY_LEFT },
    { name: 'the app', status: { ...NOTHING, stored: { totp: true, passkeys: 0 } } },
  ])('shows the section with $name saved and the methods off', async ({ status }) => {
    await open();
    await answer(status);
    expect(el(fixture).hidden).toBe(false);
    expect(fixture.componentInstance.shown()).toBe(true);
    expect(el(fixture).querySelector('.fmc-mfa-off')).not.toBeNull();
  });

  it('stays after the last removal, to say the outcome and hold the focus', async () => {
    await open();
    await answer(PASSKEY_LEFT);
    el(fixture).querySelector<HTMLButtonElement>('[aria-label="Remove Portatile"]')!.click();
    await settle(fixture);
    await confirmWith(fixture);
    http.expectOne(`${BASE}passkeys/7/`).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    await answer(NOTHING);
    expect(el(fixture).hidden).toBe(false);
    expect(el(fixture).querySelector('section > fmc-message')!.textContent).toContain(
      'Method removed.',
    );
    // Not the two sentences together
    expect(el(fixture).querySelector('.fmc-mfa-unavailable')).toBeNull();
    expect(document.activeElement).toBe(sectionTitle(fixture));

    // With the outcome closed the section is not a lone title
    el(fixture).querySelector<HTMLButtonElement>('section > fmc-message button')!.click();
    await settle(fixture);
    expect(el(fixture).querySelector('section > fmc-message')!.textContent).not.toContain(
      'Method removed.',
    );
    expect(el(fixture).querySelector('.fmc-mfa-unavailable')).not.toBeNull();
    expect(el(fixture).hidden).toBe(false);
  });

  it('shows the section with a method switched on', async () => {
    await open();
    await answer({ ...NOTHING, allowed: ['totp', 'passkey'] });
    expect(el(fixture).hidden).toBe(false);
    expect(el(fixture).textContent).toContain('Two-step verification');
  });

  it('says a status that could not be read', async () => {
    await open();
    http.expectOne(BASE).flush({}, { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(el(fixture).hidden).toBe(false);
    expect(el(fixture).querySelector('[role="alert"]')).not.toBeNull();
  });
});

describe('the body of a failure of the server is never shown (A16)', () => {
  afterEach(() => http.verify());

  const FAILURES = [
    { name: '500', status: 500 },
    { name: '502', status: 502 },
    { name: 'no network', status: 0 },
  ];

  it.each(FAILURES)('$name at the second step gives the generic text', async ({ status }) => {
    setup();
    const fixture = TestBed.createComponent(FmcMfaVerify);
    fixture.componentRef.setInput('ticket', 'T1');
    fixture.componentRef.setInput('methods', ['totp']);
    await settle(fixture);
    await type(fixture, 'fmc-mfa-code', '123456');
    http
      .expectOne(`${BASE}verify/`)
      .flush({ detail: 'relation does not exist' }, { status, statusText: 'Failure' });
    await settle(fixture);
    expect(el(fixture).textContent).not.toContain('relation does not exist');
    expect(el(fixture).querySelector('[role="alert"]')!.textContent).toContain(
      'Something went wrong. Try again.',
    );
  });
});

describe('FmcMfaApi', () => {
  afterEach(() => http.verify());

  it('sends the password of a signed-in user, never together with a ticket', () => {
    setup();
    const api = TestBed.inject(FmcMfaApi);
    api.totpSetup('T1', undefined, OWN).subscribe();
    expect(http.expectOne(`${BASE}totp/setup/`).request.body).toEqual({ ticket: 'T1' });
    api.removeTotp().subscribe();
    expect(http.expectOne(`${BASE}totp/`).request.body).toBeNull();
    api.removePasskey(7, OWN).subscribe();
    expect(http.expectOne(`${BASE}passkeys/7/`).request.body).toEqual({ current_password: OWN });
  });

  it('refuses an id that would change the address', () => {
    setup();
    const failed = vi.fn();
    TestBed.inject(FmcMfaApi)
      .removePasskey('..' as unknown as number, OWN)
      .subscribe({ error: failed });
    expect(failed).toHaveBeenCalledOnce();
    http.expectNone(() => true);
  });
});
