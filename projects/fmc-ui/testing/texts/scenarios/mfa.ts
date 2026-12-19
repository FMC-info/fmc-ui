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

/*
 * La doppia chiave: secondo passo del login (codice dell'app, codice di riserva, passkey),
 * attivazione di un metodo (scelta, QR e chiave, passkey, codici di riserva), gestione (stato,
 * rimozione con conferma, nuovi codici, errori). Codici, chiavi e nomi delle passkey sono dati
 * marcati; ogni testo del componente è quello del suo token.
 */

const BASE = 'api/auth/mfa/';

/** Il browser finto: si decide dallo scenario se sa usare le passkey e se l'utente le annulla. */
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

    // Alla sesta cifra il codice parte da solo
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

    // Solo passkey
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

    // Per l'utente collegato, senza ticket: «Indietro» dalla scelta
    fixture = await ctx.mount(FmcMfaSetup, { ticket: null, methods: ['totp', 'passkey'] });
    await ctx.check('the choice of a method, for a user who is signed in');
    fixture.destroy();

    // Solo passkey, e il browser non le sa usare
    webauthn.isSupported = false;
    fixture = await ctx.mount(FmcMfaSetup, { ticket: null, methods: ['passkey'] });
    await ctx.check('only passkeys, and the browser does not support them');
    fixture.destroy();

    // Solo passkey: il nome, poi la richiesta del browser che l'utente annulla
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

/** Risponde a ogni richiesta dello stato (dopo un'azione la pagina lo rilegge). */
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

    // Rimozione dell'app: domanda e rifiuto del server (l'ultimo metodo non si toglie)
    must<HTMLButtonElement>(root, '.fmc-mfa-block .btn-error').click();
    await ctx.settle();
    must(root, 'dialog[open] .fmc-mfa-confirm-actions');
    await ctx.check('asking to remove a method');
    must<HTMLButtonElement>(root, '.fmc-mfa-confirm-actions .btn-error').click();
    await ctx.settle();
    ctx.http
      .expectOne({ method: 'DELETE', url: `${BASE}totp/` })
      .flush(refuse('‹Keep one›'), BAD_REQUEST);
    await ctx.check('the server refused the removal');

    // Rimozione di una passkey
    must<HTMLButtonElement>(root, '.fmc-mfa-passkeys .btn-error').click();
    await ctx.settle();
    must<HTMLButtonElement>(root, '.fmc-mfa-confirm-actions .btn-error').click();
    await ctx.settle();
    ctx.http
      .expectOne({ method: 'DELETE', url: `${BASE}passkeys/1/` })
      .flush(null, { status: 204, statusText: 'No content' });
    await ctx.settle();
    answerStatus(ctx, FULL);
    await ctx.check('a passkey removed: a toast says so');

    // Nuovi codici di riserva
    const blocks = root.querySelectorAll<HTMLElement>('.fmc-mfa-block');
    must<HTMLButtonElement>(blocks[blocks.length - 1], 'button').click();
    await ctx.settle();
    ctx.http
      .expectOne({ method: 'POST', url: `${BASE}backup-codes/` })
      .flush({ backup_codes: ['‹CCCC3333›'] });
    await ctx.settle();
    answerStatus(ctx, FULL);
    await ctx.check('new backup codes');
    must<HTMLButtonElement>(root, '.btn-primary').click();
    await ctx.settle();

    // Una passkey nuova: il form e il toast d'esito
    const add = must(root, '.bi-plus-lg').closest('button');
    if (!add) throw new Error('the button to add a passkey is missing');
    add.click();
    await ctx.check('adding a passkey');
    typeInto(must<HTMLInputElement>(root, '#fmc-mfa-passkey-name'), '‹Phone›');
    must<HTMLFormElement>(root, 'form').dispatchEvent(new Event('submit'));
    await ctx.settle();
    ctx.http.expectOne(`${BASE}passkey/register-options/`).flush({ challenge: 'c' });
    await ctx.settle();
    ctx.http.expectOne(`${BASE}passkey/register/`).flush({ backup_codes: [] });
    await ctx.settle();
    answerStatus(ctx, FULL);
    await ctx.check('the passkey is added: a toast says so');
    fixture.destroy();

    // Niente di registrato, metodi spenti sul sito, stato che non si carica
    fixture = await ctx.mount(FmcMfaManage);
    answerStatus(ctx, NOTHING_YET);
    await ctx.check('no method set up yet');
    fixture.destroy();

    fixture = await ctx.mount(FmcMfaManage);
    answerStatus(ctx, UNAVAILABLE);
    await ctx.check('no method turned on in the site');
    fixture.destroy();

    fixture = await ctx.mount(FmcMfaManage);
    ctx.http.expectOne({ method: 'GET', url: BASE }).flush({}, SERVER_ERROR);
    await ctx.check('the status could not be loaded');
  },
};

export const mfaScenarios: readonly Scenario[] = [verify, setup, backupCodes, manage];
