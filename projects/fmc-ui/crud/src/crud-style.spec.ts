/// <reference types="node" />
import { readFileSync } from 'node:fs';

// Lo stile non gira in jsdom: si controlla il foglio, senza i commenti (che parlano di ciò che
// il foglio non fa)
const raw = readFileSync('projects/fmc-ui/styles/crud.css', 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1].replace(/\s+/g, ' ').trim(),
  body: m[2].replace(/\s+/g, ' ').trim(),
}));
const rule = (selector: string) => rules.find((r) => r.selector.includes(selector));

describe('crud.css', () => {
  it('has rules to check', () => {
    expect(rules.length).toBeGreaterThan(10);
  });

  it('lets the filter bar wrap, and gives each filter the whole row on the phone (no horizontal scroll at 390 px)', () => {
    expect(rule(':where(.fmc-crud-filters)')?.body).toContain('flex-wrap: wrap');
    expect(rule(':where(.fmc-crud-filters)')?.body).toContain('min-width: 0');
    expect(rule(':where(.fmc-crud-filter)')?.body).toContain('min-width: 0');
    expect(css).toMatch(
      /@media \(max-width: 40rem\)\s*\{\s*:where\(\.fmc-crud-filter\)\s*\{\s*flex-basis: 100%;\s*max-width: none;/,
    );
  });

  it('hides a closed filter bar, whatever display the bar has', () => {
    const closed = css.indexOf(':where(.fmc-crud-filters[hidden])');
    expect(rule(':where(.fmc-crud-filters[hidden])')?.body).toBe('display: none;');
    // Same specificity: the rule must come after the ones that give a display
    expect(closed).toBeGreaterThan(css.indexOf(':where(.fmc-crud-filters-grid)'));
  });

  it('gives the widths of the filters only to a wide grid, one column on a phone', () => {
    const grid = rule(':where(.fmc-crud-filters-grid)')?.body;
    expect(grid).toContain('grid-template-columns: repeat(12, minmax(0, 1fr))');
    expect(grid).toContain('container: fmc-crud-filters / inline-size');
    expect(rule(':where(.fmc-crud-filters-grid > *)')?.body).toContain('grid-column: 1 / -1');
    expect(rule(':where(.fmc-crud-filters-grid > *)')?.body).toContain('max-width: none');
    expect(rule(':where(.fmc-crud-filters-grid > .fmc-crud-filter-gap)')?.body).toBe(
      'display: none;',
    );
    const wide = css.slice(css.indexOf('@container fmc-crud-filters (width >= 56rem)'));
    expect(wide).toContain('grid-column: span var(--fmc-span, 3)');
    const before = css.slice(0, css.indexOf('@container fmc-crud-filters (width >= 56rem)'));
    expect(before).not.toContain('var(--fmc-span');
  });

  it('lets the heading and the detail shrink', () => {
    expect(rule(':where(.fmc-crud)')?.body).toContain('min-width: 0');
    expect(rule(':where(.fmc-crud-heading)')?.body).toContain('min-width: 0');
    expect(rule(':where(.fmc-crud-detail)')?.body).toContain('min(12rem, 100%)');
  });

  it('raises the buttons to 44 px for a coarse pointer, with the variable DaisyUI reads (X03)', () => {
    expect(css).toMatch(/@media \(pointer: coarse\)/);
    const touch = rules.find((r) => r.body === '--size: 2.75rem;');
    expect(touch?.selector).toContain('.fmc-crud-head .btn');
    expect(touch?.selector).toContain('.fmc-crud-reset .btn');
    expect(touch?.selector).toContain('.fmc-crud-error .btn');
    expect(touch?.selector).toContain('.fmc-crud-filters-bar .btn');
  });

  it('makes the period picker 44 px in the filter bar, as its fields, unless the site says', () => {
    // A variable and not a size on the button: it wins whatever the order of the two sheets
    expect(rule(':where(.fmc-crud-filters)')).toBeDefined();
    expect(
      rules.some(
        (r) =>
          r.selector.endsWith(':where(.fmc-crud-filters)') &&
          r.body === '--fmc-period-default: 2.75rem;',
      ),
    ).toBe(true);
    expect(css).not.toMatch(/--fmc-period-size:/);
  });

  it('keeps the room of the period picker as tall as it is in the filter bar: 44 px', () => {
    const rooms = rules
      .filter((r) => r.selector.endsWith(':where(.fmc-crud-filter-placeholder)'))
      .map((r) => r.body.match(/min-height: (.*);/)?.[1]);
    const one = 'var(--fmc-period-size, 2.75rem)';
    const touch = `max(2.75rem, ${one})`;
    expect(rooms).toEqual([one, touch, `calc(2 * ${one} + 0.5rem)`, `calc(2 * ${touch} + 0.5rem)`]);
  });

  describe('house rules', () => {
    it('has no !important, no pointer-events and no colour written by hand', () => {
      expect(css).not.toMatch(/!important/);
      expect(css).not.toMatch(/pointer-events/);
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css).not.toMatch(/\b(rgb|rgba|hsl|hsla|oklch|oklab)\(/);
    });

    it('reads the colours only from the tokens the README lists', () => {
      const allowed = new Set([
        '--brand-bg',
        '--brand-border',
        '--brand-text',
        '--brand-text-muted',
        '--brand-font-heading',
        // Not a token of the site: the columns of one filter, set by the page
        '--fmc-span',
        // Height of the buttons of the period picker (period.css), for the room kept for it
        '--fmc-period-size',
        '--fmc-period-default',
      ]);
      const used = new Set([...css.matchAll(/var\((--[a-z-]+)/g)].map((m) => m[1]));
      expect([...used].filter((token) => !allowed.has(token))).toEqual([]);
    });

    it('writes every rule at zero specificity, in the layers of the package', () => {
      expect(css.indexOf('@layer components')).toBeGreaterThan(-1);
      for (const r of rules) {
        if (r.selector.startsWith('@')) continue;
        expect(r.selector, r.selector).toMatch(/^:where\(/);
      }
    });

    it('gives every class a fmc- prefix, except the DaisyUI one it adds a size to', () => {
      const classes = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
      expect([...classes].filter((name) => !name.startsWith('fmc-') && name !== 'btn')).toEqual([]);
    });

    it('defines every fmc- class the page writes, except the one of the table sheet', () => {
      const sources = ['crud-page.html', 'crud-page.ts']
        .map((file) => readFileSync(`projects/fmc-ui/crud/src/${file}`, 'utf8'))
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/<!--[\s\S]*?-->/g, '');
      const used = new Set(
        [...sources.matchAll(/\bfmc-[a-z]+(?:-[a-z]+)*/g)]
          .map((m) => m[0])
          // Elementi, direttive, token e id generati del pacchetto: non sono classi di stile
          .filter(
            (name) =>
              ![
                'fmc-crud-page',
                'fmc-crud-texts',
                'fmc-data-table',
                'fmc-meta-form',
                'fmc-form-dialog',
                'fmc-confirm-dialog',
                'fmc-select-field',
                'fmc-date-field',
                'fmc-date-range-field',
                'fmc-text-field',
                'fmc-paginator',
                'fmc-period-picker',
                'fmc-dialog',
                'fmc-message',
                'fmc-record-stamp',
                'fmc-table-formats',
                'fmc-table-texts',
              ].includes(name),
          )
          // `fmc-crud-<n>` è l'id generato; `fmc-disabled-reason` è di table.css, `fmc-input` e
          // `fmc-field-label` di form.css; gli altri tre sono punti di aggancio senza stile (il
          // focus dopo una chiusura, i test): il loro aspetto è quello di `btn`
          .filter(
            (name) =>
              !/^fmc-crud-\d/.test(name) &&
              !['fmc-disabled-reason', 'fmc-input', 'fmc-field-label'].includes(name) &&
              !['fmc-crud-new', 'fmc-crud-reset-button', 'fmc-crud-retry'].includes(name),
          ),
      );
      expect([...used].filter((name) => !css.includes(name))).toEqual([]);
      expect(used.size).toBeGreaterThan(8);
    });
  });
});
