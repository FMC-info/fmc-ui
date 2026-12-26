/// <reference types="node" />
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FMC_TIP_OPEN_MS } from '@fmc/ui/tooltip';
import { readFileSync } from 'node:fs';
import { FmcDataTable } from './data-table';
import { fmcTableMinWidth } from './table-logic';
import { FmcCell } from './table-templates';
import type { FmcColumn, FmcTableOptions } from './table-types';

// The options of a wide table: fit, maxWidth, truncate, group, stickyActions, compactSelection

interface Row {
  id: number;
  name: string;
  net: string;
  vat: string;
  note: string;
}

const ROWS: Row[] = [
  { id: 1, name: 'Rossi', net: '1.200,00', vat: '264,00', note: 'A long note about the job' },
];

const PLAIN: FmcColumn<Row>[] = [
  { key: 'name', label: 'Name' },
  { key: 'net', label: 'Net', type: 'money', format: (value) => String(value) },
  { key: 'vat', label: 'VAT' },
  { key: 'note', label: 'Note', bold: true },
];

const NEW_CLASSES =
  /fmc-col-|fmc-cell-|fmc-table-sticky-actions|fmc-table-scrolls|fmc-table-compact-select/;

@Component({
  imports: [FmcDataTable, FmcCell],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-data-table [columns]="columns()" [rows]="rows()" [options]="options()">
      @if (custom()) {
        <ng-template fmcCell="vat" let-value="value">
          <b class="own">{{ value }}{{ extra() }}</b>
        </ng-template>
      }
    </fmc-data-table>
  `,
})
class Host {
  readonly columns = signal<FmcColumn<Row>[]>(PLAIN);
  readonly rows = signal<Row[]>(ROWS);
  readonly options = signal<FmcTableOptions<Row>>({ selectable: true, canEdit: true });
  readonly custom = signal(false);
  readonly extra = signal('');
}

describe('fmc-data-table, wide tables', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };
  const q = <E extends Element = HTMLElement>(selector: string) => el.querySelector<E>(selector)!;
  const cells = (row: 'thead' | 'tbody') => [...el.querySelectorAll<HTMLElement>(`${row} tr > *`)];
  const minWidth = () => q<HTMLElement>('table').style.getPropertyValue('--fmc-table-min');

  async function create(init: (h: Host) => void = () => undefined): Promise<void> {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    init(host);
    document.body.appendChild(el);
    await settle();
  }

  // jsdom lays nothing out: every element is as wide as these say
  const sizes = (values: Record<string, number>) => {
    for (const [name, value] of Object.entries(values)) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
    }
  };
  const measured = (scroll: number, client: number) =>
    sizes({ scrollWidth: scroll, clientWidth: client });
  // Put back as they were: other spec files run in the same page
  const originals = ['scrollWidth', 'clientWidth', 'offsetWidth'].map(
    (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
  );

  afterEach(() => {
    for (const [name, original] of originals) {
      if (original) Object.defineProperty(HTMLElement.prototype, name, original);
      else Reflect.deleteProperty(HTMLElement.prototype, name);
    }
    vi.useRealTimers();
    el.remove();
  });

  it('draws a table that uses none of them as before', async () => {
    await create();
    expect(el.innerHTML).not.toMatch(NEW_CLASSES);
    expect(q('.fmc-table-scroll').getAttribute('style')).toBeFalsy();
    expect(el.querySelector('[data-fmc-cell]')).toBeNull();
    // Select, four columns of their type, one action
    expect(minWidth()).toBe(`${44 + 170 + 110 + 170 + 170 + 56}px`);
    // The content stays a child of its cell, with no box around it
    expect(cells('tbody')[1].firstElementChild!.tagName).toBe('SPAN');
    expect(cells('tbody')[1].className).toBe('text-left');
    expect(cells('thead')[2].className).toBe('text-right');
  });

  it('gives a `fit` column the room of its content, with no minimum reserved', async () => {
    await create((h) => h.columns.set([{ ...PLAIN[0], fit: true }, PLAIN[3]]));
    expect(cells('thead')[1].classList).toContain('fmc-col-fit');
    expect(cells('tbody')[1].classList).toContain('fmc-col-fit');
    expect(cells('tbody')[2].classList).not.toContain('fmc-col-fit');
    expect(minWidth()).toBe(`${44 + 0 + 170 + 56}px`);
    expect(fmcTableMinWidth([{ fit: true, minWidth: 90 }])).toBe(90);
  });

  it('wraps a `fit` column beyond `maxWidth`, also with a template of the project', async () => {
    await create((h) => {
      h.custom.set(true);
      h.columns.set([
        { ...PLAIN[2], fit: true, maxWidth: 120 },
        { ...PLAIN[3], fit: true, maxWidth: 200 },
      ]);
    });
    const boxes = [...el.querySelectorAll<HTMLElement>('td > .fmc-cell-cap')];
    expect(boxes.map((box) => box.style.maxWidth)).toEqual(['120px', '200px']);
    expect(boxes[0].querySelector('b.own')!.textContent).toBe('264,00');
    expect(boxes[1].classList).not.toContain('fmc-cell-clip');
    expect(boxes[1].getAttribute('tabindex')).toBeNull();
  });

  it('gives the bubble and the Tab only to a `truncate` cell that is really cut', async () => {
    const columns: FmcColumn<Row>[] = [
      { ...PLAIN[3], fit: true, maxWidth: 80, truncate: true, suffix: '!' },
    ];
    measured(80, 80);
    await create((h) => h.columns.set(columns));
    const box = () => q('td > .fmc-cell-clip');
    expect(box().getAttribute('tabindex')).toBeNull();
    measured(300, 80);
    host.rows.set([...ROWS]);
    await settle();
    expect(box().getAttribute('tabindex')).toBe('0');
    // Whole in the page already: no second reading of it
    expect(box().hasAttribute('aria-description')).toBe(false);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    box().dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'mouse' }));
    await vi.advanceTimersByTimeAsync(FMC_TIP_OPEN_MS);
    expect(document.querySelector('.fmc-tip')!.textContent).toBe('A long note about the job!');
  });

  it('says in the bubble what the cut cell shows: its `sub`, a badge, a template', async () => {
    const columns: FmcColumn<Row>[] = [
      { ...PLAIN[0], fit: true, maxWidth: 40, truncate: true, sub: 'note' },
      {
        key: 'net',
        label: 'State',
        type: 'state',
        fit: true,
        maxWidth: 40,
        truncate: true,
        format: () => 'raw',
      },
      { ...PLAIN[2], fit: true, maxWidth: 40, truncate: true },
    ];
    measured(300, 40);
    await create((h) => {
      h.custom.set(true);
      h.columns.set(columns);
    });
    const boxes = [...el.querySelectorAll<HTMLElement>('td > .fmc-cell-clip')];
    const bubbles: string[] = [];
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (const box of boxes) {
      box.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'mouse' }));
      await vi.advanceTimersByTimeAsync(FMC_TIP_OPEN_MS);
      bubbles.push(document.querySelector('.fmc-tip')!.textContent!);
    }
    expect(bubbles).toEqual(['Rossi\nA long note about the job', '1.200,00', '264,00']);
  });

  it('reads the cell again as the bubble opens: what it shows may have changed', async () => {
    measured(300, 40);
    await create((h) => {
      h.custom.set(true);
      h.columns.set([{ ...PLAIN[2], fit: true, maxWidth: 40, truncate: true }]);
    });
    const box = q('td > .fmc-cell-clip');
    // Only the template of the page changes: no new rows, no new columns
    host.extra.set(' more');
    await settle();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    box.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'mouse' }));
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(FMC_TIP_OPEN_MS);
    expect(document.querySelector('.fmc-tip')!.textContent).toBe('264,00 more');
  });

  it('draws neighbouring columns of a `group` as one, right aligned and with no minimum', async () => {
    await create((h) =>
      h.columns.set([
        PLAIN[0],
        { ...PLAIN[1], group: 'amounts' },
        { ...PLAIN[2], group: 'amounts' },
        PLAIN[3],
      ]),
    );
    const [, , net, vat, note] = cells('tbody');
    expect([...net.classList]).toEqual(
      expect.arrayContaining(['text-right', 'fmc-col-fit', 'fmc-col-group', 'fmc-col-group-start']),
    );
    expect(net.classList).not.toContain('fmc-col-group-end');
    expect([...vat.classList]).toEqual(
      expect.arrayContaining(['text-right', 'fmc-col-group', 'fmc-col-group-end']),
    );
    expect(vat.classList).not.toContain('fmc-col-group-start');
    expect(note.classList).not.toContain('fmc-col-group');
    expect(minWidth()).toBe(`${44 + 170 + 170 + 56}px`);
  });

  it('keeps the actions in view with `stickyActions`, with a line only while it scrolls', async () => {
    measured(400, 400);
    await create((h) => h.options.set({ canEdit: true, canDelete: true, stickyActions: true }));
    expect(q('table').classList).toContain('fmc-table-sticky-actions');
    expect(q('table').classList).not.toContain('fmc-table-scrolls');
    expect(q('.fmc-table-scroll').style.getPropertyValue('scroll-padding-right')).toBe('96px');
    fixture.destroy();
    el.remove();
    measured(900, 400);
    await create((h) => h.options.set({ canEdit: true, stickyActions: true }));
    expect(q('table').classList).toContain('fmc-table-scrolls');
    // With no actions there is nothing to fix
    host.options.set({ stickyActions: true });
    await settle();
    expect(el.innerHTML).not.toMatch(NEW_CLASSES);
  });

  it('leaves under the scrolled region the room the fixed column really takes', async () => {
    sizes({ offsetWidth: 332 });
    await create((h) => h.options.set({ canEdit: true, canDelete: true, stickyActions: true }));
    expect(q('.fmc-table-scroll').style.getPropertyValue('scroll-padding-right')).toBe('332px');
  });

  it('narrows the column of the boxes with `compactSelection`', async () => {
    await create((h) => h.options.set({ selectable: true, compactSelection: true }));
    expect(q('table').classList).toContain('fmc-table-compact-select');
    expect(minWidth()).toBe(`${32 + 170 + 110 + 170 + 170}px`);
  });

  describe('table.css', () => {
    const css = readFileSync('projects/fmc-ui/styles/table.css', 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const selectors = [...css.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) =>
      m[1].replace(/\s+/g, ' ').trim(),
    );

    it('fixes the actions at the right, over the other cells and under the row colours', () => {
      const fixed = css.match(
        /:where\(\.fmc-table-sticky-actions > \* > tr > \.fmc-table-actions\) \{([^}]*)\}/,
      )![1];
      expect(fixed).toContain('position: sticky');
      expect(fixed).toContain('right: 0');
      // The colour of the `tr`, then that of the state of the row, which comes after
      expect(fixed).toContain('background: inherit');
      expect(css.indexOf('.fmc-table-sticky-actions')).toBeLessThan(
        css.indexOf('tr.fmc-row-striped'),
      );
    });

    it('keeps the fixed cell opaque under a row colour that lets through', () => {
      // The bodies of the rules of the fixed cell that name the pseudo-element, in their order
      const layer = (pseudo: string) =>
        [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
          .filter(([, selector]) => selector.includes('.fmc-table-sticky-actions'))
          .filter(([, selector]) => selector.includes(`::${pseudo}`))
          .map(([, , body]) => body)
          .join(' ');
      // The opaque page colour under, the colour of the cell again over it
      expect(layer('before')).toContain('z-index: -2');
      expect(layer('before')).toContain('background: var(--brand-bg)');
      expect(layer('after')).toContain('z-index: -1');
      expect(layer('after')).toContain('background: inherit');
      expect(css).toMatch(
        /\.fmc-table-cards > tbody > tr > \.fmc-table-actions\)::after \{\s*content: none;/,
      );
    });

    it('wraps the fixed buttons on the phone, and fixes nothing in the cards', () => {
      const phone = css.slice(css.indexOf('@media (max-width: 639.98px)'));
      expect(phone).toContain('flex-wrap: wrap');
      expect(phone).toContain('max-width: 8.5rem');
      expect(css).toMatch(
        /\.fmc-table-cards > tbody > tr > \.fmc-table-actions\) \{\s*position: static;/,
      );
    });

    it('wraps a cut text on touch screens, where no bubble opens', () => {
      const touch = css.slice(css.indexOf('@media (pointer: coarse)'));
      expect(touch).toMatch(
        /:where\(\.fmc-cell-clip, \.fmc-cell-clip > \*\) \{\s*overflow: visible;\s*text-overflow: clip;\s*white-space: normal;/,
      );
    });

    it('lets the header of a `fit` column wrap, over the one line of DaisyUI', () => {
      const utilities = css.slice(css.indexOf('@layer utilities'));
      expect(utilities).toMatch(
        /:where\(\.fmc-table > thead > tr > th\.fmc-col-fit\) \{\s*white-space: normal;/,
      );
    });

    it('hangs every rule of these options on a class that only they write', () => {
      const about = selectors.filter((s) => /sticky|scrolls|compact|col-|cell-c/.test(s));
      expect(about.length).toBeGreaterThan(12);
      for (const selector of about) expect(selector).toMatch(NEW_CLASSES);
    });
  });
});
