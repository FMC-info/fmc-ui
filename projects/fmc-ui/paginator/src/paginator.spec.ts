import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FmcPageChange, FmcPaginator, pageCount, pageWindow } from './paginator';

// Calcolo delle pagine, senza DOM
describe('pageCount and pageWindow', () => {
  it('counts at least one page, rounding up', () => {
    expect(pageCount(0, 50)).toBe(1);
    expect(pageCount(50, 50)).toBe(1);
    expect(pageCount(86, 50)).toBe(2);
    expect(pageCount(10, 0)).toBe(10);
  });

  it('keeps the current page in the middle of five, without leaving the range', () => {
    expect(pageWindow(1, 2)).toEqual([1, 2]);
    expect(pageWindow(1, 10)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(6, 10)).toEqual([4, 5, 6, 7, 8]);
    expect(pageWindow(10, 10)).toEqual([6, 7, 8, 9, 10]);
    expect(pageWindow(9, 10, 3)).toEqual([8, 9, 10]);
  });
});

describe('FmcPaginator', () => {
  let fixture: ComponentFixture<FmcPaginator>;
  let el: HTMLElement;
  let changes: FmcPageChange[];

  const set = async (inputs: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    await fixture.whenStable();
  };
  const button = (selector: string) => el.querySelector<HTMLButtonElement>(selector)!;

  beforeEach(async () => {
    fixture = TestBed.createComponent(FmcPaginator);
    el = fixture.nativeElement as HTMLElement;
    changes = [];
    fixture.componentInstance.pageChange.subscribe((c) => changes.push(c));
    await set({ page: 1, pageSize: 50, total: 86, pageSizeOptions: [25, 50, 100] });
  });

  it('is a named navigation with the report of the list', () => {
    expect(el.querySelector('nav')!.getAttribute('aria-label')).toBe('Pagination');
    expect(el.querySelector('.fmc-paginator-report')!.textContent).toBe('Page 1 of 2 · 86 items');
  });

  it('marks the current page and names every page button', () => {
    const all = Array.from(el.querySelectorAll<HTMLButtonElement>('.fmc-paginator-page'));
    const pages = all.filter((b) => /^\d+$/.test(b.textContent!.trim()));
    expect(pages.map((b) => b.textContent!.trim())).toEqual(['1', '2']);
    expect(pages[0].getAttribute('aria-current')).toBe('page');
    expect(pages[1].hasAttribute('aria-current')).toBe(false);
    expect(pages[1].getAttribute('aria-label')).toBe('Page 2');
  });

  it('marks first and previous on the first page, next and last on the last, without losing the focus', async () => {
    const off = (s: string) => button(s).getAttribute('aria-disabled') === 'true';
    expect(off('.fmc-paginator-first')).toBe(true);
    expect(off('.fmc-paginator-prev')).toBe(true);
    expect(off('.fmc-paginator-next')).toBe(false);
    await set({ page: 2 });
    expect(off('.fmc-paginator-next')).toBe(true);
    expect(off('.fmc-paginator-last')).toBe(true);
    expect(button('.fmc-paginator-last').disabled).toBe(false);
    expect(button('.fmc-paginator-first').getAttribute('aria-label')).toBe('First page');
  });

  it('ignores clicks that would leave the range or stay on the same page', async () => {
    button('.fmc-paginator-prev').click();
    button('.fmc-paginator-first').click();
    await set({ page: 2 });
    button('.fmc-paginator-next').click();
    button('.fmc-paginator-last').click();
    expect(changes).toEqual([]);
  });

  it('hides the page size choice with a single option, and ignores the same size', async () => {
    const select = el.querySelector<HTMLSelectElement>('select')!;
    select.value = '50';
    select.dispatchEvent(new Event('change'));
    expect(changes).toEqual([]);
    await set({ pageSizeOptions: [50] });
    expect(el.querySelector('select')).toBeNull();
  });

  it('asks for another page, keeping the page size', async () => {
    button('.fmc-paginator-next').click();
    await set({ page: 2 });
    button('.fmc-paginator-first').click();
    expect(changes).toEqual([
      { page: 2, pageSize: 50 },
      { page: 1, pageSize: 50 },
    ]);
  });

  it('goes back to the first page when the page size changes', async () => {
    await set({ page: 2 });
    const select = el.querySelector<HTMLSelectElement>('select')!;
    expect(el.querySelector(`label[for="${select.id}"]`)!.textContent).toBe('Rows per page');
    select.value = '100';
    select.dispatchEvent(new Event('change'));
    expect(changes).toEqual([{ page: 1, pageSize: 100 }]);
  });

  it('uses the translated texts and placeholders given by the project', async () => {
    await set({
      report: 'Pagina {page} di {pages} · {total} elementi',
      pageLabel: 'Pagina {page}',
    });
    expect(el.querySelector('.fmc-paginator-report')!.textContent).toBe(
      'Pagina 1 di 2 · 86 elementi',
    );
  });

  // X03: l'area di tocco di 44 px sul telefono, senza cambiare l'aspetto. Lo stile non gira in
  // jsdom: si controlla il testo degli stili del componente e la struttura del DOM.
  describe('touch areas (X03)', () => {
    // Angular aggiunge `[_ngcontent-...]` a ogni selettore: si toglie per leggere quello scritto
    const normalize = (text: string) =>
      text.replace(/\[_ngcontent-[^\]]*\]/g, '').replace(/\s+/g, ' ');
    const componentCss = () =>
      normalize(
        Array.from(document.head.querySelectorAll('style'))
          .map((s) => s.textContent ?? '')
          .find((text) => text.includes('fmc-paginator-page')) ?? '',
      );
    /** Il contenuto del blocco `@media (pointer: coarse) { ... }`, con le graffe bilanciate. */
    const coarseBlock = (css: string): { inside: string; outside: string } => {
      const start = css.indexOf('@media (pointer: coarse)');
      if (start < 0) return { inside: '', outside: css };
      const open = css.indexOf('{', start);
      let depth = 0;
      for (let i = open; i < css.length; i++) {
        if (css[i] === '{') depth++;
        if (css[i] === '}' && --depth === 0) {
          return {
            inside: css.slice(open + 1, i),
            outside: css.slice(0, start) + css.slice(i + 1),
          };
        }
      }
      return { inside: '', outside: css };
    };
    const ruleBody = (css: string, selectorPart: string): string => {
      const at = css.indexOf(selectorPart);
      if (at < 0) return '';
      return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
    };

    it('widens the touch area of buttons, size select and page field only with a coarse pointer', () => {
      const { inside, outside } = coarseBlock(componentCss());
      for (const host of [
        '.fmc-paginator-page',
        '.fmc-paginator-goto-button',
        '.fmc-paginator-field',
      ]) {
        expect(inside).toContain(`${host}::after`);
        expect(ruleBody(inside, host)).toContain('position: relative');
      }
      const after = ruleBody(inside, '::after');
      expect(after).toMatch(/content: (''|"")/);
      expect(after).toContain('position: absolute');
      expect(after).toContain('width: max(100%, 44px)');
      expect(after).toContain('height: max(100%, 44px)');
      // Con il puntatore fine (mouse) non cambia niente: nessuno pseudo-elemento fuori dal blocco
      expect(outside).not.toContain('::after');
    });

    it('keeps the 40 px look of the controls: the area is not part of the box', () => {
      const { inside, outside } = coarseBlock(componentCss());
      expect(ruleBody(outside, '.fmc-paginator-page {')).toContain('height: 2.5rem');
      expect(ruleBody(outside, '.fmc-paginator-goto-input {')).toContain('height: 2.5rem');
      expect(inside).not.toMatch(/(^|[ ;{])(min-)?(height|width): (2\.75rem|44px)/);
      expect(inside).not.toContain('padding');
    });

    it('wraps the size select in a label, leaving the named label as it was', async () => {
      const select = el.querySelector<HTMLSelectElement>('select')!;
      const wrapper = select.closest('label')!;
      expect(wrapper.classList).toContain('fmc-paginator-field');
      expect(wrapper.hasAttribute('for')).toBe(false);
      const named = el.querySelector(`label[for="${select.id}"]`)!;
      expect(named).not.toBe(wrapper);
      expect(named.textContent).toBe('Rows per page');
    });

    it('wraps the page field in a label, leaving the named label as it was', async () => {
      await set({ total: 1000 });
      const input = el.querySelector<HTMLInputElement>('.fmc-paginator-goto-input')!;
      const wrapper = input.closest('label')!;
      expect(wrapper.classList).toContain('fmc-paginator-field');
      expect(wrapper.hasAttribute('for')).toBe(false);
      const named = el.querySelector(`label[for="${input.id}"]`)!;
      expect(named).not.toBe(wrapper);
      expect(named.textContent).toBe('Go to page');
    });
  });

  describe('go to page', () => {
    const field = () => el.querySelector<HTMLInputElement>('.fmc-paginator-goto-input');
    const type = async (value: string) => {
      field()!.value = value;
      field()!.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const enter = async () => {
      field()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await fixture.whenStable();
    };

    it('appears only with more than five pages', async () => {
      expect(field()).toBeNull();
      await set({ total: 250 });
      expect(field()).toBeNull();
      await set({ total: 251 });
      expect(field()).not.toBeNull();
      expect(el.querySelector(`label[for="${field()!.id}"]`)!.textContent).toBe('Go to page');
      expect(field()!.max).toBe('6');
    });

    it('goes to the page with the button or Enter, keeping the page size', async () => {
      await set({ total: 1000 });
      await type('7');
      el.querySelector<HTMLButtonElement>('.fmc-paginator-goto-button')!.click();
      await type('12');
      await enter();
      expect(changes).toEqual([
        { page: 7, pageSize: 50 },
        { page: 12, pageSize: 50 },
      ]);
      expect(field()!.value).toBe('');
    });

    it('says when the page is out of range and stays where it is', async () => {
      await set({ total: 1000 });
      for (const wrong of ['0', '21', '', '2.5']) {
        await type(wrong);
        await enter();
        const error = el.querySelector('.fmc-paginator-goto-error')!;
        expect(error.textContent!.trim()).toBe('Enter a page from 1 to 20.');
        expect(error.getAttribute('role')).toBe('alert');
        expect(field()!.getAttribute('aria-invalid')).toBe('true');
        expect(field()!.getAttribute('aria-describedby')).toBe(error.id);
      }
      expect(changes).toEqual([]);
      await type('3');
      expect(el.querySelector('.fmc-paginator-goto-error')).toBeNull();
    });
  });
});
