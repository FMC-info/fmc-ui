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

// The grid of the metadata form shares the rules of the public one, in form.css (U37)
const gridCss = readFileSync('projects/fmc-ui/styles/form.css', 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const gridRule = (selector: string) =>
  [...gridCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .find((m) => m[1].includes(selector))?.[2]
    .replace(/\s+/g, ' ')
    .trim();

describe('meta-form.css', () => {
  it('has a grid of twelve columns where a cell takes --fmc-span columns', () => {
    expect(gridRule('.fmc-meta-grid')).toContain(
      'grid-template-columns: repeat(12, minmax(0, 1fr))',
    );
    expect(gridRule('.fmc-meta-cell')).toContain('grid-column: span var(--fmc-span, 6)');
  });

  it('puts every cell on one column on the phone, and lets it shrink (no horizontal scroll at 390 px)', () => {
    expect(gridCss).toMatch(
      /@container fmc-grid \(max-width: 40rem\)\s*\{\s*:where\(\.fmc-col, \.fmc-meta-cell\)\s*\{\s*grid-column: 1 \/ -1;/,
    );
    // min-width: 0 sulla cella e sulla griglia: un campo largo non allarga la pagina
    expect(gridRule('.fmc-meta-cell')).toContain('min-width: 0');
    expect(gridRule('.fmc-meta-grid')).toContain('min-width: 0');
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

  it('leaves the bar of the buttons to buttons.css, with the rows at 44 px', () => {
    expect(rule('.fmc-meta-actions')).toBeUndefined();
    // With the variable DaisyUI reads for the size
    expect(rule('.fmc-meta-row-remove')?.body).toBe('--size: 2.75rem;');
  });
});
