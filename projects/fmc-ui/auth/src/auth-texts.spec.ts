import { TestBed } from '@angular/core/testing';
import * as auth from '@fmc/ui/auth';
import * as texts from '@fmc/ui/texts';

describe('FMC_AUTH_TEXTS', () => {
  it('defaults to the English texts', () => {
    expect(TestBed.inject(texts.FMC_AUTH_TEXTS)).toBe(texts.FMC_AUTH_TEXTS_EN);
  });

  it('has a non-empty English text for every key', () => {
    const entries = Object.entries(texts.FMC_AUTH_TEXTS_EN);
    expect(entries.length).toBeGreaterThan(20);
    for (const [key, value] of entries) {
      expect(typeof value, key).toBe('string');
      expect(value.trim().length, key).toBeGreaterThan(0);
    }
  });

  it('keeps {min} in the minimum length text, the only placeholder', () => {
    expect(texts.FMC_AUTH_TEXTS_EN.ruleMinLength).toContain('{min}');
    const others = Object.entries(texts.FMC_AUTH_TEXTS_EN).filter(
      ([key]) => key !== 'ruleMinLength',
    );
    for (const [key, value] of others) expect(value, key).not.toMatch(/\{\w+\}/);
  });

  it('is the same token and defaults when re-exported by @fmc/ui/auth', () => {
    expect(auth.FMC_AUTH_TEXTS).toBe(texts.FMC_AUTH_TEXTS);
    expect(auth.FMC_AUTH_TEXTS_EN).toBe(texts.FMC_AUTH_TEXTS_EN);
  });
});

describe('@fmc/ui/auth entry point', () => {
  it('exports the whole API by name', () => {
    for (const name of [
      'FMC_PASSWORD_CHANGE_REQUIRED',
      'isFmcPasswordChangeRequired',
      'fmcMustChangePassword',
      'fmcPasswordRules',
      'fmcPasswordRequirements',
      'FmcPasswordChecklist',
      'FmcAuthApi',
      'FmcForcedPasswordChange',
      'FMC_LOGIN_FIELD',
      'fmcLoginField',
      'fmcLoginFieldState',
      'fmcLoginFieldView',
    ]) {
      expect(auth, name).toHaveProperty(name);
    }
  });
});
