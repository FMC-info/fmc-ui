import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, type ResolveFn, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import {
  FmcForcedChangePage,
  FmcLoginPage,
  FmcRecoveryPage,
  FmcResetPasswordPage,
} from '@fmc/ui/auth-pages';
import {
  FMC_AUTH_PAGES,
  FMC_AUTH_SESSION,
  FMC_LOGIN_FIELD,
  fmcAuthRoutes,
  type FmcAuthPagesConfig,
  type FmcAuthSession,
} from '@fmc/ui/auth-session';
import type { Scenario, ScenarioContext } from '../scenario';
import { must, typeInto } from './helpers';

const LOGIN = 'api/auth/login/';
const RESET = 'api/auth/users/reset_password/';
const CONFIRM = 'api/auth/users/reset_password_confirm/';
const CONFIG_URL = 'api/auth/config/';
const SESSION: FmcAuthSession = {
  user: signal(null),
  load: () => of({}),
  clear: () => undefined,
  signOut: () => throwError(() => new Error('‹down›')),
};
// The names of a site are data, not texts of the package
const PAGES: FmcAuthPagesConfig = {
  title: '‹Site›',
  legal: { privacy: '/‹privacy›', cookies: '/‹cookies›' },
};

const providers = (field: string | null, config: FmcAuthPagesConfig = PAGES) => [
  provideRouter([]),
  { provide: FMC_AUTH_SESSION, useValue: SESSION },
  { provide: FMC_AUTH_PAGES, useValue: config },
  { provide: FMC_LOGIN_FIELD, useValue: field },
];

// The login form asks for the CSRF cookie first when the browser has none
function cookie(): void {
  document.cookie = 'XSRF-TOKEN=‹x›';
}

async function submit(ctx: ScenarioContext, root: HTMLElement): Promise<void> {
  must(root, 'form').dispatchEvent(new Event('submit', { cancelable: true }));
  await ctx.settle();
}

/** The titles of the tabs are not in the page: the resolvers of the routes give them. */
function tabTitles(ctx: ScenarioContext): void {
  const routes = fmcAuthRoutes({ pages: () => import('@fmc/ui/auth-pages') });
  for (const route of routes) {
    const title = route.title as ResolveFn<string>;
    const name = TestBed.runInInjectionContext(() => title(null as never, null as never));
    ctx.message('tab title', route.path ?? '', name as string);
  }
}

const login: Scenario = {
  component: 'FmcLoginPage',
  providers: providers('username'),
  setup: cookie,
  async run(ctx) {
    await TestBed.inject(Router).navigateByUrl('/?notice=password-changed');
    const fixture = await ctx.mount(FmcLoginPage);
    const root = fixture.nativeElement as HTMLElement;
    const write = (): void => {
      typeInto(must(root, '#fmc-login-username'), '‹mario›');
      typeInto(must(root, '#fmc-login-password'), '‹x›');
    };
    tabTitles(ctx);
    await ctx.check('empty, with the links of the policies');
    await submit(ctx, root);
    await ctx.check('both fields missing');

    write();
    await submit(ctx, root);
    await ctx.check('signing in');
    ctx.http.expectOne(LOGIN).flush({}, { status: 429, statusText: 'Too many' });
    await ctx.check('too many attempts');
    await submit(ctx, root);
    ctx.http.expectOne(LOGIN).error(new ProgressEvent('error'));
    await ctx.check('no network');
    await submit(ctx, root);
    ctx.http.expectOne(LOGIN).flush('‹boom›', { status: 500, statusText: 'x' });
    await ctx.check('error of the server');
    await submit(ctx, root);
    ctx.http.expectOne(LOGIN).flush({}, { status: 418, statusText: 'x' });
    await ctx.check('any other error');
    await submit(ctx, root);
    ctx.http
      .expectOne(LOGIN)
      .flush({ mfa_required: true, setup_required: false, methods: ['totp'], ticket: '‹t›' });
    await ctx.check('second step');
  },
};

