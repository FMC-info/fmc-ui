import { InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import * as auth from '@fmc/ui/auth';
import * as authSession from '@fmc/ui/auth-session';
import * as clipboard from '@fmc/ui/clipboard';
import * as crop from '@fmc/ui/crop';
import * as crud from '@fmc/ui/crud';
import * as dialog from '@fmc/ui/dialog';
import * as feedback from '@fmc/ui/feedback';
import * as form from '@fmc/ui/form';
import * as log from '@fmc/ui/log';
import * as metaForm from '@fmc/ui/meta-form';
import * as mfa from '@fmc/ui/mfa';
import * as openingHours from '@fmc/ui/opening-hours';
import * as paginator from '@fmc/ui/paginator';
import * as period from '@fmc/ui/period';
import * as profile from '@fmc/ui/profile';
import * as record from '@fmc/ui/record';
import * as reorder from '@fmc/ui/reorder';
import * as settings from '@fmc/ui/settings';
import * as table from '@fmc/ui/table';
import * as users from '@fmc/ui/users';
import * as texts from './public-api';

type Exports = Readonly<Record<string, unknown>>;

// Each entry point must re-export the very same token object, not a copy: providing it from one entry covers all
const RE_EXPORTS: readonly { entryPoint: string; module: Exports; names: readonly string[] }[] = [
  { entryPoint: 'auth', module: auth, names: ['FMC_AUTH_TEXTS', 'FMC_AUTH_TEXTS_EN'] },
  {
    entryPoint: 'auth-session',
    module: authSession,
    names: ['FMC_AUTH_PAGES_TEXTS', 'FMC_AUTH_PAGES_TEXTS_EN'],
  },
  { entryPoint: 'clipboard', module: clipboard, names: ['FMC_COPY_TEXTS', 'FMC_COPY_TEXTS_EN'] },
  { entryPoint: 'crop', module: crop, names: ['FMC_CROP_TEXTS', 'FMC_CROP_TEXTS_EN'] },
  { entryPoint: 'crud', module: crud, names: ['FMC_CRUD_TEXTS', 'FMC_CRUD_TEXTS_EN'] },
  { entryPoint: 'dialog', module: dialog, names: ['FMC_DIALOG_TEXTS', 'FMC_DIALOG_TEXTS_EN'] },
  { entryPoint: 'feedback', module: feedback, names: ['FMC_TOAST_TEXTS', 'FMC_TOAST_TEXTS_EN'] },
  {
    entryPoint: 'form',
    module: form,
    names: [
      'FMC_FORM_TEXTS',
      'FMC_FORM_TEXTS_EN',
      'FMC_SEARCH_FIELD_TEXTS',
      'FMC_SEARCH_FIELD_TEXTS_EN',
    ],
  },
  { entryPoint: 'log', module: log, names: ['FMC_LOG_TEXTS', 'FMC_LOG_TEXTS_EN'] },
  {
    entryPoint: 'meta-form',
    module: metaForm,
    names: ['FMC_META_FORM_TEXTS', 'FMC_META_FORM_TEXTS_EN'],
  },
  {
    entryPoint: 'mfa',
    module: mfa,
    names: ['FMC_MFA_TEXTS', 'FMC_MFA_TEXTS_EN', 'FMC_MFA_TEXTS_TOKEN'],
  },
  {
    entryPoint: 'opening-hours',
    module: openingHours,
    names: ['FMC_OPENING_HOURS_TEXTS', 'FMC_OPENING_HOURS_TEXTS_EN'],
  },
  {
    entryPoint: 'paginator',
    module: paginator,
    names: ['FMC_PAGINATOR_TEXTS', 'FMC_PAGINATOR_TEXTS_EN'],
  },
  { entryPoint: 'period', module: period, names: ['FMC_PERIOD_TEXTS', 'FMC_PERIOD_TEXTS_EN'] },
  { entryPoint: 'profile', module: profile, names: ['FMC_PROFILE_TEXTS', 'FMC_PROFILE_TEXTS_EN'] },
  { entryPoint: 'record', module: record, names: ['FMC_RECORD_TEXTS', 'FMC_RECORD_TEXTS_EN'] },
  { entryPoint: 'reorder', module: reorder, names: ['FMC_REORDER_TEXTS', 'FMC_REORDER_TEXTS_EN'] },
  {
    entryPoint: 'settings',
    module: settings,
    names: ['FMC_APP_SETTINGS_TEXTS', 'FMC_APP_SETTINGS_TEXTS_EN', 'FMC_APP_SETTINGS_TEXTS_TOKEN'],
  },
  { entryPoint: 'table', module: table, names: ['FMC_TABLE_TEXTS', 'FMC_TABLE_TEXTS_EN'] },
  { entryPoint: 'users', module: users, names: ['FMC_USERS_TEXTS', 'FMC_USERS_TEXTS_EN'] },
];

const tokensOf = (module: Exports): string[] =>
  Object.entries(module)
    .filter(([name, value]) => name.includes('_TEXTS') && value instanceof InjectionToken)
    .map(([name]) => name);

describe('@fmc/ui/texts', () => {
  describe('the other entry points re-export its tokens, defaults and types by name', () => {
    for (const { entryPoint, module, names } of RE_EXPORTS) {
      for (const name of names) {
        it(`${entryPoint} exports ${name} as the same object`, () => {
          const original = (texts as Exports)[name];
          expect(original, `${name} is not exported by @fmc/ui/texts`).toBeDefined();
          expect(module[name]).toBe(original);
        });
      }
    }

    it('leaves no token of texts without an entry point that re-exports it', () => {
      const covered = new Set(RE_EXPORTS.flatMap(({ names }) => names));
      expect(tokensOf(texts).filter((name) => !covered.has(name))).toEqual([]);
    });

    it('does not let an entry point create a token of texts of its own', () => {
      const own = new Set(tokensOf(texts));
      for (const { entryPoint, module } of RE_EXPORTS) {
        expect(
          tokensOf(module).filter((name) => !own.has(name)),
          entryPoint,
        ).toEqual([]);
      }
    });
  });

  it('holds FMC_TODAY, the same token that form exports, with the local day by default', () => {
    expect(form.FMC_TODAY).toBe(texts.FMC_TODAY);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 9, 0, 30));
    expect(TestBed.inject(texts.FMC_TODAY)()).toBe('2026-01-09');
    vi.useRealTimers();
  });

  describe('the defaults', () => {
    it('are in English and each token gives its own default object', () => {
      const pairs: readonly [InjectionToken<unknown>, unknown][] = [
        [texts.FMC_CRUD_TEXTS, texts.FMC_CRUD_TEXTS_EN],
        [texts.FMC_COPY_TEXTS, texts.FMC_COPY_TEXTS_EN],
        [texts.FMC_CROP_TEXTS, texts.FMC_CROP_TEXTS_EN],
        [texts.FMC_DIALOG_TEXTS, texts.FMC_DIALOG_TEXTS_EN],
        [texts.FMC_FORM_TEXTS, texts.FMC_FORM_TEXTS_EN],
        [texts.FMC_OPENING_HOURS_TEXTS, texts.FMC_OPENING_HOURS_TEXTS_EN],
        [texts.FMC_LOG_TEXTS, texts.FMC_LOG_TEXTS_EN],
        [texts.FMC_META_FORM_TEXTS, texts.FMC_META_FORM_TEXTS_EN],
        [texts.FMC_MFA_TEXTS_TOKEN, texts.FMC_MFA_TEXTS_EN],
        [texts.FMC_PAGINATOR_TEXTS, texts.FMC_PAGINATOR_TEXTS_EN],
        [texts.FMC_PERIOD_TEXTS, texts.FMC_PERIOD_TEXTS_EN],
        [texts.FMC_REORDER_TEXTS, texts.FMC_REORDER_TEXTS_EN],
        [texts.FMC_SEARCH_FIELD_TEXTS, texts.FMC_SEARCH_FIELD_TEXTS_EN],
        [texts.FMC_APP_SETTINGS_TEXTS_TOKEN, texts.FMC_APP_SETTINGS_TEXTS_EN],
        [texts.FMC_TABLE_TEXTS, texts.FMC_TABLE_TEXTS_EN],
        [texts.FMC_TOAST_TEXTS, texts.FMC_TOAST_TEXTS_EN],
        [texts.FMC_USERS_TEXTS, texts.FMC_USERS_TEXTS_EN],
      ];
      for (const [token, expected] of pairs) {
        expect(TestBed.inject(token)).toBe(expected);
      }
    });

    it('keep the objects that the double key and the settings already exported', () => {
      expect(texts.FMC_MFA_TEXTS).toBe(texts.FMC_MFA_TEXTS_EN);
      expect(texts.FMC_APP_SETTINGS_TEXTS).toBe(texts.FMC_APP_SETTINGS_TEXTS_EN);
      expect(texts.FMC_MFA_TEXTS).not.toBeInstanceOf(InjectionToken);
      expect(texts.FMC_APP_SETTINGS_TEXTS).not.toBeInstanceOf(InjectionToken);
    });

    it('give the dialogs the texts they showed before the token existed', () => {
      expect(texts.FMC_DIALOG_TEXTS_EN).toMatchObject({
        close: 'Close',
        confirm: 'Confirm',
        cancel: 'Cancel',
        discardTitle: 'Close without saving?',
        discardMessage: 'Unsaved changes will be lost.',
        discard: 'Close without saving',
        keep: 'Keep editing',
      });
    });

    it('share the paginator texts with the CRUD page', () => {
      const same: texts.FmcCrudPaginatorTexts = texts.FMC_PAGINATOR_TEXTS_EN;
      expect(texts.FMC_CRUD_TEXTS_EN.paginator).toEqual(same);
    });
  });

  it('merges the partial texts of the double key over the base it is given', () => {
    const base = { ...texts.FMC_MFA_TEXTS_EN, verifyTitle: 'Verifica in due passaggi' };
    expect(mfa.fmcMfaTexts({ cancel: 'Annulla' }, base)).toEqual({ ...base, cancel: 'Annulla' });
    expect(mfa.fmcMfaTexts(null)).toEqual(texts.FMC_MFA_TEXTS_EN);
    expect(mfa.fmcMfaTexts({ cancel: 'Annulla' }).verifyTitle).toBe('Two-step verification');
  });
});
