/// <reference types="node" />
import { readFileSync } from 'node:fs';

// Lo stile non gira in jsdom: si controlla il foglio, senza i commenti (che parlano di ciò che
// il foglio non fa)
const raw = readFileSync('projects/fmc-ui/styles/meta-form.css', 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1].replace(/\s+/g, ' ').trim(),
  body: m[2].replace(/\s+/g, ' ').trim(),
}));
const rule = (selector: string) => rules.find((r) => r.selector.includes(selector));

describe('meta-form.css', () => {
  it('has a grid of twelve columns where a cell takes --fmc-span columns', () => {
    expect(rule('.fmc-meta-grid')?.body).toContain(
      'grid-template-columns: repeat(12, minmax(0, 1fr))',
    );
    expect(rule('.fmc-meta-cell')?.body).toContain('grid-column: span var(--fmc-span, 6)');
  });

  it('puts every cell on one column on the phone, and lets it shrink (no horizontal scroll at 390 px)', () => {
    expect(css).toMatch(
      /@media \(max-width: 40rem\)\s*\{\s*:where\(\.fmc-meta-cell\)\s*\{\s*grid-column: 1 \/ -1;/,
    );
    // min-width: 0 sulla cella e sulla griglia: un campo largo non allarga la pagina
    expect(rule('.fmc-meta-cell')?.body).toContain('min-width: 0');
    expect(rule('.fmc-meta-grid')?.body).toContain('min-width: 0');
    expect(rule('.fmc-meta-sections')?.body).toContain('min-width: 0');
  });

  it('follows the house rules: fmc- classes, zero specificity, no hard-coded colours, no !important', () => {
    expect(css).not.toMatch(/!important/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\b(rgb|hsl)a?\(/);
    expect(css).not.toMatch(/pointer-events/);
    const layered = rules.filter((r) => !r.selector.includes('@media'));
    for (const r of layered) {
      expect(r.selector, r.selector).toMatch(/^:where\(/);
    }
    for (const match of css.matchAll(/\.([a-z][\w-]*)/g)) {
      expect(match[1], match[1]).toMatch(/^(fmc-|btn$)/);
    }
  });

  it('takes the colours from the tokens of the site only', () => {
    const tokens = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    expect(tokens.has('--brand-field-text')).toBe(true);
    for (const token of tokens) expect(token, token).toMatch(/^--(brand-|fmc-span)/);
  });

  it('raises the buttons to 44 px for a coarse pointer, with the variable DaisyUI reads', () => {
    expect(css).toMatch(/@media \(pointer: coarse\)/);
    expect(rule('.fmc-meta-actions > .btn')?.body).toBe('--size: 2.75rem;');
  });
});
