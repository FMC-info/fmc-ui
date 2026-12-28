import type { Provider } from '@angular/core';
import {
  FMC_QR_MATRIX,
  FMC_WEBAUTHN,
  FmcMfaBackupCodes,
  FmcMfaManage,
  FmcMfaSetup,
  FmcMfaVerify,
  type FmcMfaStatus,
  type FmcWebAuthn,
} from '@fmc/ui/mfa';
import type { Scenario, ScenarioContext } from '../scenario';
import { captureDownloads, must, mustAll, typeInto } from './helpers';

// Codes, keys and passkey names are marked data; every component text comes from its token.

const BASE = 'api/auth/mfa/';

class FakeWebAuthn implements FmcWebAuthn {
  isSupported = true;
  fail = false;
  supported = () => this.isSupported;
  create = async () => {
    if (this.fail) throw new Error('NotAllowedError');
    return { id: 'new', type: 'public-key' };
  };
  get = async () => {
    if (this.fail) throw new Error('NotAllowedError');
    return { id: 'cred', type: 'public-key' };
  };
}

const webauthn = new FakeWebAuthn();

const PROVIDERS: Provider[] = [
  { provide: FMC_WEBAUTHN, useValue: webauthn },
  { provide: FMC_QR_MATRIX, useValue: async () => ({ size: 2, cells: [1, 0, 0, 1] }) },
];

const refuse = (detail: string) => ({ detail });
const BAD_REQUEST = { status: 400, statusText: 'Bad request' };
const SERVER_ERROR = { status: 500, statusText: 'Server error' };
const OWN = ['‹Mia', 'Chiave›'].join('-');

/** The window that asks the password of who acts: writes it and confirms. */
async function confirmOwn(ctx: ScenarioContext, root: HTMLElement): Promise<void> {
  typeInto(must<HTMLInputElement>(root, 'dialog[open] fmc-own-password-field input'), OWN);
  await ctx.settle();
  must<HTMLButtonElement>(root, 'dialog[open] .fmc-confirm-dialog-confirm').click();
  await ctx.settle();
}

const verify: Scenario = {
  component: 'FmcMfaVerify',
  providers: PROVIDERS,
  async run(ctx) {
    Object.assign(webauthn, { isSupported: true, fail: false });
    const fixture = await ctx.mount(FmcMfaVerify, { ticket: 'T1', methods: ['totp', 'passkey'] });
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('the app code: title, field, passkey, other ways');

    must<HTMLFormElement>(root, 'form').dispatchEvent(new Event('submit'));
    await ctx.check('the code is required');

    typeInto(must<HTMLInputElement>(root, '#fmc-mfa-code'), '000000');
    await ctx.settle();
    ctx.http.expectOne(`${BASE}verify/`).flush(refuse('‹Invalid code›'), BAD_REQUEST);
    await ctx.check('a wrong code, under the field');

    webauthn.fail = true;
    must<HTMLButtonElement>(root, '.fmc-mfa-passkey').click();
    await ctx.settle();
    ctx.http.expectOne(`${BASE}passkey/login-options/`).flush({ challenge: 'c' });
    await ctx.check('the passkey was cancelled');

    webauthn.isSupported = false;
    must<HTMLButtonElement>(root, '.fmc-mfa-passkey').click();
    await ctx.check('the browser does not support passkeys');

    must<HTMLButtonElement>(root, '.fmc-mfa-switch').click();
    await ctx.check('a backup code');
    typeInto(must<HTMLInputElement>(root, '#fmc-mfa-backup'), '‹ABCD2345›');
    must<HTMLFormElement>(root, 'form').dispatchEvent(new Event('submit'));
    await ctx.settle();
    ctx.http.expectOne(`${BASE}verify/`).flush({}, SERVER_ERROR);
    await ctx.check('the server failed');
    fixture.destroy();

    const only = await ctx.mount(FmcMfaVerify, { ticket: 'T2', methods: ['passkey'] });
    await ctx.check('only a passkey');
    only.destroy();
  },
};

