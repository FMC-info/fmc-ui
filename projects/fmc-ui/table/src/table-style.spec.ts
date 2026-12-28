/// <reference types="node" />
import { readFileSync } from 'node:fs';

// Lo stile non gira in jsdom: si controlla il foglio, senza i commenti (che parlano di ciò che
// il foglio non fa)
const raw = readFileSync('projects/fmc-ui/styles/table.css', 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

// Le regole più interne (senza graffe dentro), con il selettore e il corpo; le parentesi di
// `:where(...)` e gli attributi non hanno graffe, quindi la regex non si confonde con @layer e @media
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1].replace(/\s+/g, ' ').trim(),
  body: m[2].replace(/\s+/g, ' ').trim(),
}));

const rule = (selector: string) => rules.find((r) => r.selector.includes(selector));

describe('table.css', () => {
  it('has rules to check', () => {
    expect(rules.length).toBeGreaterThan(40);
  });

  describe('UI65: the disabled button never gets the pointer back', () => {
    it('has no pointer-events at all, so none on :disabled, [disabled] or .btn-disabled', () => {
      expect(css).not.toMatch(/pointer-events/);
      expect(css).not.toMatch(/pointer-events-auto/);
    });

    it('does not style the disabled button at all: the container carries the cursor and the tip', () => {
      expect(rules.filter((r) => /:disabled|\[disabled\]|btn-disabled/.test(r.selector))).toEqual(
        [],
      );
      expect(rule('.fmc-disabled-reason.tooltip)')?.body).toContain('cursor: not-allowed');
    });

    it('limits the tip to 9rem and opens it with the focus of the container', () => {
      const width = rules.find(
        (r) =>
          r.selector.includes('.fmc-disabled-reason.tooltip[data-tip]') &&
          r.body.includes('max-width'),
      );
      expect(width?.body).toContain('max-width: 9rem');
      expect(width?.selector).toContain('::before');
      const open = rules.filter(
        (r) =>
          r.selector.includes(".tooltip[data-tip]:not([data-tip='']):focus") &&
          r.body.includes('--tt-pos'),
      );
      expect(open.length).toBe(1);
      expect(open[0].selector).toContain('::before');
      expect(open[0].selector).toContain('::after');
      expect(open[0].body).toContain('opacity: 1');
    });

    it('draws the reason shown as text with the secondary colour of the site', () => {
      expect(rule('.fmc-disabled-reason:not(.tooltip)')?.body).toContain('var(--brand-text-muted)');
    });
  });

  describe('house rules', () => {
    it('has no !important', () => {
      expect(css).not.toMatch(/!important/);
    });

    it('has no colour written by hand: only brand tokens, currentColor and keywords', () => {
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css).not.toMatch(/\b(rgb|rgba|hsl|hsla|oklch|oklab)\(/);
    });

    it('reads the colours only from the tokens the README lists', () => {
      const allowed = new Set([
        '--brand-bg',
        '--brand-surface',
        '--brand-border',
        '--brand-text',
        '--brand-text-muted',
        '--brand-primary',
        '--brand-primary-soft',
        '--brand-success-bg',
        '--brand-success-text',
        '--brand-info-bg',
        '--brand-info-text',
        '--brand-warning-bg',
        '--brand-warning-text',
        '--brand-error-bg',
        '--brand-error-text',
        '--brand-font-mono',
      ]);
      const used = new Set([...css.matchAll(/var\((--brand-[a-z-]+)/g)].map((m) => m[1]));
      expect([...used].filter((token) => !allowed.has(token))).toEqual([]);
      expect(used.size).toBeGreaterThan(10);
    });

    it('gives every class a fmc- prefix, except the DaisyUI one it adds a state to', () => {
      // The file name of an @import is not a class
      const own = css.replace(/@import [^;]+;/g, '');
      const classes = new Set([...own.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
      expect([...classes].filter((name) => !name.startsWith('fmc-') && name !== 'tooltip')).toEqual(
        [],
      );
    });

    it('defines every fmc- class the component writes, and no one is missing', () => {
      const sources = ['data-table.html', 'data-table.ts']
        .map((file) => readFileSync(`projects/fmc-ui/table/src/${file}`, 'utf8'))
        .join('\n')
        // Senza i commenti: citano nomi di file e di classi che non sono nel codice
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/<!--[\s\S]*?-->/g, '');
      const used = new Set(
        [...sources.matchAll(/\bfmc-[a-z]+(?:-[a-z]+)*/g)]
          .map((m) => m[0])
          // Selettori di elementi, attributi e nomi di token del pacchetto: non sono classi di stile
          .filter(
            (name) =>
              !['fmc-data-table', 'fmc-table-texts', 'fmc-table-formats', 'fmc-no-toggle'].includes(
                name,
              ),
          )
          // Prefissi dei nomi dei campi `fmc-table-<n>` (id generati) e dei file
          .filter((name) => !/^fmc-table-\d/.test(name)),
      );
      const missing = [...used].filter((name) => !css.includes(name));
      expect(missing).toEqual([]);
      expect(used.size).toBeGreaterThan(25);
    });
  });

  describe('the single twin scroll bar', () => {
    it('hides the bar of the scrolling container, which is the one that scrolls', () => {
      const scroll = rules.find((r) => r.selector === ':where(.fmc-table-scroll)');
      expect(scroll?.body).toContain('overflow-x: auto');
      expect(scroll?.body).toContain('scrollbar-width: none');
      expect(rule('.fmc-table-scroll)::-webkit-scrollbar')?.body).toContain('display: none');
    });

    it('keeps the twin stuck to the bottom of the screen, with its bar visible', () => {
      const proxy = rules.find((r) => r.selector === ':where(.fmc-table-proxy)');
      expect(proxy?.body).toContain('position: sticky');
      expect(proxy?.body).toContain('bottom: 0');
      expect(proxy?.body).toContain('overflow-x: auto');
      expect(proxy?.body).toContain('scrollbar-width: auto');
    });

    it('leaves overflow off the box that holds both, or sticky would stick to the table', () => {
      const wrap = rules.find((r) => r.selector === ':where(.fmc-table-wrap)');
      expect(wrap?.body).not.toMatch(/overflow/);
    });

    it('shows the focus of the region that scrolls from the keyboard', () => {
      expect(rule('.fmc-table-scroll:focus-visible')?.body).toContain('outline');
    });
  });

  describe('a table written inside a detail row', () => {
    // A descendant `thead`, `tr` or `td` would restyle it: its head hidden in the cards, its cells
    // turned into cards, its colours taken. Only rules on a row the table marks may go down freely.
    it('is not reached by the rules of the outer table: only its own head, rows and cells', () => {
      const loose = rules
        .map((r) => r.selector)
        .filter((s) => /\.fmc-table(-cards)? +(:is\()?(thead|tbody|tr|th|td)\b/.test(s))
        .filter((s) => !/(tbody|tr)\.fmc-/.test(s));
      expect(loose).toEqual([]);
    });
  });

  describe('X03: 44 px targets on touch screens', () => {
    const touch = css.slice(
      css.indexOf('@media (pointer: coarse)'),
      css.indexOf('@layer utilities'),
    );

    it('keeps the targets of two buttons of a row apart: 32 px and 12 between them', () => {
      expect(rule(':where(.fmc-row-actions)')?.body).toBe('gap: 0.125rem;');
      expect(touch).toMatch(/:where\(\.fmc-row-actions\)\s*\{\s*gap: 0\.75rem;/);
    });

    it('takes the tap of a badge mark with a bubble up to 44 px, without moving anything', () => {
      expect(touch).toMatch(
        /:where\(\.fmc-badge-note\[tabindex\]\)\s*\{\s*position: relative;\s*\}/,
      );
      expect(touch).toMatch(
        /:where\(\.fmc-badge-note\[tabindex\]\)::after\s*\{[^}]*position: absolute;[^}]*width: max\(100%, 2\.75rem\);[^}]*height: max\(100%, 2\.75rem\);/,
      );
      expect(rule(':where(.fmc-badge-note)')?.body).not.toContain('position');
    });

    it('makes the button that sorts 44 px tall itself, not only its pseudo-element', () => {
      expect(touch).toMatch(/:where\(\.fmc-table-sort\)\s*\{\s*min-height: 2\.75rem;/);
      // Without touch the button stays as tall as its text
      expect(rule(':where(.fmc-table-sort)')?.body).not.toContain('height');
    });
  });

  describe('cards on the phone', () => {
    it('shows the label of each cell from data-label, under the small-screen breakpoint only', () => {
      const media = css.slice(css.indexOf('@media (max-width: 639.98px)'));
      expect(media).toContain('content: attr(data-label)');
      expect(css.indexOf('attr(data-label)')).toBeGreaterThan(
        css.indexOf('@media (max-width: 639.98px)'),
      );
    });

    it('hides the header of the cards for good: out of the Tab and of the accessibility tree', () => {
      const head = rule(':where(.fmc-table-cards > thead)');
      expect(head?.body).toContain('visibility: hidden');
      // dentro la media query dei 640 px: sul desktop l'intestazione resta
      expect(css.indexOf(':where(.fmc-table-cards > thead)')).toBeGreaterThan(
        css.indexOf('@media (max-width: 639.98px)'),
      );
    });

    it('does not make the table scroll when it turns into cards', () => {
      expect(rule(':where(.fmc-table-cards)')?.body).toContain('min-width: 0');
    });
  });

  describe('DaisyUI variables and layers (S05)', () => {
    it('colours the badges and the buttons through the variables DaisyUI reads', () => {
      expect(rule(':where(.fmc-badge-success)')?.body).toContain(
        '--badge-color: var(--brand-success-bg)',
      );
      expect(rule(':where(.fmc-badge-success)')?.body).toContain(
        '--badge-fg: var(--brand-success-text)',
      );
      expect(rule(':where(.fmc-row-action-error)')?.body).toContain(
        '--btn-rest-fg: var(--brand-error-text)',
      );
    });

    it('writes the properties DaisyUI already sets in the utilities layer, the new classes in components', () => {
      const components = css.slice(
        css.indexOf('@layer components'),
        css.indexOf('@layer utilities'),
      );
      const utilities = css.slice(css.indexOf('@layer utilities'));
      expect(components).toContain('.fmc-table-proxy');
      expect(components).not.toContain('--badge-color');
      expect(utilities).toContain('--badge-color');
      expect(utilities).toContain('max-width: 9rem');
    });

    it('keeps the selected row after the hover, so it is not lost under the pointer', () => {
      const hover = css.indexOf('tr.fmc-table-row:hover');
      const selected = css.indexOf('tr.fmc-row-selected');
      expect(hover).toBeGreaterThan(-1);
      expect(selected).toBeGreaterThan(hover);
    });
  });
});
