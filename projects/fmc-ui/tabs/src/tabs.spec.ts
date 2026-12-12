import { Component, DestroyRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { scrollTarget, watchTabsScroll } from './scroll';
import { FmcTab, FmcTabGroup } from './tab-group';
import { FmcTabLink, FmcTabs, FmcTabsPanel, FmcTabsVariant } from './tabs';

@Component({
  imports: [FmcTabs, FmcTabLink, FmcTabsPanel],
  template: `
    <nav fmcTabs [variant]="variant()" label="Sections">
      <a fmcTab href="#a" [attr.aria-current]="second() ? null : 'page'">One</a>
      <a fmcTab href="#b">Two</a>
      <a fmcTab href="#c" [attr.aria-current]="second() ? 'page' : null">Three</a>
      @if (extra()) {
        <a fmcTab href="#d">Four</a>
      }
    </nav>
    <div fmcTabsPanel [variant]="variant()">Content</div>
  `,
})
class NavHost {
  readonly variant = signal<FmcTabsVariant>('lift');
  readonly second = signal(false);
  readonly extra = signal(false);
}

@Component({
  imports: [FmcTabGroup, FmcTab],
  template: `
    <fmc-tab-group [variant]="variant()" label="Local" [(selectedIndex)]="index">
      @for (name of names(); track name) {
        <fmc-tab [label]="name">{{ name }} content</fmc-tab>
      }
    </fmc-tab-group>
  `,
})
class GroupHost {
  readonly variant = signal<FmcTabsVariant>('lift');
  readonly index = signal(0);
  readonly names = signal(['Alpha', 'Beta', 'Gamma']);
}

// jsdom non ha layout: si fingono larghezze (600 in un contenitore da 300, schede da 100) e lo
// scorrimento del contenitore
// Genitore con un campo normale (non un signal), come i componenti senza signal dei progetti
@Component({
  imports: [FmcTabGroup, FmcTab],
  template: `
    <fmc-tab-group label="Plain" [(selectedIndex)]="index">
      @for (name of names(); track name) {
        <fmc-tab [label]="name">{{ name }} content</fmc-tab>
      }
    </fmc-tab-group>
  `,
})
class PlainHost {
  index = 9;
  readonly names = signal(['Alpha', 'Beta', 'Gamma']);
}

@Component({
  imports: [FmcTabGroup, FmcTab],
  template: `
    <fmc-tab-group label="Nested">
      <fmc-tab label="Direct">a</fmc-tab>
      <div><fmc-tab label="Wrapped">b</fmc-tab></div>
    </fmc-tab-group>
  `,
})
class WrappedHost {}

const MOCKED = ['scrollWidth', 'clientWidth', 'getBoundingClientRect'] as const;
const originals = new Map<string, PropertyDescriptor | undefined>();

function layout(): void {
  const define = (name: string, descriptor: PropertyDescriptor) => {
    if (!originals.has(name)) {
      originals.set(name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
    }
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, ...descriptor });
  };
  define('scrollWidth', { get: () => 600 });
  define('clientWidth', { get: () => 300 });
  // Il contenitore sta a 0; le schede una dopo l'altra, 100 l'una, meno lo scorrimento
  define('getBoundingClientRect', {
    value(this: HTMLElement) {
      const parent = this.parentElement;
      const index = Array.prototype.indexOf.call(parent?.children ?? [], this);
      const isTab = this.classList.contains('tab');
      return {
        left: isTab ? 100 * index - (parent?.scrollLeft ?? 0) : 0,
        width: isTab ? 100 : 300,
      } as DOMRect;
    },
  });
}

