/// <reference types="node" />
import { readFileSync } from 'node:fs';

// Lo stile non gira in jsdom: si controlla il foglio. La scheda attiva della variante lift ha
// colori pieni e una barra (lo stato non è solo nel colore); il menu non cambia.
describe('tabs.css, active tab of the lift variant', () => {
  const css = readFileSync('projects/fmc-ui/styles/tabs.css', 'utf8');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].replace(/\s+/g, ' ').trim(),
    body: m[2],
  }));
  const isLiftActive = (r: { selector: string }) =>
    r.selector.includes('.fmc-tabs-lift') && r.selector.includes("aria-selected='true'");
  const liftActive = rules.filter(isLiftActive);
  const mainRule = liftActive.find((r) => r.body.includes('box-shadow'))!;

  it('has primary background, on-primary text and a 3px bar in the text colour', () => {
    expect(mainRule.body).toContain('--tab-bg: var(--brand-primary, var(--brand-bg))');
    expect(mainRule.body).toContain('color: var(--brand-on-primary, var(--brand-text))');
    expect(mainRule.body).toContain('inset 0 3px 0 var(--brand-on-primary, var(--brand-text))');
  });

  it('leaves a disabled tab out, for both ways of marking the active one', () => {
    expect(mainRule.selector).toContain(".tab[aria-current='page']:not([disabled])");
    expect(mainRule.selector).toContain(".tab[aria-selected='true']:not([disabled])");
  });

  it('comes after the hover rule, so the hovered active tab keeps its colours', () => {
    const hover = rules.findIndex((r) => r.selector.includes('.tab:hover'));
    expect(hover).toBeGreaterThan(-1);
    expect(rules.indexOf(mainRule)).toBeGreaterThan(hover);
  });

  it('keeps the active state recognisable with forced colours', () => {
    const media = css.slice(css.indexOf('@media (forced-colors: active)'));
    const body = media.slice(media.indexOf('{', media.indexOf('{') + 1) + 1, media.indexOf('}'));
    expect(body).toContain('forced-color-adjust: none');
    expect(body).toContain('background-color: Highlight');
    expect(body).toContain('color: HighlightText');
    expect(body).toContain('border-top: 3px solid HighlightText');
  });

  it('does not touch the menu variant or the other tabs', () => {
    expect(liftActive.every((r) => !r.selector.includes('fmc-tabs-menu'))).toBe(true);
    const others = rules.filter((r) => !r.selector.includes('.fmc-tabs-lift'));
    expect(others.some((r) => r.body.includes('--brand-primary'))).toBe(false);
  });
});
