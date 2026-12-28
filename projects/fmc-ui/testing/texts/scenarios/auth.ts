import { TestBed } from '@angular/core/testing';
import {
  FMC_AUTH_TEXTS,
  FmcForcedPasswordChange,
  fmcLoginFieldView,
  FmcPasswordChecklist,
  fmcPasswordRules,
} from '@fmc/ui/auth';
import type { Scenario } from '../scenario';
import { must, typeInto } from './helpers';

const CHANGE_URL = 'api/auth/users/set_password/';
const CONFIG_URL = 'api/auth/config/';
const VALID = '‹Aa1!aaaaaaaa›';
// The texts of the server are data, not texts of the package
const CONFIG = {
  login_field: 'username',
  password_rules: [
    { rule: 'minlength', value: 12, text: '‹At least 12›' },
    { rule: 'common', text: '‹Not common›' },
  ],
};

const checklist: Scenario = {
  component: 'FmcPasswordChecklist',
  async run(ctx) {
    const fixture = await ctx.mount(FmcPasswordChecklist, { value: '' });
    ctx.http.expectOne(CONFIG_URL).flush(CONFIG);
    await ctx.check('the requirements of the server, nothing written');
    fixture.componentRef.setInput('value', 'Aa');
    fixture.componentRef.setInput('rules', fmcPasswordRules());
    await ctx.check('rules of the project with the texts of the token, some met');
    fixture.componentRef.setInput('rules', [{ key: 'own', label: '‹Rule›', test: () => true }]);
    await ctx.check('a rule of the project with its label');
  },
};

const forcedChange: Scenario = {
  component: 'FmcForcedPasswordChange',
  async run(ctx) {
    const fixture = await ctx.mount(FmcForcedPasswordChange);
    const root = fixture.nativeElement as HTMLElement;
    const write = (current: string, next: string, confirm: string): void => {
      typeInto(must(root, '#fmc-forced-current'), current);
      typeInto(must(root, '#fmc-forced-new'), next);
      typeInto(must(root, '#fmc-forced-confirm'), confirm);
    };
    const submit = async (): Promise<void> => {
      must(root, 'form').dispatchEvent(new Event('submit', { cancelable: true }));
      await ctx.settle();
    };

    ctx.http.expectOne(CONFIG_URL).flush(CONFIG);
    await ctx.check('empty');
    await submit();
    await ctx.check('every field missing');
    write('‹old›', '‹a›', '‹b›');
    await submit();
    await ctx.check('different confirmation');
    write(VALID, VALID, VALID);
    await submit();
    await ctx.check('same as the current one');

    write('‹old›', VALID, VALID);
    await submit();
    await ctx.check('waiting for the server');
    ctx.http
      .expectOne(CHANGE_URL)
      .flush({ current_password: ['‹Wrong›'] }, { status: 400, statusText: 'Bad request' });
    await ctx.check('wrong current password');
    await submit();
    ctx.http
      .expectOne(CHANGE_URL)
      .flush('<h1>Server error</h1>', { status: 500, statusText: 'Server error' });
    await ctx.check('error of the server');
    await submit();
    ctx.http.expectOne(CHANGE_URL).error(new ProgressEvent('error'));
    await ctx.check('no network');
    await submit();
    ctx.http.expectOne(CHANGE_URL).flush(null, { status: 204, statusText: 'No Content' });
    await ctx.check('changed');

    // The login field has no component: the project lays out its texts
    const texts = TestBed.inject(FMC_AUTH_TEXTS);
    for (const field of ['email', 'username']) {
      const view = fmcLoginFieldView(field, texts);
      ctx.message(`login field: ${field}`, 'label', view.label);
      ctx.message(`login field: ${field}`, 'recovery intro', view.recoveryIntro);
      ctx.message(`login field: ${field}`, 'recovery sent', view.recoverySent);
    }
  },
};

export const authScenarios: readonly Scenario[] = [checklist, forcedChange];
