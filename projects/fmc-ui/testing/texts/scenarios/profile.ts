import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import {
  FMC_AUTH_SESSION,
  FMC_LOGIN_FIELD,
  FMC_PROFILE,
  type FmcAuthSession,
  type FmcProfileConfig,
} from '@fmc/ui/auth-session';
import type { FmcMfaStatus } from '@fmc/ui/mfa';
import { FmcProfilePage } from '@fmc/ui/profile';
import type { Scenario, ScenarioContext } from '../scenario';
import { must, typeInto } from './helpers';

const CHANGE_URL = 'api/auth/users/set_password/';
const CONFIG_URL = 'api/auth/config/';
const MFA_URL = 'api/auth/mfa/';
const REFUSED = { status: 400, statusText: 'Bad request' };

const SESSION: FmcAuthSession = {
  user: signal({}),
  load: () => of({}),
  clear: () => undefined,
  signOut: () => of(undefined),
};
// The labels and the data of a site are data, not texts of the package
const PROFILE: FmcProfileConfig = {
  fields: () => [
    { label: '‹Username›', value: '‹mario›' },
    { label: '‹Email›', value: null },
  ],
};
const ON: FmcMfaStatus = {
  required: false,
  allowed: ['totp'],
  registered: [],
  passkeys: [],
  backup_codes_left: 0,
};

const PROVIDERS = [
  provideRouter([]),
  { provide: FMC_AUTH_SESSION, useValue: SESSION },
  { provide: FMC_PROFILE, useValue: PROFILE },
  { provide: FMC_LOGIN_FIELD, useValue: 'username' },
];

@Component({
  selector: 'fmc-profile-email-host',
  imports: [FmcProfilePage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: FMC_LOGIN_FIELD, useValue: 'email' }],
  template: '<fmc-profile-page />',
})
class EmailProfile {}

async function mount(ctx: ScenarioContext) {
  const fixture = await ctx.mount(FmcProfilePage);
  const root = fixture.nativeElement as HTMLElement;
  const write = (current: string, next: string, confirm: string): void => {
    typeInto(must(root, '#fmc-profile-current'), current);
    typeInto(must(root, '#fmc-profile-new'), next);
    typeInto(must(root, '#fmc-profile-confirm'), confirm);
  };
  const submit = async (): Promise<void> => {
    must(root, 'form').dispatchEvent(new Event('submit', { cancelable: true }));
    await ctx.settle();
  };
  return { fixture, root, write, submit };
}

const profile: Scenario = {
  component: 'FmcProfilePage',
  providers: PROVIDERS,
  async run(ctx) {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    let page = await mount(ctx);
    ctx.http.expectOne(CONFIG_URL).flush({ login_field: 'username', password_rules: [] });
    ctx.http.expectOne(MFA_URL).flush(ON);
    await ctx.check('the data, the form of the change and the second factor');
    await page.submit();
    await ctx.check('every field missing');
    page.write('‹old›', '‹new›', '‹other›');
    await page.submit();
    await ctx.check('different confirmation');

    page.write('‹old›', '‹new›', '‹new›');
    await page.submit();
    await ctx.check('waiting for the server');
    ctx.http.expectOne(CHANGE_URL).flush({ current_password: ['‹Wrong›'] }, REFUSED);
    await ctx.check('wrong current password');
    for (const [state, status] of [
      ['too many attempts', 429],
      ['error of the server', 500],
      ['any other refusal', 418],
    ] as const) {
      await page.submit();
      ctx.http.expectOne(CHANGE_URL).flush('‹boom›', { status, statusText: 'x' });
      await ctx.check(state);
    }
    await page.submit();
    ctx.http.expectOne(CHANGE_URL).error(new ProgressEvent('error'));
    await ctx.check('no network');

    // The page is left while the change is on its way: only the toasts speak
    await page.submit();
    const failing = ctx.http.expectOne(CHANGE_URL);
    page.fixture.destroy();
    failing.flush({ current_password: ['‹Wrong›'] }, REFUSED);
    await ctx.check('left, and the change was refused');

    page = await mount(ctx);
    ctx.http.expectOne(MFA_URL).flush({ ...ON, allowed: [] });
    await ctx.check('no second factor on: no section, and the subtitle does not speak of it');
    page.write('‹old›', '‹new›', '‹new›');
    await page.submit();
    const done = ctx.http.expectOne(CHANGE_URL);
    page.fixture.destroy();
    done.flush(null, { status: 204, statusText: 'No Content' });
    await ctx.check('left, and the password was changed');

    // The sentence under the data with the email as login field
    await ctx.mount(EmailProfile);
    ctx.http.expectOne(MFA_URL).flush(ON);
    await ctx.check('the email is the login field');
  },
};

export const profileScenarios: readonly Scenario[] = [profile];