async function chooseApp(ctx: ScenarioContext, root: HTMLElement): Promise<void> {
  must<HTMLButtonElement>(root, '.fmc-mfa-choice').click();
  await ctx.settle();
  ctx.http
    .expectOne(`${BASE}totp/setup/`)
    .flush({ secret: '‹Key to type›', uri: 'otpauth://totp/x' });
  await ctx.settle();
}

const setup: Scenario = {
  component: 'FmcMfaSetup',
  providers: PROVIDERS,
  async run(ctx) {
    Object.assign(webauthn, { isSupported: true, fail: false });
    let fixture = await ctx.mount(FmcMfaSetup, { ticket: 'S1', methods: ['totp', 'passkey'] });
    let root = fixture.nativeElement as HTMLElement;
    await ctx.check('the choice of a method, in the first set-up of a login');

    await chooseApp(ctx, root);
    await ctx.check('the app: QR code, key, code field');
    must<HTMLFormElement>(root, 'form').dispatchEvent(new Event('submit'));
    await ctx.check('the first code is required');
    typeInto(must<HTMLInputElement>(root, '#fmc-mfa-setup-code'), '654321');
    await ctx.settle();
    ctx.http.expectOne(`${BASE}totp/confirm/`).flush(refuse('‹Invalid code›'), BAD_REQUEST);
    await ctx.check('a wrong first code');
    typeInto(must<HTMLInputElement>(root, '#fmc-mfa-setup-code'), '123456');
    await ctx.settle();
    ctx.http
      .expectOne(`${BASE}totp/confirm/`)
      .flush({ backup_codes: ['‹AAAA1111›', '‹BBBB2222›'] });
    await ctx.check('the backup codes, shown once');
    fixture.destroy();

    fixture = await ctx.mount(FmcMfaSetup, { ticket: null, methods: ['totp', 'passkey'] });
    root = fixture.nativeElement as HTMLElement;
    await ctx.check('the choice of a method, for a user who is signed in');
    must<HTMLButtonElement>(root, '.fmc-mfa-choice').click();
    await ctx.check('signed in: the password is asked before the key and the QR');
    must<HTMLButtonElement>(root, 'dialog[open] .fmc-confirm-dialog-confirm').click();
    await ctx.check('the password is missing: the text under the field');
    await confirmOwn(ctx, root);
    ctx.http
      .expectOne(`${BASE}totp/setup/`)
      .flush({ current_password: ['‹Invalid password›'] }, BAD_REQUEST);
    await ctx.check('a wrong password: the text of the server under the field');
    await confirmOwn(ctx, root);
    ctx.http.expectOne(`${BASE}totp/setup/`).flush(refuse('‹Too many›'), {
      status: 429,
      statusText: 'Too Many Requests',
    });
    await ctx.check('too many attempts, in the window');
    fixture.destroy();

    webauthn.isSupported = false;
    fixture = await ctx.mount(FmcMfaSetup, { ticket: null, methods: ['passkey'] });
    await ctx.check('only passkeys, and the browser does not support them');
    fixture.destroy();

    webauthn.isSupported = true;
    webauthn.fail = true;
    fixture = await ctx.mount(FmcMfaSetup, { ticket: 'S1', methods: ['passkey'] });
    root = fixture.nativeElement as HTMLElement;
    await ctx.check('a passkey: its name');
    typeInto(must<HTMLInputElement>(root, '#fmc-mfa-passkey-name'), '‹Laptop›');
    must<HTMLFormElement>(root, 'form').dispatchEvent(new Event('submit'));
    await ctx.settle();
    ctx.http.expectOne(`${BASE}passkey/register-options/`).flush({ challenge: 'c' });
    await ctx.check('the passkey was cancelled');
  },
};

