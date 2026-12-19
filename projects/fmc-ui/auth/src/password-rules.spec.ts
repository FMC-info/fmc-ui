import { FormControl } from '@angular/forms';
import {
  fmcPasswordRules,
  fmcPasswordRulesValidator,
  type FmcPasswordRule,
} from './password-rules';

const GOOD = 'Abcdefghij1!';

function rule(rules: readonly FmcPasswordRule[], key: string): FmcPasswordRule {
  const found = rules.find((r) => r.key === key);
  if (!found) throw new Error(`rule not found: ${key}`);
  return found;
}

describe('fmcPasswordRules', () => {
  it('has the five default rules, in this order', () => {
    expect(fmcPasswordRules().map((r) => r.key)).toEqual([
      'minlength',
      'uppercase',
      'lowercase',
      'digit',
      'special',
    ]);
  });

  it('accepts a password that meets all of them and refuses an empty one', () => {
    const rules = fmcPasswordRules();
    expect(rules.every((r) => r.test(GOOD))).toBe(true);
    expect(rules.some((r) => r.test(''))).toBe(false);
  });

  it('asks for 12 characters by default and counts the limit itself', () => {
    const minlength = rule(fmcPasswordRules(), 'minlength');
    expect(minlength.test('a'.repeat(11))).toBe(false);
    expect(minlength.test('a'.repeat(12))).toBe(true);
  });

  it('takes the minimum length from the options', () => {
    const minlength = rule(fmcPasswordRules({ minLength: 8 }), 'minlength');
    expect(minlength.test('a'.repeat(7))).toBe(false);
    expect(minlength.test('a'.repeat(8))).toBe(true);
  });

  it('leaves out the rules that are turned off', () => {
    const rules = fmcPasswordRules({ uppercase: false, lowercase: false, digit: false });
    expect(rules.map((r) => r.key)).toEqual(['minlength', 'special']);
    expect(fmcPasswordRules({ special: false }).map((r) => r.key)).not.toContain('special');
  });

  it('counts accented letters as upper and lower case, like fmc-django', () => {
    const rules = fmcPasswordRules();
    expect(rule(rules, 'uppercase').test('È')).toBe(true);
    expect(rule(rules, 'lowercase').test('è')).toBe(true);
    expect(rule(rules, 'lowercase').test('ß')).toBe(true);
    expect(rule(rules, 'uppercase').test('è')).toBe(false);
    expect(rule(rules, 'lowercase').test('È')).toBe(false);
    expect(rule(rules, 'uppercase').test('1!')).toBe(false);
  });

  it('counts digits of other alphabets as digits, like fmc-django', () => {
    const digit = rule(fmcPasswordRules(), 'digit');
    expect(digit.test('7')).toBe(true);
    expect(digit.test('٣')).toBe(true);
    expect(digit.test('abc')).toBe(false);
  });

  it('accepts exactly the special characters of fmc-django', () => {
    const special = rule(fmcPasswordRules(), 'special');
    for (const char of '!@#$%^&*(),.?":{}|<>') {
      expect(special.test(`a${char}b`), `special ${char}`).toBe(true);
    }
    // Non sono speciali per il backend: trattino, trattino basso, spazio, apice, parentesi quadre
    for (const char of "-_ '[]+=/\\~`;€") {
      expect(special.test(`a${char}b`), `not special ${char}`).toBe(false);
    }
  });

  it('is pure: the same value always gets the same answer', () => {
    const rules = fmcPasswordRules();
    const first = rules.map((r) => r.test(GOOD));
    expect(rules.map((r) => r.test(GOOD))).toEqual(first);
    expect(rules.map((r) => r.test(GOOD))).toEqual([true, true, true, true, true]);
  });
});

describe('fmcPasswordRulesValidator', () => {
  const validator = fmcPasswordRulesValidator(fmcPasswordRules());

  it('says nothing about an empty or missing value (the required validator does)', () => {
    expect(validator(new FormControl(''))).toBeNull();
    expect(validator(new FormControl(null))).toBeNull();
  });

  it('is null when every rule is met', () => {
    expect(validator(new FormControl(GOOD))).toBeNull();
  });

  it('lists the keys of the rules that are not met under passwordRules', () => {
    expect(validator(new FormControl('abc'))).toEqual({
      passwordRules: ['minlength', 'uppercase', 'digit', 'special'],
    });
    expect(validator(new FormControl('Abcdefghijkl1'))).toEqual({ passwordRules: ['special'] });
  });

  it('uses the rules it was given, including those of the project', () => {
    const custom: FmcPasswordRule = { key: 'no-spaces', test: (v) => !v.includes(' ') };
    const own = fmcPasswordRulesValidator([...fmcPasswordRules({ minLength: 4 }), custom]);
    expect(own(new FormControl('Ab1! xx'))).toEqual({ passwordRules: ['no-spaces'] });
    expect(own(new FormControl('Ab1!'))).toBeNull();
  });
});
