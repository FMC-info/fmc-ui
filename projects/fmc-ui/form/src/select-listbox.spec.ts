/// <reference types="node" />
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { stubPopover } from '@fmc/ui/testing';
import { readFileSync } from 'node:fs';
import { FmcSelectField, type FmcOption } from './select-field';

// U39: the select-only combobox of the APG, with a listbox in a floating panel.

const LONG =
  'Ordinary and extraordinary maintenance of the heating, ventilation and air conditioning plants';

const OPTIONS: FmcOption<number>[] = [
  { value: 10, label: 'Alpha' },
  { value: 20, label: 'Bravo', disabled: true },
  { value: 30, label: 'Città alta' },
  { value: 40, label: 'Città bassa' },
  { value: 50, label: LONG },
];

@Component({
  imports: [ReactiveFormsModule, FmcSelectField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form" (ngSubmit)="submits = submits + 1">
      <fmc-select-field
        fieldId="kind"
        label="Kind"
        [name]="name()"
        [options]="options()"
        [readonly]="readonly()"
        [required]="true"
        help="Short help"
        formControlName="kind"
      />
      <button type="submit" id="after">Save</button>
    </form>
  `,
})
class Host {
  readonly options = signal<FmcOption<number>[]>(OPTIONS);
  readonly readonly = signal(false);
  readonly name = signal<string | null>(null);
  readonly form = new FormGroup({
    kind: new FormControl<number | null>(null, Validators.required),
  });
  submits = 0;
}

@Component({
  imports: [ReactiveFormsModule, FmcFormDialog, FmcSelectField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-form-dialog [visible]="true" header="Edit" (cancelled)="cancelled = cancelled + 1">
      <fmc-select-field fieldId="inner" label="Inner" [options]="options" [formControl]="inner" />
    </fmc-form-dialog>
  `,
})
class DialogHost {
  readonly options = OPTIONS;
  readonly inner = new FormControl<number | null>(10);
  cancelled = 0;
}

describe('fmc-select-field as a listbox (U39)', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const combo = () => el.querySelector<HTMLButtonElement>('#kind')!;
  const list = () => el.querySelector<HTMLElement>('[role="listbox"]');
  const options = () => [...el.querySelectorAll<HTMLElement>('[role="option"]')];
  const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const shown = () => text(combo());
  const active = () => {
    const id = combo().getAttribute('aria-activedescendant');
    return id ? text(el.querySelector(`[id="${id}"]`)!) : null;
  };
  const selected = () =>
    options()
      .filter((o) => o.getAttribute('aria-selected') === 'true')
      .map(text);
  const press = async (key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    combo().dispatchEvent(event);
    await settle();
    return event;
  };
  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };
  const value = () => host.form.controls.kind.value;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await settle();
    combo().focus();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('the closed field', () => {
    it('is a button with the role combobox, named by the label, no native select', () => {
      expect(el.querySelector('select')).toBeNull();
      expect(combo().tagName).toBe('BUTTON');
      expect(combo().type).toBe('button');
      expect(combo().getAttribute('role')).toBe('combobox');
      expect(combo().getAttribute('aria-haspopup')).toBe('listbox');
      expect(combo().getAttribute('aria-expanded')).toBe('false');
      expect(combo().hasAttribute('aria-controls')).toBe(false);
      expect([...combo().labels!].map((l) => text(l))).toEqual(['Kind *']);
      // The value is the content of the combobox: nothing else may override it
      expect(combo().hasAttribute('aria-label')).toBe(false);
      expect(combo().hasAttribute('aria-labelledby')).toBe(false);
      expect(shown()).toBe('Select…');
      expect(combo().getAttribute('aria-required')).toBe('true');
      expect(combo().getAttribute('aria-describedby')).toBe('kind-help');
      expect(list()).toBeNull();
    });

    it('shows the value, marks the placeholder and keeps no title', async () => {
      const span = () => combo().querySelector('.fmc-select-value')!;
      expect(span().classList).toContain('fmc-select-placeholder');
      host.form.controls.kind.setValue(50);
      await settle();
      expect(shown()).toBe(LONG);
      expect(span().classList).not.toContain('fmc-select-placeholder');
      expect(el.querySelector('[title]')).toBeNull();
    });

    it('shows nothing for a value that is not an option, and catches up with late options', async () => {
      host.options.set([]);
      host.form.controls.kind.setValue(30);
      await settle();
      expect(shown()).toBe('');
      host.options.set(OPTIONS);
      await settle();
      expect(shown()).toBe('Città alta');
      expect(value()).toBe(30);
    });

    it('follows reset() of the form', async () => {
      host.form.controls.kind.setValue(30);
      await settle();
      host.form.reset();
      await settle();
      expect(shown()).toBe('Select…');
      host.form.reset({ kind: 10 });
      await settle();
      expect(shown()).toBe('Alpha');
    });

    it('shows the error with aria-invalid once touched', async () => {
      combo().dispatchEvent(new Event('blur'));
      await settle();
      expect(host.form.controls.kind.touched).toBe(true);
      expect(combo().getAttribute('aria-invalid')).toBe('true');
      expect(combo().getAttribute('aria-describedby')).toBe('kind-help kind-error');
    });

    it('does not open with a click on the label, which only moves the focus there', async () => {
      el.querySelector<HTMLElement>('#after')!.focus();
      await click(el.querySelector<HTMLElement>('label[for="kind"]')!);
      expect(list()).toBeNull();
      expect(document.activeElement).toBe(combo());
    });

    it('has a hidden input with the value only when it has a name', async () => {
      expect(el.querySelector('input')).toBeNull();
      host.name.set('kind');
      await settle();
      const input = el.querySelector<HTMLInputElement>('input[type="hidden"][name="kind"]')!;
      expect(input.value).toBe('');
      host.form.controls.kind.setValue(30);
      await settle();
      expect(input.value).toBe('30');
    });
  });

  describe('a value that is not among the options', () => {
    beforeEach(async () => {
      host.form.controls.kind.setValue(99);
      await settle();
    });

    for (const key of ['Tab', 'Enter', ' ']) {
      it(`is not changed by opening the list and pressing ${JSON.stringify(key)}`, async () => {
        await click(combo());
        expect(active()).toBeNull();
        await press(key);
        expect(value()).toBe(99);
        expect(list()).toBeNull();
      });
    }

    it('nor is the one of an option now disabled', async () => {
      host.form.controls.kind.setValue(20);
      await settle();
      await click(combo());
      expect(active()).toBeNull();
      expect(selected()).toEqual(['Bravo']);
      await press('Tab');
      expect(value()).toBe(20);
      expect(list()).toBeNull();
    });

    it('is left by the arrows for the first option going down, the last going up', async () => {
      await press('ArrowDown');
      expect(active()).toBeNull();
      await press('ArrowDown');
      expect(active()).toBe('Select…');
      await press('Escape');
      await press('ArrowDown');
      await press('ArrowUp');
      expect(active()).toBe(LONG);
      expect(value()).toBe(99);
    });

    it('takes a search of more letters, also one with no option, from the top', async () => {
      await press('z');
      await press('x');
      expect(active()).toBeNull();
      await press('Escape');
      vi.useFakeTimers();
      vi.advanceTimersByTime(1000);
      await press('c');
      await press('i');
      expect(active()).toBe('Città alta');
    });
  });

  describe('the list', () => {
    it('opens with a click, with every option whole and the chosen one marked', async () => {
      host.form.controls.kind.setValue(30);
      await settle();
      await click(combo());
      expect(combo().getAttribute('aria-expanded')).toBe('true');
      expect(combo().getAttribute('aria-controls')).toBe(list()!.id);
      expect(list()!.getAttribute('aria-label')).toBe('Kind');
      expect(options().map(text)).toEqual(['Select…', ...OPTIONS.map((o) => o.label)]);
      expect(selected()).toEqual(['Città alta']);
      expect(active()).toBe('Città alta');
      expect(options()[2].getAttribute('aria-disabled')).toBe('true');
      // The tick tells the chosen one apart without the colour
      expect(options()[3].querySelector('.fmc-select-check')).not.toBeNull();
      expect(document.activeElement).toBe(combo());
    });

    // Chrome makes a box that scrolls reachable with Tab: the Tab that chooses would end there,
    // and the focus would be lost with the panel
    it('keeps the panel, which scrolls, out of the Tab order', async () => {
      await click(combo());
      const panel = list()!.closest<HTMLElement>('.fmc-floating-panel')!;
      expect(panel.getAttribute('tabindex')).toBe('-1');
    });

    it('is a floating panel as wide as the field or wider', async () => {
      await click(combo());
      const panel = list()!.closest<HTMLElement>('.fmc-floating-panel')!;
      expect(panel.getAttribute('popover')).toBe('manual');
      expect(panel.classList).toContain('fmc-floating');
      expect(panel.classList).toContain('fmc-select-panel');
    });

    it('keeps the type of the value, and null for the empty entry', async () => {
      await click(combo());
      await click(options()[1]);
      expect(value()).toBe(10);
      expect(list()).toBeNull();
      expect(document.activeElement).toBe(combo());
      await click(combo());
      await click(options()[0]);
      expect(value()).toBeNull();
    });

    it('does not take a disabled option', async () => {
      await click(combo());
      await click(options()[2]);
      expect(value()).toBeNull();
      expect(list()).not.toBeNull();
    });

    it('keeps the focus on the field: the pointer does not take it', async () => {
      await click(combo());
      const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      options()[1].dispatchEvent(down);
      expect(down.defaultPrevented).toBe(true);
    });

    it('closes with a second click, a blur and a pointer outside, without choosing', async () => {
      await click(combo());
      await click(combo());
      expect(list()).toBeNull();
      await click(combo());
      await press('ArrowDown');
      combo().blur();
      await settle();
      expect(list()).toBeNull();
      expect(value()).toBeNull();
      expect(host.form.controls.kind.touched).toBe(true);
      combo().focus();
      await click(combo());
      options()[1].dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await settle();
      expect(list()).not.toBeNull();
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await settle();
      expect(list()).toBeNull();
    });

    it('closes when the field is disabled or read-only, and does not come back', async () => {
      await click(combo());
      host.form.controls.kind.disable();
      await settle();
      expect(list()).toBeNull();
      expect(combo().disabled).toBe(true);
      host.form.controls.kind.enable();
      await settle();
      expect(list()).toBeNull();
      await click(combo());
      host.readonly.set(true);
      await settle();
      expect(list()).toBeNull();
      expect(combo().disabled).toBe(true);
      expect(combo().getAttribute('aria-readonly')).toBe('true');
      host.readonly.set(false);
      await settle();
      expect(list()).toBeNull();
    });

    it('closes when the field scrolls out of view', async () => {
      let notify: (visible: boolean) => void = () => undefined;
      let observed: Element | null = null;
      let disconnected = false;
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(callback: IntersectionObserverCallback) {
            notify = (isIntersecting) =>
              callback([{ isIntersecting } as IntersectionObserverEntry], this as never);
          }
          observe(target: Element) {
            observed = target;
          }
          disconnect() {
            disconnected = true;
          }
        },
      );
      await click(combo());
      expect(observed).toBe(combo());
      notify(true);
      await settle();
      expect(list()).not.toBeNull();
      notify(false);
      await settle();
      expect(list()).toBeNull();
      expect(disconnected).toBe(true);
    });

    it('works without the Popover API, inside the field', async () => {
      const remove = stubPopover();
      remove();
      try {
        await click(combo());
        const panel = list()!.closest<HTMLElement>('.fmc-floating-panel')!;
        expect(panel.classList).toContain('fmc-floating-fallback');
        expect(panel.parentElement!.classList).toContain('fmc-select');
      } finally {
        stubPopover();
      }
    });
  });

  describe('the keyboard', () => {
    it('opens with down, up, Enter and Space on the chosen option, else the first one', async () => {
      for (const key of ['ArrowDown', 'ArrowUp', 'Enter', ' ']) {
        const event = await press(key);
        expect(event.defaultPrevented, key).toBe(true);
        expect(active(), key).toBe('Select…');
        await press('Escape');
        expect(list(), key).toBeNull();
      }
      host.form.controls.kind.setValue(40);
      await settle();
      await press('ArrowDown');
      expect(active()).toBe('Città bassa');
    });

    it('opens on the first and on the last option with Home and End', async () => {
      host.form.controls.kind.setValue(30);
      await settle();
      await press('Home');
      expect(active()).toBe('Select…');
      await press('Escape');
      await press('End');
      expect(active()).toBe(LONG);
    });

    it('moves with the arrows without going round, and skips the disabled ones', async () => {
      await press('ArrowDown');
      await press('ArrowUp');
      expect(active()).toBe('Select…');
      await press('ArrowDown');
      expect(active()).toBe('Alpha');
      await press('ArrowDown');
      expect(active()).toBe('Città alta');
      await press('End');
      await press('ArrowDown');
      expect(active()).toBe(LONG);
      await press('Home');
      expect(active()).toBe('Select…');
      expect(value()).toBeNull();
    });

    it('jumps ten options with PageDown and PageUp', async () => {
      host.options.set(
        Array.from({ length: 25 }, (_, i) => ({ value: i + 1, label: `Item ${i + 1}` })),
      );
      await settle();
      await press('ArrowDown');
      await press('PageDown');
      expect(active()).toBe('Item 10');
      await press('PageDown');
      expect(active()).toBe('Item 20');
      await press('PageDown');
      expect(active()).toBe('Item 25');
      await press('PageUp');
      expect(active()).toBe('Item 15');
      await press('PageUp');
      await press('PageUp');
      expect(active()).toBe('Select…');
    });

    it('chooses with Enter and Space, without sending the form', async () => {
      for (const key of ['Enter', ' ']) {
        host.form.controls.kind.setValue(null);
        await settle();
        await press('ArrowDown');
        await press('ArrowDown');
        const event = await press(key);
        expect(event.defaultPrevented, key).toBe(true);
        expect(value(), key).toBe(10);
        expect(list(), key).toBeNull();
      }
      expect(host.submits).toBe(0);
    });

    it('cancels the keyup of Space, which clicks a button in some browsers', () => {
      const up = new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true });
      combo().dispatchEvent(up);
      expect(up.defaultPrevented).toBe(true);
    });

    it('takes the active option with Tab and lets the focus go on', async () => {
      await press('ArrowDown');
      await press('ArrowDown');
      const tab = await press('Tab');
      expect(tab.defaultPrevented).toBe(false);
      expect(value()).toBe(10);
      expect(list()).toBeNull();
    });

    it('takes it and closes with Alt and up, and opens with Alt and down', async () => {
      await press('ArrowDown', { altKey: true });
      expect(list()).not.toBeNull();
      expect(value()).toBeNull();
      await press('ArrowDown');
      await press('ArrowUp', { altKey: true });
      expect(value()).toBe(10);
      expect(list()).toBeNull();
    });

    it('closes with Esc without choosing and stops it; closed, Esc goes on', async () => {
      await press('ArrowDown');
      await press('ArrowDown');
      let reached = 0;
      const count = () => reached++;
      document.addEventListener('keydown', count);
      try {
        const first = await press('Escape');
        expect(first.defaultPrevented).toBe(true);
        expect(reached).toBe(0);
        const second = await press('Escape');
        expect(second.defaultPrevented).toBe(false);
        expect(reached).toBe(1);
      } finally {
        document.removeEventListener('keydown', count);
      }
      expect(value()).toBeNull();
    });

    it('leaves the shortcuts of the browser alone', async () => {
      const event = await press('a', { ctrlKey: true });
      expect(event.defaultPrevented).toBe(false);
      expect(list()).toBeNull();
    });

    describe('typing', () => {
      beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
      const later = () => vi.setSystemTime(Date.now() + 600);

      it('opens the list on the option that starts so, with no accents or capitals', async () => {
        await press('C');
        expect(list()).not.toBeNull();
        expect(active()).toBe('Città alta');
        expect(value()).toBeNull();
        later();
        await press('o');
        expect(active()).toBe(LONG);
      });

      it('takes more letters typed within half a second together, spaces too', async () => {
        for (const letter of 'citta b') await press(letter);
        expect(active()).toBe('Città bassa');
        expect(value()).toBeNull();
        later();
        await press('a');
        expect(active()).toBe('Alpha');
      });

      it('goes to the next one when a letter is repeated, and round', async () => {
        await press('c');
        expect(active()).toBe('Città alta');
        await press('c');
        expect(active()).toBe('Città bassa');
        await press('c');
        expect(active()).toBe('Città alta');
      });

      it('skips a disabled option', async () => {
        await press('b');
        expect(active()).toBe('Select…');
      });

      it('chooses with a Space that continues no search', async () => {
        await press('a');
        await press(' ');
        expect(value()).toBe(10);
        expect(list()).toBeNull();
      });
    });
  });
});

