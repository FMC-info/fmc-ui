import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { FmcCheckboxField } from './checkbox-field';
import { FmcCheckboxGroupField } from './checkbox-group-field';
import { FmcDateField } from './date-field';
import { FMC_FIELD_HELP_MAX_LENGTH } from './field-base';
import { FmcFileField } from './file-field';
import { FmcNumberField } from './number-field';
import { FmcPasswordField } from './password-field';
import { FmcSelectField } from './select-field';
import { FmcTextField } from './text-field';
import { FmcTextareaField } from './textarea-field';
import { FmcTimeField } from './time-field';

// Aiuto sotto il campo fino a 40 caratteri, oltre nel fumetto del pallino «?» (README, «Aiuto»)

const text = (length: number) => 'a'.repeat(length);

@Component({
  imports: [ReactiveFormsModule, FmcTextField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-text-field
      fieldId="one"
      label="One"
      [help]="help()"
      [tooltip]="tooltip()"
      [labelHidden]="hidden()"
      [formControl]="control"
    />
  `,
})
class Host {
  readonly help = signal<string | null>(null);
  readonly tooltip = signal<string | null>(null);
  readonly hidden = signal(false);
  readonly control = new FormControl<string | null>(null);
}

// Ogni tipo di campo con un aiuto lungo
@Component({
  imports: [
    ReactiveFormsModule,
    FmcTextField,
    FmcTextareaField,
    FmcNumberField,
    FmcPasswordField,
    FmcDateField,
    FmcTimeField,
    FmcSelectField,
    FmcCheckboxField,
    FmcCheckboxGroupField,
    FmcFileField,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-text-field fieldId="f-text" label="Text" [help]="long" [formControl]="text" />
    <fmc-textarea-field fieldId="f-textarea" label="Area" [help]="long" [formControl]="text" />
    <fmc-number-field fieldId="f-number" label="Number" [help]="long" [formControl]="number" />
    <fmc-password-field fieldId="f-password" label="Pass" [help]="long" [formControl]="text" />
    <fmc-date-field fieldId="f-date" label="Date" [help]="long" [formControl]="text" />
    <fmc-time-field fieldId="f-time" label="Time" [help]="long" [formControl]="text" />
    <fmc-select-field
      fieldId="f-select"
      label="Select"
      [help]="long"
      [options]="options"
      [formControl]="number"
    />
    <fmc-checkbox-field fieldId="f-checkbox" label="Check" [help]="long" [formControl]="check" />
    <fmc-checkbox-group-field
      fieldId="f-group"
      label="Group"
      [help]="long"
      [options]="options"
      [formControl]="group"
    />
    <fmc-file-field fieldId="f-file" label="File" [help]="long" [formControl]="file" />
  `,
})
class AllKinds {
  readonly long = text(120);
  readonly options = [{ value: 1, label: 'One' }];
  readonly text = new FormControl<string | null>(null);
  readonly number = new FormControl<number | null>(null);
  readonly check = new FormControl(false);
  readonly group = new FormControl<number[] | null>([]);
  readonly file = new FormControl<File | '' | null>(null);
}

// Un campo con un aiuto lungo dentro una finestra con un form
@Component({
  imports: [ReactiveFormsModule, FmcTextField, FmcFormDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-form-dialog [visible]="true" header="Edit" (cancelled)="cancelled()">
      <fmc-text-field fieldId="inner" label="Inner" [help]="long" [formControl]="inner" />
    </fmc-form-dialog>
  `,
})
class DialogHost {
  readonly long = text(120);
  readonly inner = new FormControl<string | null>(null);
  cancelled: () => void = () => undefined;
}

describe('field help: under the field up to 40 characters, in the bubble beyond', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const input = () => el.querySelector<HTMLInputElement>('#one')!;
  const helpEl = () => el.querySelector('.fmc-field-help');
  const bubble = () => el.querySelector<HTMLElement>('#one-tip');
  const dot = () => el.querySelector<HTMLButtonElement>('.fmc-field-tip-button');
  const describedBy = () => input().getAttribute('aria-describedby');

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await settle();
  });

  afterEach(() => vi.restoreAllMocks());

  it('has one named limit, 40', () => {
    expect(FMC_FIELD_HELP_MAX_LENGTH).toBe(40);
  });

  it('keeps a help of exactly 40 characters under the field', async () => {
    host.help.set(text(40));
    await settle();
    expect(helpEl()!.textContent).toBe(text(40));
    expect(dot()).toBeNull();
    expect(describedBy()).toBe('one-help');
  });

  it('moves a help of 41 characters into the bubble of the dot', async () => {
    host.help.set(text(41));
    await settle();
    expect(helpEl()).toBeNull();
    expect(dot()!.getAttribute('aria-label')).toBe('More information about One');
    expect(bubble()!.textContent).toBe(text(41));
    expect(bubble()!.getAttribute('role')).toBe('tooltip');
    expect(describedBy()).toBe('one-tip');
  });

  it('does not count the spaces at the sides', async () => {
    host.help.set(`   ${text(40)}  `);
    await settle();
    expect(helpEl()!.textContent).toBe(text(40));
    expect(dot()).toBeNull();
    host.help.set(` ${text(41)} `);
    await settle();
    expect(helpEl()).toBeNull();
    expect(bubble()!.textContent).toBe(text(41));
  });

  it('counts characters, not code units', async () => {
    host.help.set('😀'.repeat(40));
    await settle();
    expect(helpEl()).not.toBeNull();
    host.help.set('😀'.repeat(41));
    await settle();
    expect(helpEl()).toBeNull();
    expect(dot()).not.toBeNull();
  });

  it('shows nothing for a help of only spaces', async () => {
    host.help.set('    ');
    await settle();
    expect(helpEl()).toBeNull();
    expect(dot()).toBeNull();
    expect(describedBy()).toBeNull();
  });

  it('puts tooltip and long help in one dot, one after the other', async () => {
    host.tooltip.set('Only the staff reads this.');
    host.help.set(text(60));
    await settle();
    expect(el.querySelectorAll('.fmc-field-tip-button')).toHaveLength(1);
    expect(el.querySelectorAll('.fmc-field-tip-bubble')).toHaveLength(1);
    expect(bubble()!.textContent).toBe(`Only the staff reads this.\n${text(60)}`);
    expect(helpEl()).toBeNull();
    expect(describedBy()).toBe('one-tip');
  });

  it('does not repeat a tooltip equal to the long help', async () => {
    host.tooltip.set(text(60));
    host.help.set(` ${text(60)} `);
    await settle();
    expect(bubble()!.textContent).toBe(text(60));
  });

  it('keeps a short help under the field next to a tooltip', async () => {
    host.tooltip.set('Only the staff reads this.');
    host.help.set('Work address');
    await settle();
    expect(helpEl()!.textContent).toBe('Work address');
    expect(bubble()!.textContent).toBe('Only the staff reads this.');
    expect(describedBy()).toBe('one-help one-tip');
  });

  it('points aria-describedby only at elements that exist, and leaves no id unused', async () => {
    const check = () => {
      const ids = (describedBy() ?? '').split(' ').filter(Boolean);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(el.querySelector(`[id="${id}"]`), id).not.toBeNull();
      for (const own of el.querySelectorAll('[id$="-help"], [id$="-tip"]')) {
        expect(ids, own.id).toContain(own.id);
      }
    };
    for (const [help, tooltip] of [
      [null, null],
      ['Short', null],
      [text(80), null],
      [text(80), 'Tooltip'],
      ['Short', 'Tooltip'],
      [text(80), text(80)],
    ] as const) {
      host.help.set(help);
      host.tooltip.set(tooltip);
      await settle();
      check();
    }
  });

  it('recomputes when the text changes while the page is open', async () => {
    host.help.set('Short help');
    await settle();
    expect(helpEl()).not.toBeNull();
    expect(dot()).toBeNull();
    host.help.set(text(100));
    await settle();
    expect(helpEl()).toBeNull();
    expect(bubble()!.textContent).toBe(text(100));
    expect(describedBy()).toBe('one-tip');
    host.help.set('Corto');
    await settle();
    expect(helpEl()!.textContent).toBe('Corto');
    expect(dot()).toBeNull();
    expect(bubble()).toBeNull();
    expect(describedBy()).toBe('one-help');
  });

  it('gives a field without a visible label a dot too', async () => {
    host.hidden.set(true);
    host.help.set(text(100));
    await settle();
    expect(el.querySelector('.fmc-field-label-hidden')).not.toBeNull();
    expect(dot()!.closest('.fmc-field-label-row')).not.toBeNull();
    expect(describedBy()).toBe('one-tip');
  });

  describe('the dot', () => {
    const press = async (target: HTMLElement, pointerType: string) => {
      const down = new Event('pointerdown');
      Object.defineProperty(down, 'pointerType', { value: pointerType });
      target.dispatchEvent(down);
      target.click();
      await fixture.whenStable();
    };
    const open = () => bubble()!.classList.contains('fmc-field-tip-open');

    beforeEach(async () => {
      host.help.set(text(120));
      await settle();
    });

    it('opens with focus, mouse and touch, and is described even when closed', async () => {
      expect(open()).toBe(false);
      expect(bubble()!.textContent).toBe(text(120));
      dot()!.dispatchEvent(new Event('focus'));
      await fixture.whenStable();
      expect(open()).toBe(true);
      dot()!.dispatchEvent(new Event('blur'));
      await fixture.whenStable();
      expect(open()).toBe(false);
      dot()!.dispatchEvent(new Event('mouseenter'));
      await fixture.whenStable();
      expect(open()).toBe(true);
      await press(dot()!, 'touch');
      expect(open()).toBe(false);
    });

    it('closes with a touch outside the dot', async () => {
      dot()!.dispatchEvent(new Event('focus'));
      await fixture.whenStable();
      expect(open()).toBe(true);
      // Dentro il pallino o il fumetto non chiude
      bubble()!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await fixture.whenStable();
      expect(open()).toBe(true);
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await fixture.whenStable();
      expect(open()).toBe(false);
    });

    it('opens below the dot when there is no room above, and moves inside the screen', async () => {
      const width = window.innerWidth;
      window.innerWidth = 390;
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const bubbleBox = this.classList.contains('fmc-field-tip-bubble');
        const rect = bubbleBox
          ? { top: -20, bottom: 100, left: 200, right: 500, width: 300, height: 120 }
          : { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
        return { ...rect, x: rect.left, y: rect.top, toJSON: () => rect } as DOMRect;
      });
      try {
        dot()!.dispatchEvent(new Event('focus'));
        await fixture.whenStable();
        expect(bubble()!.classList.contains('fmc-field-tip-below')).toBe(true);
        // 500 sporge di 118 px oltre i 382 consentiti
        expect(bubble()!.style.translate).toBe('-118px');
      } finally {
        window.innerWidth = width;
      }
    });

    it('stays above and still when there is room', async () => {
      dot()!.dispatchEvent(new Event('focus'));
      await fixture.whenStable();
      expect(bubble()!.classList.contains('fmc-field-tip-below')).toBe(false);
      expect(bubble()!.style.translate || '').toBe('');
    });
  });
});

describe('field help on every type of field', () => {
  it('puts a long help in the bubble and describes the control with it', async () => {
    const fixture = TestBed.createComponent(AllKinds);
    const el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    for (const kind of [
      'text',
      'textarea',
      'number',
      'password',
      'date',
      'time',
      'select',
      'checkbox',
      'group',
      'file',
    ]) {
      const id = `f-${kind}`;
      expect(el.querySelector(`[id="${id}-tip"]`)!.textContent, kind).toBe(text(120));
      expect(el.querySelector(`[id="${id}-help"]`), kind).toBeNull();
      expect(el.querySelector(`[aria-describedby~="${id}-tip"]`), kind).not.toBeNull();
      expect(el.querySelector(`[aria-describedby~="${id}-help"]`), kind).toBeNull();
    }
  });

  it('keeps the name of the checkbox group to its label, without the dot', async () => {
    const fixture = TestBed.createComponent(AllKinds);
    const el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    const group = el.querySelector('fmc-checkbox-group-field fieldset')!;
    expect(group.querySelector('.fmc-field-tip-button')).not.toBeNull();
    expect(group.getAttribute('aria-labelledby')).toBe('f-group-label');
    expect(el.querySelector('[id="f-group-label"]')!.textContent!.trim()).toBe('Group');
    expect(el.querySelector('[id="f-group-label"] .fmc-field-tip-button')).toBeNull();
  });
});

// Un genitore che scorre e stretto: il fumetto si restringe e si sposta nella sua area
@Component({
  imports: [ReactiveFormsModule, FmcTextField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<div id="scroller" style="overflow-x: auto; overflow-y: auto">
    <fmc-text-field fieldId="n" label="Narrow" [help]="long" [formControl]="control" />
  </div>`,
})
class NarrowHost {
  readonly long = text(120);
  readonly control = new FormControl<string | null>(null);
}

describe('field help: placement of the bubble', () => {
  type Box = { top: number; bottom: number; left: number; right: number };
  const box = (b: Box) =>
    ({
      ...b,
      x: b.left,
      y: b.top,
      width: b.right - b.left,
      height: b.bottom - b.top,
      toJSON: () => b,
    }) as DOMRect;
  const zero: Box = { top: 0, bottom: 0, left: 0, right: 0 };
  let innerWidth: number;
  let innerHeight: number;

  const measure = (boxes: { bubble: Box; dot?: Box; scroller?: Box }) =>
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.classList.contains('fmc-field-tip-bubble')) return box(boxes.bubble);
      if (this.classList.contains('fmc-field-tip-button')) return box(boxes.dot ?? zero);
      if (this.id === 'scroller') return box(boxes.scroller ?? zero);
      return box(zero);
    });

  beforeEach(() => {
    innerWidth = window.innerWidth;
    innerHeight = window.innerHeight;
  });
  afterEach(() => {
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
    vi.restoreAllMocks();
  });

  const openTip = async (fixture: ComponentFixture<unknown>) => {
    const el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    el.querySelector('.fmc-field-tip-button')!.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    return el.querySelector<HTMLElement>('.fmc-field-tip-bubble')!;
  };

  it('goes below when there is more room below than above', async () => {
    window.innerHeight = 600;
    measure({
      bubble: { top: -20, bottom: 100, left: 10, right: 290 },
      dot: { top: 10, bottom: 30, left: 0, right: 0 },
    });
    const bubble = await openTip(TestBed.createComponent(AllKinds));
    expect(bubble.classList.contains('fmc-field-tip-below')).toBe(true);
  });

  it('stays above when below is no better, even if it does not fully fit', async () => {
    window.innerHeight = 150;
    measure({
      bubble: { top: -20, bottom: 100, left: 10, right: 290 },
      dot: { top: 100, bottom: 120, left: 0, right: 0 },
    });
    const bubble = await openTip(TestBed.createComponent(AllKinds));
    expect(bubble.classList.contains('fmc-field-tip-below')).toBe(false);
  });

  it('inside a narrow scrolling parent, narrows and shifts the bubble to its area', async () => {
    window.innerWidth = 1024;
    measure({
      bubble: { top: 50, bottom: 150, left: 150, right: 450 },
      scroller: { top: 0, bottom: 600, left: 20, right: 220 },
    });
    const bubble = await openTip(TestBed.createComponent(NarrowHost));
    // 200 px di area meno 8 + 8 di margine
    expect(bubble.style.maxWidth).toBe('184px');
    // A sinistra: il bordo dell'area (20) più il margine (8) meno 150
    expect(bubble.style.translate).toBe('-122px');
    expect(bubble.classList.contains('fmc-field-tip-below')).toBe(false);
  });

  // Safari non dà il focus a un pulsante cliccato: il solo clic deve misurare come il focus
  it('is measured also when a click opens it without hover or focus', async () => {
    window.innerWidth = 390;
    measure({ bubble: { top: 50, bottom: 150, left: 200, right: 480 } });
    const fixture = TestBed.createComponent(AllKinds);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector('.fmc-field-tip-button')!.dispatchEvent(new Event('click'));
    await fixture.whenStable();
    const bubble = el.querySelector<HTMLElement>('.fmc-field-tip-bubble')!;
    expect(bubble.classList.contains('fmc-field-tip-open')).toBe(true);
    // 480 sporge di 98 px oltre i 382 consentiti
    expect(bubble.style.translate).toBe('-98px');
  });

  it('removes its listeners when destroyed with the bubble open', async () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const fixture = TestBed.createComponent(AllKinds);
    await openTip(fixture);
    const added = add.mock.calls.filter(([type]) => type === 'keydown' || type === 'pointerdown');
    expect(added.map(([type]) => type).sort()).toEqual(['keydown', 'pointerdown']);
    fixture.destroy();
    for (const [type, handler] of added) {
      expect(remove).toHaveBeenCalledWith(type, handler, true);
    }
    const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(false);
  });
});