const recovery: Scenario = {
  component: 'FmcRecoveryPage',
  providers: providers('username'),
  setup: cookie,
  async run(ctx) {
    const fixture = await ctx.mount(FmcRecoveryPage);
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('empty');
    await submit(ctx, root);
    await ctx.check('field missing');
    typeInto(must(root, '#fmc-recovery-username'), '‹mario›');
    await submit(ctx, root);
    await ctx.check('sending');
    ctx.http.expectOne(RESET).flush(null, { status: 204, statusText: 'No Content' });
    await ctx.check('sent');
  },
};

const forced: Scenario = {
  component: 'FmcForcedChangePage',
  providers: providers('username'),
  setup: cookie,
  async run(ctx) {
    const fixture = await ctx.mount(FmcForcedChangePage);
    const root = fixture.nativeElement as HTMLElement;
    ctx.http.expectOne(CONFIG_URL).flush({ login_field: 'username', password_rules: [] });
    await ctx.check('the card with the form of the change');
    // The first button of the form signs out
    must(root, 'form button[type="button"].btn').click();
    await ctx.check('sign-out refused');
  },
};

const reset: Scenario = {
  component: 'FmcResetPasswordPage',
  providers: providers('username'),
  setup: cookie,
  async run(ctx) {
    await TestBed.inject(Router).navigateByUrl('/#uid=MQ&token=t1');
    const fixture = await ctx.mount(FmcResetPasswordPage);
    const root = fixture.nativeElement as HTMLElement;
    ctx.http.expectOne(CONFIG_URL).flush({ login_field: 'username', password_rules: [] });
    const write = (next: string, confirm: string): void => {
      typeInto(must(root, '#fmc-reset-new'), next);
      typeInto(must(root, '#fmc-reset-confirm'), confirm);
    };
    const answer = (body: object, status: number): void =>
      ctx.http.expectOne(CONFIRM).flush(body, { status, statusText: 'x' });
    await ctx.check('the form');
    await submit(ctx, root);
    await ctx.check('both fields missing');
    write('‹a›', '‹b›');
    await submit(ctx, root);
    await ctx.check('the two values differ');

    write('‹a›', '‹a›');
    await submit(ctx, root);
    await ctx.check('saving');
    answer({}, 429);
    await ctx.check('too many attempts');
    await submit(ctx, root);
    ctx.http.expectOne(CONFIRM).error(new ProgressEvent('error'));
    await ctx.check('no network');
    await submit(ctx, root);
    answer({}, 500);
    await ctx.check('error of the server');
    await submit(ctx, root);
    answer({}, 418);
    await ctx.check('any other error');
    await submit(ctx, root);
    answer({ new_password: ['‹too short›'] }, 400);
    await ctx.check('refused by the server');
    await submit(ctx, root);
    answer({ token: ['‹invalid›'] }, 400);
    await ctx.check('the link is not valid');
  },
};

// The two states the username login never shows: the wait for the field and the email one
const emailLogin: Scenario = {
  component: 'FmcAuthCard',
  providers: providers(null, {
    logo: { src: '/‹logo›.png', alt: '‹Site›' },
    legal: { privacy: '/‹privacy›' },
  }),
  setup: cookie,
  async run(ctx) {
    const fixture = await ctx.mount(FmcLoginPage);
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('waiting for the login field');
    ctx.http.expectOne(CONFIG_URL).flush('‹boom›', { status: 500, statusText: 'x' });
    await ctx.check('the login field cannot be read');
    must(root, 'button').click();
    await ctx.settle();
    ctx.http.expectOne(CONFIG_URL).flush({ login_field: 'email' });
    await ctx.check('email login, privacy policy only');
    await submit(ctx, root);
    await ctx.check('email missing');
  },
};

export const authPagesScenarios: readonly Scenario[] = [login, recovery, reset, forced, emailLogin];