describe('fmc-select-field in a form dialog', () => {
  it('closes only the list with the first Esc; the second one is of the window', async () => {
    const fixture = TestBed.createComponent(DialogHost);
    const host = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const escape = async () => {
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      el.querySelector('#inner')!.dispatchEvent(event);
      await settle();
      return event;
    };
    await settle();
    el.querySelector<HTMLElement>('#inner')!.click();
    await settle();
    expect(el.querySelector('[role="listbox"]')).not.toBeNull();
    // Prevented keydown: the browser sends no `cancel` to the dialog
    expect((await escape()).defaultPrevented).toBe(true);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(host.cancelled).toBe(0);
    await escape();
    expect(host.cancelled).toBe(1);
    expect(host.inner.value).toBe(10);
  });
});

describe('form.css: the select (U39)', () => {
  const css = readFileSync('projects/fmc-ui/styles/form.css', 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
  const bodies = (part: string) =>
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) => m[1].includes(part))
      .map((m) => m[2].replace(/\s+/g, ' '))
      .join(' ');

  it('never cuts an option: no nowrap, no ellipsis, at least 44 px', () => {
    for (const part of ['.fmc-select-option', '.fmc-select-label', '.fmc-select-list']) {
      expect(bodies(part), part).not.toMatch(/nowrap|ellipsis/);
    }
    expect(bodies('.fmc-select-option')).toContain('min-height: 2.75rem');
    expect(bodies('.fmc-select-label')).toContain('overflow-wrap: anywhere');
    expect(bodies('.fmc-select-panel')).toContain('max-width: min(40rem,');
  });

  it('cuts the value of the closed field only, with the room of the arrow', () => {
    expect(bodies('.fmc-select-value')).toContain('text-overflow: ellipsis');
    expect(bodies('.fmc-select-arrow')).toContain('flex: none');
  });

  // Forced colours paint a transparent border: the bar of the active row would be on every row
  it('hides the unused bar of the rows in forced colours', () => {
    expect(css).toMatch(
      /:where\(\.fmc-select-option, \.fmc-combobox-option\)\s*\{\s*border-inline-start-color: Canvas;/,
    );
  });

  it('brings the sheet of the floating panel with it', () => {
    expect(css).toContain("@import './tooltip.css';");
  });
});
