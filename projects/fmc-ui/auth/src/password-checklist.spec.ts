import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FMC_AUTH_TEXTS, FMC_AUTH_TEXTS_EN } from '@fmc/ui/texts';
import { FmcPasswordChecklist } from './password-checklist';
import { fmcPasswordRules, type FmcPasswordRule } from './password-rules';
import { MARKED_AUTH_TEXTS, textOutsideMarks } from './test-texts';

describe('FmcPasswordChecklist', () => {
  let fixture: ComponentFixture<FmcPasswordChecklist>;
  let host: HTMLElement;

  // The rules of the server are in password-requirements.spec.ts
  async function render(
    value: string | null,
    rules: readonly FmcPasswordRule[] = fmcPasswordRules(),
    marked = true,
  ): Promise<void> {
    TestBed.configureTestingModule({
      providers: marked ? [{ provide: FMC_AUTH_TEXTS, useValue: MARKED_AUTH_TEXTS }] : [],
    });
    fixture = TestBed.createComponent(FmcPasswordChecklist);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('rules', rules);
    await fixture.whenStable();
    host = fixture.nativeElement as HTMLElement;
  }

  const items = (): HTMLLIElement[] => Array.from(host.querySelectorAll('li'));
  const label = (item: HTMLElement): string => {
    const copy = item.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('.sr-only').forEach((node) => node.remove());
    return copy.textContent!.replace(/\s+/g, ' ').trim();
  };
  const state = (item: HTMLElement): string =>
    item.querySelector('.sr-only')?.textContent?.trim() ?? '';

  it('lists one item per rule, in order, inside a list with an accessible name', async () => {
    await render('');
    expect(items().map(label)).toEqual([
      '«ruleMinLength 12»',
      '«ruleUppercase»',
      '«ruleLowercase»',
      '«ruleDigit»',
      '«ruleSpecial»',
    ]);
    const list = host.querySelector('ul')!;
    expect(list.getAttribute('aria-label')).toBe('«rulesLabel»');
    expect(list.querySelectorAll(':scope > li')).toHaveLength(5);
  });

  it('says in words, and not only with colour or icon, whether each rule is met', async () => {
    await render('Aa');
    expect(items().map(state)).toEqual([
      '«ruleUnmet»',
      '«ruleMet»',
      '«ruleMet»',
      '«ruleUnmet»',
      '«ruleUnmet»',
    ]);
    // The icon is decoration only
    const icons = host.querySelectorAll('li i');
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) expect(icon.getAttribute('aria-hidden')).toBe('true');
  });

  it('makes each item a polite live region read as a whole, and follows the value', async () => {
    await render('');
    expect(items()).toHaveLength(5);
    for (const li of items()) {
      expect(li.getAttribute('aria-live')).toBe('polite');
      expect(li.getAttribute('aria-atomic')).toBe('true');
    }
    fixture.componentRef.setInput('value', '1');
    await fixture.whenStable();
    expect(state(items()[3])).toBe('«ruleMet»');
    expect(state(items()[1])).toBe('«ruleUnmet»');
  });

  it('treats a null value like an empty one', async () => {
    await render(null);
    expect(items()).toHaveLength(5);
    expect(items().every((li) => state(li) === '«ruleUnmet»')).toBe(true);
  });

  it('puts the minimum length of the rules in the text', async () => {
    await render('', fmcPasswordRules({ minLength: 8 }));
    expect(label(items()[0])).toBe('«ruleMinLength 8»');
  });

  it('shows only the rules it is given', async () => {
    await render('Aa1', fmcPasswordRules({ minLength: 3, special: false }));
    expect(items().map(label)).toEqual([
      '«ruleMinLength 3»',
      '«ruleUppercase»',
      '«ruleLowercase»',
      '«ruleDigit»',
    ]);
    expect(items().every((li) => state(li) === '«ruleMet»')).toBe(true);
  });

  it('uses the label of a rule of the project instead of a text of the token', async () => {
    const own: FmcPasswordRule = {
      key: 'no-spaces',
      label: 'No spaces',
      test: (v) => !v.includes(' '),
    };
    await render('a b', [own]);
    expect(items()).toHaveLength(1);
    expect(label(items()[0])).toBe('No spaces');
    expect(state(items()[0])).toBe('«ruleUnmet»');
  });

  it('writes the default texts in English when the project gives no token', async () => {
    await render('Aa', fmcPasswordRules(), false);
    expect(label(items()[0])).toBe('At least 12 characters');
    expect(state(items()[0])).toBe(FMC_AUTH_TEXTS_EN.ruleUnmet.trim());
    expect(state(items()[1])).toBe(FMC_AUTH_TEXTS_EN.ruleMet.trim());
    expect(host.querySelector('ul')!.getAttribute('aria-label')).toBe(FMC_AUTH_TEXTS_EN.rulesLabel);
  });

  it('explains in sight the requirements only the server can check, tied to the list', async () => {
    const server: FmcPasswordRule = {
      key: 'common',
      label: 'Not common',
      test: () => true,
      unchecked: true,
    };
    await render('a', [...fmcPasswordRules({ minLength: 3 }), server]);
    const note = host.querySelector<HTMLElement>('.fmc-checklist-note')!;
    expect(note.textContent!.trim()).toBe('«uncheckedNote»');
    expect(note.classList.contains('sr-only')).toBe(false);
    expect(note.querySelector('i')!.classList.contains('bi-info-circle')).toBe(true);
    expect(note.querySelector('i')!.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('ul')!.getAttribute('aria-describedby')).toBe(note.id);
  });

  it('has no note when the browser can check every requirement', async () => {
    await render('a');
    expect(host.querySelector('.fmc-checklist-note')).toBeNull();
    expect(host.querySelector('ul')!.hasAttribute('aria-describedby')).toBe(false);
  });

  it('has no text of its own outside the tokens', async () => {
    await render('Aa1');
    expect(items()).toHaveLength(5);
    expect(textOutsideMarks(host)).toEqual([]);
  });
});
