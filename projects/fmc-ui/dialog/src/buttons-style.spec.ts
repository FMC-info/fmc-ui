/// <reference types="node" />
import { readFileSync } from 'node:fs';

// The style does not run in jsdom: the sheet is checked, without its comments
const css = readFileSync('projects/fmc-ui/styles/buttons.css', 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1].replace(/\s+/g, ' ').trim(),
  body: m[2].replace(/\s+/g, ' ').trim(),
}));
const rule = (selector: string) => rules.find((r) => r.selector === selector);

const BAR = ':where(.fmc-form-actions, [fmcDialogActions])';
const SIZE = ':where(.fmc-form-actions .btn, [fmcDialogActions] .btn)';

describe('buttons.css', () => {
  it('comes with tooltip.css, which every component with buttons imports', () => {
    const tooltip = readFileSync('projects/fmc-ui/styles/tooltip.css', 'utf8');
    expect(tooltip).toContain("@import './buttons.css';");
  });

  it('gives text and secondary buttons a box at rest, under the states of DaisyUI', () => {
    // The parent of `daisyui.l1.l2.l3`, where `btn-ghost` is: hover, focus and disabled win
    expect(css).toMatch(/@layer utilities\s*\{\s*@layer daisyui\.l1\.l2\s*\{/);
    expect(rule(':where(.btn-ghost, .btn-outline)')?.body).toContain('--btn-bg: color-mix(');
    expect(rule(':where(.btn-ghost)')?.body).toContain('--btn-border: var(--brand-border');
  });

  it('keeps the bar in view at the bottom, buttons to the right with one gap', () => {
    const body = rule(BAR)?.body;
    expect(body).toContain('position: sticky');
    expect(body).toContain('bottom: var(--fmc-actions-bottom, 0px)');
    expect(body).toContain('flex-wrap: wrap');
    expect(body).toContain('justify-content: flex-end');
    expect(body).toContain('gap: 0.5rem');
    // The order of the DOM is the order on screen, and of Tab
    expect(css).not.toMatch(/(^|[\s;{])order:|row-reverse|column-reverse/);
    expect(rule(':where(.fmc-action-delete)')?.body).toBe('margin-inline-end: auto;');
  });

  it('gives every button of the bar one size, 44 px on touch screens', () => {
    const sizes = rules.filter((r) => r.selector === SIZE).map((r) => r.body);
    expect(sizes).toHaveLength(2);
    expect(sizes[0]).toContain('--size: calc(var(--size-field, 0.25rem) * 8)');
    expect(sizes[1]).toBe('--size: 2.75rem;');
    expect(css).toMatch(/@media \(pointer: coarse\)/);
  });

  it('follows the house rules: zero specificity, tokens only, no !important', () => {
    expect(css).not.toMatch(/!important/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\b(rgb|hsl)a?\(/);
    for (const r of rules) expect(r.selector, r.selector).toMatch(/^:where\(/);
    for (const match of css.replace(/@layer[^{]*\{/g, '').matchAll(/\.([a-z][\w-]*)/g)) {
      expect(match[1], match[1]).toMatch(/^(fmc-|btn$|btn-)/);
    }
  });
});

describe('X03: the X of windows and toasts on touch screens', () => {
  for (const [file, close] of [
    ['projects/fmc-ui/dialog/src/dialog.ts', '.fmc-dialog .fmc-dialog-close'],
    ['projects/fmc-ui/feedback/src/toast.ts', '.fmc-toast-close'],
  ]) {
    it(`takes 44 px around ${close}, with the button as it is`, () => {
      const source = readFileSync(file, 'utf8');
      const touch = source.slice(source.indexOf('@media (pointer: coarse)'));
      expect(source).toContain('@media (pointer: coarse)');
      expect(touch).toContain(`${close}::after {`);
      expect(touch).toContain('width: max(100%, 44px)');
      expect(touch).toContain('height: max(100%, 44px)');
    });
  }
});
