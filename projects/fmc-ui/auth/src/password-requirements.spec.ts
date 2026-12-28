import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { inputBinding, type Binding, type Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FMC_AUTH_TEXTS } from '@fmc/ui/texts';
import type { FmcServerPasswordRule } from '@fmc/ui/auth-session';
import { FmcForcedPasswordChange } from './forced-password-change';
import { fmcLoginField } from './login-field';
import { FmcPasswordChecklist } from './password-checklist';
import { fmcPasswordRequirements } from './password-requirements';
import { fmcPasswordRules, type FmcPasswordRule } from './password-rules';
import { MARKED_AUTH_TEXTS, textOutsideMarks } from './test-texts';

const URL_CONFIG = 'api/auth/config/';

// As fmc-django 0.9.0 sends them; the texts are marked, they are data of the server
const SIMILARITY: FmcServerPasswordRule = { rule: 'similarity', text: '«similar»' };
const LENGTH: FmcServerPasswordRule = { rule: 'minlength', value: 15, text: '«at least 15»' };
const COMMON: FmcServerPasswordRule = { rule: 'common', text: '«common»' };
const NUMERIC: FmcServerPasswordRule = { rule: 'numeric', text: '«numeric»' };
const COMPOSITION: FmcServerPasswordRule[] = [
  { rule: 'uppercase', text: '«uppercase»' },
  { rule: 'lowercase', text: '«lowercase»' },
  { rule: 'digit', value: 2, text: '«two digits»' },
  { rule: 'special', text: '«special»' },
];