const backupCodes: Scenario = {
  component: 'FmcMfaBackupCodes',
  async run(ctx) {
    const fixture = await ctx.mount(FmcMfaBackupCodes, { codes: ['‹AAAA1111›', '‹BBBB2222›'] });
    await ctx.check('the codes');
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => undefined },
      configurable: true,
    });
    const downloads = captureDownloads();
    try {
      mustAll<HTMLButtonElement>(fixture.nativeElement, '.btn-outline')[0].click();
      await ctx.check('the codes were copied');
      mustAll<HTMLButtonElement>(fixture.nativeElement, '.btn-outline')[1].click();
      for (const name of downloads.names)
        ctx.message('the codes downloaded', 'name of the file', name);
      if (!downloads.names.length) throw new Error('the codes were not downloaded');
    } finally {
      downloads.restore();
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  },
};

const FULL: FmcMfaStatus = {
  required: true,
  allowed: ['totp', 'passkey'],
  registered: ['totp'],
  passkeys: [
    {
      id: 1,
      name: '‹Laptop›',
      created_at: '2026-03-05T10:00:00Z',
      last_used_at: '2026-03-06T09:30:00Z',
    },
    { id: 2, name: '', created_at: '2026-03-05T10:00:00Z', last_used_at: null },
  ],
  backup_codes_left: 8,
  stored: { totp: true, passkeys: 2 },
};

const NOTHING_YET: FmcMfaStatus = {
  required: false,
  allowed: ['totp', 'passkey'],
  registered: [],
  passkeys: [],
  backup_codes_left: 0,
};

const UNAVAILABLE: FmcMfaStatus = {
  required: false,
  allowed: [],
  registered: [],
  passkeys: [],
  backup_codes_left: 0,
};

const OFF_WITH_PASSKEY: FmcMfaStatus = {
  ...UNAVAILABLE,
  passkeys: [{ id: 1, name: '‹Laptop›', created_at: '2026-03-05T10:00:00Z', last_used_at: null }],
  backup_codes_left: 8,
  stored: { totp: false, passkeys: 1 },
};

const OFF_WITH_APP: FmcMfaStatus = {
  ...UNAVAILABLE,
  backup_codes_left: 8,
  stored: { totp: true, passkeys: 0 },
};

function answerStatus(ctx: ScenarioContext, status: FmcMfaStatus): void {
  for (const request of ctx.http.match((r) => r.method === 'GET' && r.url === BASE)) {
    request.flush(status);
  }
}

