/// <reference types="node" />
import { readFileSync } from 'node:fs';

// The style does not run in jsdom: the sheet is checked, without its comments
const css = readFileSync('projects/fmc-ui/styles/form.css', 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

// Innermost rules only, so a rule inside @layer, @media or @container is found by its selector
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1].replace(/\s+/g, ' ').trim(),
  body: m[2].replace(/\s+/g, ' ').trim(),
}));
const rule = (selector: string) => rules.find((r) => r.selector === selector);
const position = (selector: string) => rules.findIndex((r) => r.selector === selector);

/** The text of an at-rule, braces balanced. */
function atRule(start: string): string {
  const from = css.indexOf(start);
  if (from < 0) return '';
  let depth = 0;
  for (let i = css.indexOf('{', from); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(from, i + 1);
  }
  return '';
}

describe('form.css', () => {
  describe('the calendar with the time, in a panel that scrolls', () => {
    it('keeps the time and the buttons together, so the buttons never cover the time', () => {
      expect(rule(':where(.fmc-calendar-end:has(.fmc-time-spinners))')?.body).toContain(
        'position: sticky',
      );
      expect(css).not.toMatch(/\.fmc-calendar-foot\)\s*\{[^}]*position:\s*sticky/);
      // Not on a low screen, where the block would hide the days
      expect(atRule('@media (min-height: 40rem)')).toContain('.fmc-calendar-end');
    });
  });

  describe('the cells of the grids', () => {
    it('of days, months and years take the pointer and the hover', () => {
      for (const cell of ['td[data-date]', 'td[data-month]', 'td[data-year]']) {
        const pointer = rules.find(
          (r) => r.selector.includes(cell) && r.body === 'cursor: pointer;',
        );
        expect(pointer, cell).toBeDefined();
        expect(css).toContain(`${cell}:not([aria-disabled='true']):hover > .fmc-calendar-day`);
      }
    });
  });

  describe('U34: a field in error', () => {
    const INPUT = ":where(.fmc-input[aria-invalid='true'])";
    const ADDON = ":where(.fmc-input-group .fmc-input[aria-invalid='true'] + .fmc-input-addon)";
    const FILE = ":where(.fmc-file-input[aria-invalid='true'] + .fmc-file-button)";
    const BOX = ":where(.fmc-checkbox[aria-invalid='true'])";

    it('colours the label, not the asterisk', () => {
      expect(rule(':where(.fmc-field-invalid .fmc-field-label)')?.body).toBe(
        'color: var(--brand-field-error);',
      );
      expect(rule(':where(.fmc-field-required)')?.body).toContain('--brand-field-required');
    });

    it('has a 2 px border that takes the space from the padding, so nothing moves', () => {
      expect(rule(INPUT)?.body).toContain('border-width: 2px');
      expect(rule(INPUT)?.body).toContain('padding: calc(0.5rem - 1px) calc(0.75rem - 1px)');
      expect(rule(FILE)?.body).toContain('border-width: 2px');
      expect(rule(FILE)?.body).toContain('padding: calc(0.5rem - 1px) calc(1rem - 1px)');
      // The attached button closes the outline: the side shared with the input stays without
      expect(rule(ADDON)?.body).toContain('border-width: 2px');
      expect(rule(ADDON)?.body).toContain('border-inline-start-width: 0');
      expect(rule(ADDON)?.body).toContain('padding-inline-end: calc(0.75rem - 1px)');
      for (const selector of [INPUT, ADDON, FILE]) {
        expect(rule(selector)?.body, selector).toContain('border-color: var(--brand-field-error)');
      }
    });

    it('wins over the rules of focus, read-only and of the attached button', () => {
      expect(position(INPUT)).toBeGreaterThan(
        position(':where(.fmc-input:read-only:not(:disabled, select, button))'),
      );
      expect(position(INPUT)).toBeGreaterThan(
        position(':where(.fmc-input:focus-visible, .fmc-checkbox:focus-visible)'),
      );
      expect(position(ADDON)).toBeGreaterThan(position(':where(.fmc-input-addon)'));
      expect(position(FILE)).toBeGreaterThan(
        position(':where(.fmc-file-input:focus-visible + .fmc-file-button)'),
      );
      // The focus ring is a shadow: the rules of the error leave it alone
      for (const selector of [INPUT, ADDON, FILE, BOX]) {
        expect(rule(selector)?.body, selector).not.toContain('box-shadow');
      }
    });

    it('draws the box of a checkbox with an outline, outside the ring when focused', () => {
      expect(rule(BOX)?.body).toContain('outline: 2px solid var(--brand-field-error)');
      expect(rule(":where(.fmc-checkbox[aria-invalid='true']:focus-visible)")?.body).toContain(
        'outline-offset: 3px',
      );
      // Forced colours drop the ring, and the outline of the error is always there
      expect(css).toMatch(
        /forced-colors: active\)\s*\{\s*:where\(\.fmc-checkbox\[aria-invalid='true'\]:focus-visible\)\s*\{\s*outline-color: Highlight;/,
      );
    });
  });

  describe('U31: the date field', () => {
    it('keeps the room of the calendar button also in error', () => {
      const room = ':where(.fmc-date > .fmc-input)';
      const wrong = ":where(.fmc-date > .fmc-input[aria-invalid='true'])";
      // After the padding of the error, which would take the room back
      expect(position(room)).toBeGreaterThan(position(":where(.fmc-input[aria-invalid='true'])"));
      expect(rule(room)?.body).toContain('padding-inline-end: 2.75rem');
      expect(rule(wrong)?.body).toContain('padding-inline-end: calc(2.75rem - 1px)');
      expect(rule(':where(.fmc-date-button)')?.body).toContain('width: 2.75rem');
    });
  });

  describe('U37: the grid of twelve columns', () => {
    const COL = ':where(.fmc-col, .fmc-meta-cell)';
    const AMOUNT = ':where(.fmc-col-amount)';

    it('is a named container, so a narrow container gives one column', () => {
      const grid = rule(':where(.fmc-grid, .fmc-meta-grid)')?.body;
      expect(grid).toContain('grid-template-columns: repeat(12, minmax(0, 1fr))');
      expect(grid).toContain('container: fmc-grid / inline-size');
      expect(grid).toContain('gap: 1rem 1.125rem');
      expect(grid).toContain('min-width: 0');
      expect(rule(COL)?.body).toContain('grid-column: span var(--fmc-span, 6)');
      expect(rule(COL)?.body).toContain('min-width: 0');
      const narrow = atRule('@container fmc-grid (max-width: 40rem)');
      expect(narrow).toContain(COL);
      expect(narrow).toContain('grid-column: 1 / -1');
      // After the amount rule, or an amount would keep its columns on a phone
      expect(css.indexOf('@container fmc-grid (max-width: 40rem)')).toBeGreaterThan(
        css.indexOf(AMOUNT),
      );
    });

    it('gives an amount three columns at least, and a minimum width where there is no grid', () => {
      expect(rule(AMOUNT)?.body).toContain('grid-column: span max(3, var(--fmc-span, 6))');
      expect(rule(AMOUNT)?.body).toContain('min-width: min(100%, 9rem)');
      expect(position(AMOUNT)).toBeGreaterThan(position(COL));
    });

    it('has three columns wide enough for that minimum down to the one column threshold', () => {
      const [, gap] = rule(':where(.fmc-grid, .fmc-meta-grid)')!.body.match(
        /gap: [\d.]+rem ([\d.]+)rem/,
      )!;
      // In rem: three of the twelve columns of a 40rem container, with the two gaps inside them
      const three = ((40 - 11 * Number(gap)) / 12) * 3 + 2 * Number(gap);
      expect(three).toBeGreaterThanOrEqual(9);
    });

    it('lets an amount take two columns where two are 9rem', () => {
      const wide = atRule('@container fmc-grid (width >= 60rem)');
      expect(wide).toContain(AMOUNT);
      expect(wide).toContain('grid-column: span max(2, var(--fmc-span, 6))');
      expect(css.indexOf(wide)).toBeGreaterThan(css.indexOf(AMOUNT));
      const [, gap] = rule(':where(.fmc-grid, .fmc-meta-grid)')!.body.match(
        /gap: [\d.]+rem ([\d.]+)rem/,
      )!;
      const two = ((60 - 11 * Number(gap)) / 12) * 2 + Number(gap);
      expect(two).toBeGreaterThanOrEqual(9);
    });

    it('has a cell for the button of a row: one column, the button in the middle', () => {
      const ACTION = ':where(.fmc-col-action)';
      expect(rule(ACTION)?.body).toContain('grid-column: span var(--fmc-span, 1)');
      expect(rule(ACTION)?.body).toContain('justify-items: center');
      expect(rule(ACTION)?.body).toContain('align-items: center');
      expect(position(ACTION)).toBeGreaterThan(position(COL));
      // Under a label line, as the checkbox, where the fields of the row show their labels
      const beside = atRule('@container fmc-grid (width > 40rem)');
      expect(beside).toContain(':has(.fmc-field-label:not(.fmc-field-label-hidden))');
      expect(beside).toContain('> .fmc-col-action');
    });

    it('makes the button of a row 44 px on touch screens, over `btn-sm`', () => {
      // In the utilities, the layer of DaisyUI: in components `btn-sm` would win
      const utilities = atRule('@layer utilities');
      expect(utilities).toMatch(
        /@media \(pointer: coarse\)\s*\{\s*:where\(\.fmc-col-action > \.btn\)\s*\{\s*--size: 2\.75rem;/,
      );
    });
  });

  describe('U36: the box of the amount field', () => {
    const utilities = () => atRule('@layer utilities');

    it('is in the layer of DaisyUI, so that `input` and `label` do not redraw it', () => {
      expect(utilities()).toContain(':where(.fmc-amount)');
      expect(utilities()).toContain(':where(.fmc-amount > .fmc-amount-suffix)');
      expect(rule(':where(.fmc-amount)')?.body).toContain('width: 100%');
      expect(rule(':where(.fmc-amount)')?.body).toContain('var(--brand-field-border)');
    });

    it('draws focus, error, read-only and disabled on the box', () => {
      expect(rule(':where(.fmc-amount:focus-within)')?.body).toContain('var(--brand-field-ring)');
      const wrong = rule(":where(.fmc-amount:has(> .fmc-amount-input[aria-invalid='true']))");
      expect(wrong?.body).toContain('border-width: 2px');
      expect(wrong?.body).toContain('var(--brand-field-error)');
      expect(
        rule(':where(.fmc-amount:has(> .fmc-amount-input:read-only:not(:disabled)))')?.body,
      ).toContain('border-style: dashed');
      expect(rule(':where(.fmc-amount:has(> .fmc-amount-input:disabled))')?.body).toContain(
        'var(--brand-field-disabled-bg)',
      );
    });
  });

  describe('U38: a checkbox beside fields', () => {
    const wide = () => atRule('@container fmc-grid (width > 40rem)');

    it('leaves the line of a label above and centres the box on the height of a control', () => {
      expect(wide()).toContain(':where(.fmc-col-check)::before');
      expect(wide()).toContain('font-size: 0.9rem');
      expect(wide()).toContain('margin-bottom: 0.25rem');
      expect(wide()).toMatch(
        /:where\(\.fmc-col-check \.fmc-field-check\)\s*\{\s*align-items: center;\s*min-height: 2\.75rem;/,
      );
    });

    it('does nothing on one column: no rule of it outside the wide query', () => {
      expect(css.replace(wide(), '')).not.toContain('fmc-col-check');
    });
  });

  it('follows the house rules: fmc- classes, zero specificity, tokens only, no !important', () => {
    expect(css).not.toMatch(/!important/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\b(rgb|hsl)a?\(/);
    for (const r of rules) expect(r.selector, r.selector).toMatch(/^:where\(/);
    for (const match of css.replace(/@import[^;]*;/g, '').matchAll(/\.([a-z][\w-]*)/g)) {
      expect(match[1], match[1]).toMatch(/^(fmc-|bi$|btn$)/);
    }
  });
});