function restoreLayout(): void {
  for (const name of MOCKED) {
    const original = originals.get(name);
    if (original) Object.defineProperty(HTMLElement.prototype, name, original);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
  originals.clear();
}

describe('@fmc/ui/tabs', () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  let scrollIntoView: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    scrollTo = vi.fn();
    scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollTo = scrollTo as unknown as typeof HTMLElement.prototype.scrollTo;
    Element.prototype.scrollIntoView =
      scrollIntoView as unknown as typeof Element.prototype.scrollIntoView;
  });

  afterEach(() => {
    restoreLayout();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)['scrollTo'];
    delete (Element.prototype as unknown as Record<string, unknown>)['scrollIntoView'];
  });

  describe('scrollTarget', () => {
    it('keeps the tab clear of the fades, inside the scrollable range', () => {
      // Già in vista con margine: resta dov'è
      expect(scrollTarget(0, 300, 600, 100, 100)).toBe(0);
      // A destra: la scheda finisce a 300 e serve il margine della sfumatura
      expect(scrollTarget(0, 300, 600, 200, 100)).toBe(32);
      // A sinistra: torna indietro del margine, mai sotto 0
      expect(scrollTarget(300, 300, 600, 200, 100)).toBe(168);
      expect(scrollTarget(100, 300, 600, 0, 100)).toBe(0);
      // Mai oltre la fine
      expect(scrollTarget(0, 300, 600, 500, 100)).toBe(300);
    });
  });

  describe('watchTabsScroll', () => {
    const later = () => new Promise((resolve) => setTimeout(resolve));
    const observed = { unobserve: vi.fn(), disconnect: vi.fn() };

    const setup = () => {
      layout();
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe = vi.fn();
          unobserve = observed.unobserve;
          disconnect = observed.disconnect;
        },
      );
      const scroller = document.createElement('div');
      scroller.innerHTML =
        '<a class="tab">1</a><a class="tab">2</a><a class="tab" aria-current="page">3</a>';
      document.body.append(scroller);
      let destroy = () => undefined as void;
      const ref = {
        onDestroy: (callback: () => void) => {
          destroy = callback;
          return () => undefined;
        },
      } as unknown as DestroyRef;
      watchTabsScroll(scroller, ref, '[aria-current]');
      scrollTo.mockClear();
      return { scroller, destroy: () => destroy() };
    };

    afterEach(() => {
      delete (document as unknown as Record<string, unknown>)['fonts'];
      document.body.replaceChildren();
      observed.unobserve.mockClear();
      observed.disconnect.mockClear();
    });

    it('stops observing and listening after destroy', async () => {
      const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
      const { scroller, destroy } = setup();
      destroy();
      expect(disconnect).toHaveBeenCalled();
      expect(observed.disconnect).toHaveBeenCalled();
      scroller.children[0].setAttribute('aria-current', 'page');
      scroller.children[2].removeAttribute('aria-current');
      await later();
      expect(scrollTo).not.toHaveBeenCalled();
      Object.defineProperty(scroller, 'scrollLeft', { configurable: true, value: 120 });
      scroller.dispatchEvent(new Event('scroll'));
      expect(scroller.classList.contains('fmc-tabs-fade-start')).toBe(false);
    });

    it('stops observing a tab that is removed', async () => {
      const { scroller } = setup();
      const removed = scroller.children[0];
      removed.remove();
      await later();
      expect(observed.unobserve).toHaveBeenCalledWith(removed);
    });

    it('scrolls again when the fonts finish loading, unless destroyed', async () => {
      let ready!: () => void;
      Object.defineProperty(document, 'fonts', {
        configurable: true,
        value: { ready: new Promise<void>((resolve) => (ready = resolve)) },
      });
      const { destroy } = setup();
      ready();
      await later();
      expect(scrollTo).toHaveBeenCalledWith({ left: 32 });

      scrollTo.mockClear();
      let late!: () => void;
      Object.defineProperty(document, 'fonts', {
        configurable: true,
        value: { ready: new Promise<void>((resolve) => (late = resolve)) },
      });
      const second = setup();
      second.destroy();
      late();
      await later();
      expect(scrollTo).not.toHaveBeenCalled();
      destroy();
    });
  });

  describe('navigation (fmcTabs)', () => {
    let fixture: ComponentFixture<NavHost>;
    let el: HTMLElement;
    const nav = () => el.querySelector('nav')!;
    const render = async () => {
      fixture = TestBed.createComponent(NavHost);
      el = fixture.nativeElement as HTMLElement;
      await fixture.whenStable();
    };
    const mutations = () => new Promise((resolve) => setTimeout(resolve));

    it('is a named navigation, not a tablist, with current page on the active link', async () => {
      await render();
      expect(nav().getAttribute('aria-label')).toBe('Sections');
      expect(nav().getAttribute('role')).toBeNull();
      expect(el.querySelector('[role="tab"]')).toBeNull();
      const links = [...el.querySelectorAll('a')];
      expect(links.every((a) => a.classList.contains('tab'))).toBe(true);
      expect(links.map((a) => a.getAttribute('aria-current'))).toEqual(['page', null, null]);
    });

    it('applies the variant: lift (tabs-lift) or menu (tabs-border)', async () => {
      await render();
      expect(nav().classList.contains('tabs')).toBe(true);
      expect(nav().classList.contains('tabs-lift')).toBe(true);
      expect(el.querySelector('[fmcTabsPanel]')!.classList.contains('fmc-tabs-panel-lift')).toBe(
        true,
      );
      fixture.componentInstance.variant.set('menu');
      await fixture.whenStable();
      expect(nav().classList.contains('tabs-border')).toBe(true);
      expect(nav().classList.contains('tabs-lift')).toBe(false);
      expect(el.querySelector('[fmcTabsPanel]')!.classList.contains('fmc-tabs-panel-menu')).toBe(
        true,
      );
    });

    it('does not scroll and has no fade when the tabs fit', async () => {
      await render();
      expect(scrollTo).not.toHaveBeenCalled();
      expect(nav().className).not.toContain('fmc-tabs-fade');
    });

    it('scrolls only the container to the current tab, never the page', async () => {
      layout();
      await render();
      const pageY = window.scrollY;
      fixture.componentInstance.second.set(true);
      await fixture.whenStable();
      await mutations();
      // La terza scheda (200-300) con il margine della sfumatura
      expect(scrollTo).toHaveBeenCalledWith({ left: 32 });
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(window.scrollY).toBe(pageY);
    });

    it('shows the fade only on the side with more to scroll', async () => {
      layout();
      await render();
      const scroller = nav();
      const at = (left: number) => {
        Object.defineProperty(scroller, 'scrollLeft', { configurable: true, value: left });
        scroller.dispatchEvent(new Event('scroll'));
      };
      expect(scroller.classList.contains('fmc-tabs-fade-start')).toBe(false);
      expect(scroller.classList.contains('fmc-tabs-fade-end')).toBe(true);
      at(120);
      expect(scroller.classList.contains('fmc-tabs-fade-start')).toBe(true);
      expect(scroller.classList.contains('fmc-tabs-fade-end')).toBe(true);
      at(300);
      expect(scroller.classList.contains('fmc-tabs-fade-start')).toBe(true);
      expect(scroller.classList.contains('fmc-tabs-fade-end')).toBe(false);
    });

    it('updates the fades when a tab is added', async () => {
      await render();
      expect(nav().classList.contains('fmc-tabs-fade-end')).toBe(false);
      layout();
      fixture.componentInstance.extra.set(true);
      await fixture.whenStable();
      await mutations();
      expect(nav().classList.contains('fmc-tabs-fade-end')).toBe(true);
    });

    // Il DOM si tocca solo in afterNextRender, che sul server (prerender) non gira: prima del
    // primo rendering non deve essere successo niente
    it('touches the DOM only after rendering, never while creating the component', () => {
      layout();
      const early = TestBed.createComponent(NavHost);
      expect(scrollTo).not.toHaveBeenCalled();
      expect(early.nativeElement.querySelector('.fmc-tabs-fade-end')).toBeNull();
    });
  });

  describe('local tabs (fmc-tab-group)', () => {
    let fixture: ComponentFixture<GroupHost>;
    let el: HTMLElement;
    const tabs = () => [...el.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const panels = () => [...el.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    const press = async (key: string, modifiers: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...modifiers,
      });
      tabs()
        .find((t) => t.tabIndex === 0)!
        .dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };

    beforeEach(async () => {
      fixture = TestBed.createComponent(GroupHost);
      el = fixture.nativeElement as HTMLElement;
      await fixture.whenStable();
    });

    it('has the full ARIA model', () => {
      const list = el.querySelector('[role="tablist"]')!;
      expect(list.getAttribute('aria-label')).toBe('Local');
      expect(tabs().map((t) => t.textContent!.trim())).toEqual(['Alpha', 'Beta', 'Gamma']);
      expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual([
        'true',
        'false',
        'false',
      ]);
      expect(tabs().map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
      tabs().forEach((tab, i) => {
        expect(tab.getAttribute('aria-controls')).toBe(panels()[i].id);
        expect(panels()[i].getAttribute('aria-labelledby')).toBe(tab.id);
      });
      expect(panels().map((p) => p.hidden)).toEqual([false, true, true]);
    });

    it('opens a tab on click and emits the change', async () => {
      tabs()[1].click();
      await fixture.whenStable();
      expect(fixture.componentInstance.index()).toBe(1);
      expect(panels().map((p) => p.hidden)).toEqual([true, false, true]);
      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    });

    it('starts from the given index', async () => {
      fixture.componentInstance.index.set(2);
      await fixture.whenStable();
      expect(panels().map((p) => p.hidden)).toEqual([true, true, false]);
    });

    it('brings an index out of range back to the edge and emits it', async () => {
      fixture.componentInstance.index.set(9);
      await fixture.whenStable();
      expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
      expect(fixture.componentInstance.index()).toBe(2);
    });

    it('keeps the open tab when another one is removed before it', async () => {
      fixture.componentInstance.index.set(2);
      await fixture.whenStable();
      fixture.componentInstance.names.set(['Beta', 'Gamma']);
      await fixture.whenStable();
      expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true']);
      expect(fixture.componentInstance.index()).toBe(1);
      expect(panels().map((p) => p.hidden)).toEqual([true, false]);
    });

    it('keeps the open tab when another one is added before it', async () => {
      fixture.componentInstance.index.set(1);
      await fixture.whenStable();
      fixture.componentInstance.names.set(['Zero', 'Alpha', 'Beta', 'Gamma']);
      await fixture.whenStable();
      expect(fixture.componentInstance.index()).toBe(2);
      expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
    });

    it('falls back to the edge when the open tab is removed', async () => {
      fixture.componentInstance.index.set(2);
      await fixture.whenStable();
      fixture.componentInstance.names.set(['Alpha', 'Beta']);
      await fixture.whenStable();
      expect(fixture.componentInstance.index()).toBe(1);
    });

    it('moves with the arrows, wrapping around, and activates on focus', async () => {
      const event = await press('ArrowRight');
      expect(event.defaultPrevented).toBe(true);
      expect(fixture.componentInstance.index()).toBe(1);
      expect(tabs()[1].tabIndex).toBe(0);
      await press('ArrowRight');
      await press('ArrowRight');
      expect(fixture.componentInstance.index()).toBe(0);
      await press('ArrowLeft');
      expect(fixture.componentInstance.index()).toBe(2);
    });

    it('goes to the first and last tab with Home and End', async () => {
      await press('End');
      expect(fixture.componentInstance.index()).toBe(2);
      await press('Home');
      expect(fixture.componentInstance.index()).toBe(0);
    });

    it('leaves key combinations with a modifier to the browser', async () => {
      for (const modifiers of [
        { altKey: true },
        { ctrlKey: true },
        { metaKey: true },
        { shiftKey: true },
      ]) {
        const event = await press('ArrowRight', modifiers);
        expect(event.defaultPrevented).toBe(false);
        expect(fixture.componentInstance.index()).toBe(0);
      }
    });

    it('ignores other keys', async () => {
      const event = await press('a');
      expect(event.defaultPrevented).toBe(false);
      expect(fixture.componentInstance.index()).toBe(0);
    });

    it('applies the variant', async () => {
      const list = el.querySelector('[role="tablist"]')!;
      expect(list.classList.contains('tabs-lift')).toBe(true);
      fixture.componentInstance.variant.set('menu');
      await fixture.whenStable();
      expect(list.classList.contains('tabs-border')).toBe(true);
      expect(el.querySelector('.fmc-tabs-panel')!.classList.contains('fmc-tabs-panel-menu')).toBe(
        true,
      );
    });

    it('realigns a plain parent field out of range, then follows a removal, without NG0100', async () => {
      const plain = TestBed.createComponent(PlainHost);
      await plain.whenStable();
      expect(plain.componentInstance.index).toBe(2);
      plain.componentInstance.names.set(['Beta', 'Gamma']);
      await plain.whenStable();
      expect(plain.componentInstance.index).toBe(1);
      const buttons = [...plain.nativeElement.querySelectorAll('[role="tab"]')];
      expect(buttons.map((b: Element) => b.getAttribute('aria-selected'))).toEqual([
        'false',
        'true',
      ]);
    });

    it('reports in development a tab that is not a direct child of the group', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const wrapped = TestBed.createComponent(WrappedHost);
      await wrapped.whenStable();
      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.calls[0][0]).toContain('"Wrapped" is not a direct child');
    });

    it('does not report tabs that are direct children', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      await fixture.whenStable();
      expect(error).not.toHaveBeenCalled();
    });

    it('scrolls the container to the open tab when the tabs overflow', async () => {
      layout();
      tabs()[2].click();
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      expect(scrollTo).toHaveBeenCalledWith({ left: 32 });
      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
});