@Component({
  imports: [ReactiveFormsModule, FmcFileField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<fmc-file-field
    fieldId="doc"
    label="Doc"
    [help]="long"
    limitText="Maximum 5 MB, formats: PDF, JPG or PNG, up to ten pages."
    [formControl]="file"
  />`,
})
class FileHost {
  readonly long = text(120);
  readonly file = new FormControl<File | '' | null>(null);
}

describe('file field: limits stay under the button', () => {
  it('shows limitText under the field whatever its length, apart from a long help in the bubble', async () => {
    const fixture = TestBed.createComponent(FileHost);
    const el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    expect(el.querySelector('[id="doc-limit"]')!.textContent).toContain('Maximum 5 MB');
    expect(el.querySelector('[id="doc-tip"]')!.textContent).toBe(text(120));
    expect(el.querySelector('#doc')!.getAttribute('aria-describedby')).toBe('doc-tip doc-limit');
  });
});

describe('field help in a dialog', () => {
  it('closes only the bubble with Esc, then the dialog on the next Esc', async () => {
    const fixture = TestBed.createComponent(DialogHost);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled = cancelled;
    const tip = root.querySelector<HTMLButtonElement>('.fmc-field-tip-button')!;
    tip.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    expect(root.querySelector('.fmc-field-tip-open')).not.toBeNull();
    const field = root.querySelector<HTMLInputElement>('#inner')!;
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    field.dispatchEvent(esc);
    await fixture.whenStable();
    expect(esc.defaultPrevented).toBe(true);
    expect(root.querySelector('.fmc-field-tip-open')).toBeNull();
    expect(cancelled).not.toHaveBeenCalled();
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(cancelled).toHaveBeenCalledTimes(1);
    root.remove();
  });
});