const manage: Scenario = {
  component: 'FmcMfaManage',
  providers: PROVIDERS,
  async run(ctx) {
    Object.assign(webauthn, { isSupported: true, fail: false });
    let fixture = await ctx.mount(FmcMfaManage);
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('loading the status');
    answerStatus(ctx, FULL);
    await ctx.check('the status: app, passkeys, backup codes, a method is required');

    // The server refuses to remove the last method
    must<HTMLButtonElement>(root, '.fmc-mfa-block .btn-error').click();
    await ctx.settle();
    await ctx.check('asking to remove a method, with the password of who acts');
    await confirmOwn(ctx, root);
    ctx.http
      .expectOne({ method: 'DELETE', url: `${BASE}totp/` })
      .flush(refuse('‹Keep one›'), BAD_REQUEST);
    await ctx.check('the server refused the removal');

    must<HTMLButtonElement>(root, '.fmc-mfa-passkeys .btn-error').click();
    await ctx.settle();
    await confirmOwn(ctx, root);
    ctx.http
      .expectOne({ method: 'DELETE', url: `${BASE}passkeys/1/` })
      .flush(null, { status: 204, statusText: 'No content' });
    await ctx.settle();
    answerStatus(ctx, FULL);
    await ctx.check('a passkey removed: a toast says so');

    const blocks = root.querySelectorAll<HTMLElement>('.fmc-mfa-block');
    must<HTMLButtonElement>(blocks[blocks.length - 1], 'button').click();
    await ctx.settle();
    await ctx.check('asking to make the backup codes again');
    await confirmOwn(ctx, root);
    ctx.http
      .expectOne({ method: 'POST', url: `${BASE}backup-codes/` })
      .flush({ backup_codes: ['‹CCCC3333›'] });
    await ctx.settle();
    answerStatus(ctx, FULL);
    await ctx.check('new backup codes');
    must<HTMLButtonElement>(root, '.btn-primary').click();
    await ctx.settle();

    const add = must(root, '.bi-plus-lg').closest('button');
    if (!add) throw new Error('the button to add a passkey is missing');
    add.click();
    await ctx.check('adding a passkey');
    typeInto(must<HTMLInputElement>(root, '#fmc-mfa-passkey-name'), '‹Phone›');
    must<HTMLFormElement>(root, 'form').dispatchEvent(new Event('submit'));
    await ctx.settle();
    await ctx.check('the password is asked before the request of the browser');
    await confirmOwn(ctx, root);
    ctx.http.expectOne(`${BASE}passkey/register-options/`).flush({ challenge: 'c' });
    await ctx.settle();
    ctx.http.expectOne(`${BASE}passkey/register/`).flush({ backup_codes: [] });
    await ctx.settle();
    answerStatus(ctx, FULL);
    await ctx.check('the passkey is added: a toast says so');
    fixture.destroy();

    fixture = await ctx.mount(FmcMfaManage);
    answerStatus(ctx, NOTHING_YET);
    await ctx.check('no method set up yet');
    fixture.destroy();

    fixture = await ctx.mount(FmcMfaManage);
    answerStatus(ctx, UNAVAILABLE);
    await ctx.check('no method turned on in the site');
    fixture.destroy();

    fixture = await ctx.mount(FmcMfaManage);
    answerStatus(ctx, OFF_WITH_PASSKEY);
    await ctx.check('methods turned off, a passkey still saved');
    fixture.destroy();

    fixture = await ctx.mount(FmcMfaManage);
    answerStatus(ctx, OFF_WITH_APP);
    await ctx.check('methods turned off, the app still saved');
    fixture.destroy();

    fixture = await ctx.mount(FmcMfaManage);
    ctx.http.expectOne({ method: 'GET', url: BASE }).flush({}, SERVER_ERROR);
    await ctx.check('the status could not be loaded');
    fixture.destroy();

    // The page is left while a request runs: only a toast can tell how it ended
    const leave = async (
      pick: (root: HTMLElement) => HTMLButtonElement,
      url: string,
      body: object,
      status: number,
    ): Promise<void> => {
      const page = await ctx.mount(FmcMfaManage);
      answerStatus(ctx, FULL);
      await ctx.settle();
      const root = page.nativeElement as HTMLElement;
      pick(root).click();
      await ctx.settle();
      await confirmOwn(ctx, root);
      const request = ctx.http.expectOne(`${BASE}${url}`);
      page.destroy();
      request.flush(body, { status, statusText: 'x' });
      await ctx.settle();
      answerStatus(ctx, FULL);
    };
    const remove = (root: HTMLElement) =>
      must<HTMLButtonElement>(root, '.fmc-mfa-block .btn-error');
    const renew = (root: HTMLElement) => {
      const blocks = root.querySelectorAll<HTMLElement>('.fmc-mfa-block');
      return must<HTMLButtonElement>(blocks[blocks.length - 1], 'button');
    };
    await leave(remove, 'totp/', {}, 400);
    await ctx.check('left: the removal refused');
    await leave(remove, 'totp/', {}, 500);
    await ctx.check('left: the removal of unknown outcome');
    await leave(renew, 'backup-codes/', {}, 429);
    await ctx.check('left: new codes refused');
    await leave(renew, 'backup-codes/', { backup_codes: ['‹DDDD4444›'] }, 200);
    await ctx.check('left: new codes never shown');
  },
};

export const mfaScenarios: readonly Scenario[] = [verify, setup, backupCodes, manage];