describe('the password requirements of the backend', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: FMC_AUTH_TEXTS, useValue: MARKED_AUTH_TEXTS },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve));
  const read = () => TestBed.runInInjectionContext(() => fmcPasswordRequirements());

  async function answer(password_rules?: unknown): Promise<void> {
    http.expectOne(URL_CONFIG).flush({ login_field: 'username', password_rules });
    await settle();
  }

  async function requirements(password_rules: unknown): Promise<readonly FmcPasswordRule[]> {
    const rules = read();
    await answer(password_rules);
    return rules();
  }

  it('is empty until the answer arrives', async () => {
    const rules = read();
    expect(rules()).toEqual([]);
    await answer([LENGTH]);
    expect(rules()).toHaveLength(1);
  });

  it('takes the minimum and the text of the server, counted as the server counts', async () => {
    const [length] = await requirements([LENGTH]);
    expect(length).toMatchObject({ key: 'minlength', min: 15, label: '«at least 15»' });
    expect(length.unchecked).toBeUndefined();
    expect(length.test('a'.repeat(14))).toBe(false);
    expect(length.test('a'.repeat(15))).toBe(true);
    // One character each, two UTF-16 units each
    expect(length.test('😀'.repeat(14))).toBe(false);
  });

  it('ticks the composition rules when the server has them, with its counts', async () => {
    const rules = await requirements([LENGTH, ...COMPOSITION]);
    expect(rules.map((r) => r.key)).toEqual([
      'minlength',
      'uppercase',
      'lowercase',
      'digit',
      'special',
    ]);
    const met = (value: string) => rules.map((r) => r.test(value));
    expect(met('Ab1')).toEqual([false, true, true, false, false]);
    expect(met('Ab12!Ab12!Ab12!')).toEqual([true, true, true, true, true]);
  });

  it('has no composition rule when the server has none', async () => {
    const rules = await requirements([SIMILARITY, LENGTH, COMMON, NUMERIC]);
    // The ones to tick first, the others after them in the order of the server
    expect(rules.map((r) => r.key)).toEqual(['minlength', 'similarity', 'common', 'numeric']);
    expect(rules.map((r) => !!r.unchecked)).toEqual([false, true, true, true]);
    // D23: a rule the browser cannot judge never fails
    expect(rules.slice(1).every((r) => r.test('') && r.test('123'))).toBe(true);
  });

  it('keeps the text of a rule it does not know, and drops what has nothing to say', async () => {
    const rules = await requirements([
      { rule: 'text', text: '«no spaces»' },
      { rule: 'text', text: '«another one»' },
      { rule: 'brand_new', text: '«new»' },
      { rule: 'text', text: '' },
      { rule: 'minlength', text: '' },
      { text: '«no rule»' },
      null,
    ]);
    expect(rules.map((r) => r.label)).toEqual(['«no spaces»', '«another one»', '«new»']);
    expect(rules.every((r) => r.unchecked)).toBe(true);
  });

  it('is empty with a backend that does not say them (0.8.x)', async () => {
    expect(await requirements(undefined)).toEqual([]);
    // The configuration is good: it is not read again
    read();
    await settle();
    http.expectNone(URL_CONFIG);
  });

  it('is empty after a network error, and reads again at the next call', async () => {
    const first = read();
    http.expectOne(URL_CONFIG).error(new ProgressEvent('error'));
    await settle();
    expect(first()).toEqual([]);
    expect(await requirements([LENGTH])).toHaveLength(1);
  });

  it('is read with one request, shared with the login field', async () => {
    const login = TestBed.runInInjectionContext(() => fmcLoginField());
    const first = read();
    const second = read();
    await answer([LENGTH]);
    expect(login()?.field).toBe('username');
    expect(first()).toHaveLength(1);
    expect(second()).toHaveLength(1);
    read();
    await settle();
    http.expectNone(URL_CONFIG);
  });

  describe('on screen', () => {
    async function mount<T>(type: Type<T>, bindings: Binding[] = []): Promise<ComponentFixture<T>> {
      const fixture = TestBed.createComponent(type, { bindings });
      await fixture.whenStable();
      return fixture;
    }

    async function show(fixture: ComponentFixture<unknown>): Promise<HTMLElement> {
      await settle();
      await fixture.whenStable();
      return fixture.nativeElement as HTMLElement;
    }

    const items = (host: HTMLElement) => Array.from(host.querySelectorAll('li'));

    it('lists them in the checklist that is given no rules', async () => {
      const fixture = await mount(FmcPasswordChecklist, [
        inputBinding('value', () => 'a'.repeat(15)),
      ]);
      await answer([SIMILARITY, LENGTH]);
      const host = await show(fixture);
      const [length, similar] = items(host);
      expect(length.textContent).toContain('«at least 15»');
      expect(length.querySelector('.sr-only')!.textContent).toBe('«ruleMet»');
      expect(length.querySelector('i')!.classList).toContain('bi-check-circle-fill');
      // No green, no red: a note with its own icon and the words that say why
      expect(similar.textContent).toContain('«similar»');
      expect(similar.querySelector('.sr-only')!.textContent).toBe('«ruleUnchecked»');
      expect(similar.querySelector('i')!.classList).toContain('bi-info-circle');
      expect(similar.querySelector('i')!.classList).not.toContain('bi-circle');
      expect(similar.classList).not.toContain('fmc-checklist-met');
      expect(textOutsideMarks(host)).toEqual([]);
    });

    it('draws no list, never a guess, with an old backend or a failed read', async () => {
      const old = await mount(FmcPasswordChecklist);
      await answer(undefined);
      expect((await show(old)).querySelector('ul')).toBeNull();

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
      });
      http = TestBed.inject(HttpTestingController);
      const failed = await mount(FmcForcedPasswordChange);
      http.expectOne(URL_CONFIG).flush({}, { status: 500, statusText: 'Server Error' });
      const host = await show(failed);
      expect(host.querySelector('form')).not.toBeNull();
      expect(host.querySelector('ul')).toBeNull();
    });

    it('lists them in the forced change, with one request for the two', async () => {
      const page = await mount(FmcForcedPasswordChange);
      const alone = await mount(FmcPasswordChecklist);
      await answer([LENGTH, COMMON]);
      expect(items(await show(page))).toHaveLength(2);
      expect(items(await show(alone))).toHaveLength(2);
    });

    it('asks nothing when the project gives its own rules', async () => {
      const own = [inputBinding('rules', () => fmcPasswordRules({ minLength: 4 }))];
      const checklist = await mount(FmcPasswordChecklist, own);
      const page = await mount(FmcForcedPasswordChange, own);
      expect(items(await show(checklist))).toHaveLength(5);
      expect(items(await show(page))).toHaveLength(5);
      http.expectNone(URL_CONFIG);
    });
  });
});
