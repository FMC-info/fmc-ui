import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FmcFormDialog } from '@fmc/ui/dialog';
import { FmcAutocompleteField } from './autocomplete-field';
import { fmcFold } from './combobox-base';
import { FMC_SEARCH_FIELD_TEXTS, FMC_SEARCH_FIELD_TEXTS_EN } from '@fmc/ui/texts';
import type { FmcOption } from './select-field';

@Component({
  imports: [ReactiveFormsModule, FmcAutocompleteField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div (keydown.escape)="outerEscape()">
      <form (submit)="$event.preventDefault(); submitted = submitted + 1">
        <fmc-autocomplete-field
          fieldId="client"
          label="Client"
          help="Pick one"
          [options]="options()"
          [maxRows]="maxRows()"
          [required]="required()"
          [loading]="loading()"
          [serverFiltered]="serverFiltered()"
          (typedChange)="typed.push($event)"
          [formControl]="client"
        />
      </form>
    </div>
  `,
})
class Host {
  readonly client = new FormControl<number | null>(null);
  readonly options = signal<FmcOption<number>[]>([
    { value: 1, label: 'Perù Mario' },
    { value: 2, label: 'Rossi Anna' },
    { value: 3, label: 'Verdi Éva' },
    { value: 4, label: 'Annalisa Rossi' },
    { value: 5, label: 'Neri Luca', disabled: true },
  ]);
  readonly maxRows = signal(10);
  readonly required = signal(false);
  readonly loading = signal(false);
  readonly serverFiltered = signal(false);
  readonly typed: string[] = [];
  submitted = 0;
  outerEscapes = 0;
  outerEscape(): void {
    this.outerEscapes++;
  }
}

@Component({
  imports: [ReactiveFormsModule, FmcAutocompleteField, FmcFormDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-form-dialog [visible]="true" header="Edit" (cancelled)="cancelled()">
      <fmc-autocomplete-field
        fieldId="inner"
        label="Inner"
        [options]="[{ value: 1, label: 'One' }]"
        [formControl]="inner"
      />
    </fmc-form-dialog>
  `,
})
class DialogHost {
  readonly inner = new FormControl<number | null>(null);
  cancelled: () => void = () => undefined;
}

describe('fmcFold', () => {
  it('drops accents, case and extra spaces', () => {
    expect(fmcFold('  PERÙ   Mario ')).toBe('peru mario');
    expect(fmcFold('Éva')).toBe('eva');
  });
});

describe('fmc-autocomplete-field', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const input = () => el.querySelector<HTMLInputElement>('#client')!;
  const rows = () =>
    [...el.querySelectorAll('[role="option"]')].map((option) => option.textContent!.trim());
  const options = () => [...el.querySelectorAll<HTMLElement>('[role="option"]')];
  const errorText = () => el.querySelector('.fmc-field-error')?.textContent?.trim() ?? null;

  const typeText = async (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const press = async (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    input().dispatchEvent(event);
    await fixture.whenStable();
    return event;
  };
  const leave = async () => {
    input().dispatchEvent(new Event('blur'));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('is a combobox with a closed list at first', () => {
    expect(input().getAttribute('role')).toBe('combobox');
    expect(input().getAttribute('aria-autocomplete')).toBe('list');
    expect(input().getAttribute('autocomplete')).toBe('off');
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().getAttribute('aria-controls')).toBeNull();
    expect(input().getAttribute('aria-activedescendant')).toBeNull();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    // Il pallino dell'aiuto e l'etichetta funzionano come negli altri campi
    expect(el.querySelector('label')!.getAttribute('for')).toBe('client');
    expect(input().getAttribute('aria-describedby')).toBe('client-help');
  });

  it('filters while typing, ignoring accents and case, prefix matches first', async () => {
    await typeText('PERU');
    expect(rows()).toEqual(['Perù Mario']);
    await typeText('eva');
    expect(rows()).toEqual(['Verdi Éva']);
    await typeText('ross');
    expect(rows()).toEqual(['Rossi Anna', 'Annalisa Rossi']);
  });

  it('opens an ARIA listbox tied to the input with the first row active', async () => {
    await typeText('ross');
    const listbox = el.querySelector('[role="listbox"]')!;
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(input().getAttribute('aria-controls')).toBe(listbox.id);
    expect(listbox.getAttribute('aria-label')).toBe('Client');
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[0].id);
    expect(options()[0].getAttribute('aria-selected')).toBe('true');
    expect(options()[1].getAttribute('aria-selected')).toBe('false');
    expect(options()[0].id).toBe('client-opt-0');
  });

  it('moves the active row with the arrows, around, and opens with the arrow when closed', async () => {
    const down = await press('ArrowDown');
    expect(down.defaultPrevented).toBe(true);
    expect(rows()).toHaveLength(4 + 1);
    expect(input().getAttribute('aria-activedescendant')).toBe('client-opt-0');
    await press('ArrowDown');
    expect(input().getAttribute('aria-activedescendant')).toBe('client-opt-1');
    await press('ArrowUp');
    await press('ArrowUp');
    // dalla prima si torna all'ultima riga che si può scegliere, saltando «Neri Luca» (disabilitata)
    expect(input().getAttribute('aria-activedescendant')).toBe('client-opt-3');
    await press('ArrowDown');
    expect(input().getAttribute('aria-activedescendant')).toBe('client-opt-0');
    expect(options()[4].getAttribute('aria-disabled')).toBe('true');
  });

  it('chooses the active row with Enter without submitting the form', async () => {
    await typeText('rossi');
    await press('ArrowDown');
    const enter = await press('Enter');
    expect(enter.defaultPrevented).toBe(true);
    expect(host.submitted).toBe(0);
    // la seconda riga di «rossi» è «Annalisa Rossi» (id 4)
    expect(host.client.value).toBe(4);
    expect(input().value).toBe('Annalisa Rossi');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(input().getAttribute('aria-expanded')).toBe('false');
  });

  it('chooses with a click and keeps the focus on the field', async () => {
    await typeText('verdi');
    const popup = el.querySelector('.fmc-combobox-popup')!;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    options()[0].dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(popup).not.toBeNull();
    options()[0].click();
    await fixture.whenStable();
    expect(host.client.value).toBe(3);
    expect(input().value).toBe('Verdi Éva');
  });

  it('keeps the type of the option value (a number stays a number)', async () => {
    await typeText('mario');
    await press('Enter');
    expect(host.client.value).toBe(1);
    expect(typeof host.client.value).toBe('number');
  });

  it('does not choose a disabled row', async () => {
    await typeText('neri');
    expect(rows()).toEqual(['Neri Luca']);
    expect(input().getAttribute('aria-activedescendant')).toBeNull();
    options()[0].click();
    await fixture.whenStable();
    expect(host.client.value).toBeNull();
  });

  it('closes the list with Esc and does not pass the event on; closed, Esc is left alone', async () => {
    await typeText('ross');
    const esc = await press('Escape');
    expect(esc.defaultPrevented).toBe(true);
    expect(host.outerEscapes).toBe(0);
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    const again = await press('Escape');
    expect(again.defaultPrevented).toBe(false);
    expect(host.outerEscapes).toBe(1);
  });

  it('shows a message when nothing matches', async () => {
    await typeText('zzz');
    expect(rows()).toEqual([]);
    expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain('No results');
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('[role="status"]')!.textContent).toBe('No results');
  });

  it('announces how many results there are', async () => {
    await typeText('ross');
    expect(el.querySelector('[role="status"]')!.textContent).toBe(
      'Results available: 2. Use the up and down arrows to browse.',
    );
  });

  it('shows at most maxRows rows and says there are more', async () => {
    host.maxRows.set(2);
    await fixture.whenStable();
    await press('ArrowDown');
    expect(rows()).toHaveLength(2);
    expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain(
      'Only the first 2 are shown',
    );
  });

  describe('text that is not an option', () => {
    beforeEach(async () => {
      host.client.setValue(2);
      await fixture.whenStable();
    });

    it('shows the chosen option and writes the form value into the field', () => {
      expect(input().value).toBe('Rossi Anna');
    });

    it('gives an error on leaving, keeps the value and the text', async () => {
      await typeText('zzz');
      expect(host.client.value).toBe(2);
      expect(host.client.errors).toBeNull();
      await leave();
      expect(host.client.errors).toEqual({ autocompleteNoMatch: true });
      expect(host.client.value).toBe(2);
      expect(input().value).toBe('zzz');
      expect(errorText()).toContain('Choose one of the options in the list.');
      expect(input().getAttribute('aria-invalid')).toBe('true');
      expect(input().getAttribute('aria-describedby')).toContain('client-error');
    });

    it('also at Enter with no active row, so a submit sees the error', async () => {
      await typeText('zzz');
      await press('Enter');
      expect(host.client.errors).toEqual({ autocompleteNoMatch: true });
    });

    it('clears the error as soon as the user writes again', async () => {
      await typeText('zzz');
      await leave();
      await typeText('ross');
      expect(host.client.errors).toBeNull();
      expect(host.client.value).toBe(2);
    });

    it('is cleared by a value the form writes (reset)', async () => {
      await typeText('zzz');
      await leave();
      host.client.reset();
      await fixture.whenStable();
      expect(host.client.errors).toBeNull();
      expect(input().value).toBe('');
      expect(errorText()).toBeNull();
    });
  });

  it('chooses the option whose text is written in full when the field is left', async () => {
    await typeText('verdi ÉVA');
    await leave();
    expect(host.client.value).toBe(3);
    expect(host.client.errors).toBeNull();
    expect(input().value).toBe('Verdi Éva');
  });

  it('empties the value when the text is emptied (clearable)', async () => {
    host.client.setValue(2);
    await fixture.whenStable();
    await typeText('');
    expect(host.client.value).toBeNull();
    await leave();
    expect(input().value).toBe('');
    expect(host.client.errors).toBeNull();
  });

  it('with Validators.required, an emptied field gives the required error of a select', async () => {
    host.client.addValidators(Validators.required);
    host.client.setValue(2);
    await fixture.whenStable();
    await typeText('');
    await leave();
    expect(errorText()).toContain('Choose an option.');
  });

  it('marks required and reflects read-only and disabled', async () => {
    host.required.set(true);
    await fixture.whenStable();
    expect(input().getAttribute('aria-required')).toBe('true');
    expect(el.querySelector('.fmc-field-required')).not.toBeNull();

    host.client.disable();
    await fixture.whenStable();
    expect(input().disabled).toBe(true);
    host.client.enable();
    await fixture.whenStable();
    expect(input().disabled).toBe(false);
  });

  it('shows the option once the options arrive after the value', async () => {
    host.options.set([]);
    await fixture.whenStable();
    host.client.setValue(3);
    await fixture.whenStable();
    expect(input().value).toBe('');
    host.options.set([{ value: 3, label: 'Verdi Éva' }]);
    await fixture.whenStable();
    expect(input().value).toBe('Verdi Éva');
    expect(host.client.value).toBe(3);
  });

  it('opens on the chosen option when opened with the arrow', async () => {
    host.client.setValue(2);
    await fixture.whenStable();
    await press('ArrowDown');
    expect(input().getAttribute('aria-activedescendant')).toBe('client-opt-1');
  });

  describe('options asked to a server', () => {
    const activeRow = () => input().getAttribute('aria-activedescendant');
    const answer = async (options: FmcOption<number>[]) => {
      host.options.set(options);
      host.loading.set(false);
      await fixture.whenStable();
    };

    beforeEach(async () => {
      host.options.set([]);
      await fixture.whenStable();
    });

    it('gives the text as it is written, also emptied', async () => {
      await typeText('Ro');
      await typeText('');
      expect(host.typed).toEqual(['Ro', '']);
    });

    it('does not give a text that the form or a choice writes', async () => {
      await answer([{ value: 2, label: 'Rossi Anna' }]);
      host.client.setValue(2);
      await fixture.whenStable();
      await press('ArrowDown');
      await press('Enter');
      expect(host.typed).toEqual([]);
    });

    it('says and announces the loading instead of «no results»', async () => {
      host.loading.set(true);
      await typeText('ross');
      expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain('Searching…');
      expect(el.querySelector('[role="status"]')!.textContent).toBe('Searching…');
    });

    it('says the loading under the rows already there', async () => {
      await answer([{ value: 2, label: 'Rossi Anna' }]);
      host.loading.set(true);
      await typeText('ross');
      expect(rows()).toEqual(['Rossi Anna']);
      expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain('Searching…');
    });

    it('makes the first option active when it arrives, and Enter chooses it', async () => {
      host.loading.set(true);
      await typeText('ross');
      expect(activeRow()).toBeNull();

      await answer([
        { value: 2, label: 'Rossi Anna' },
        { value: 4, label: 'Annalisa Rossi' },
      ]);
      expect(activeRow()).toBe('client-opt-0');

      const enter = await press('Enter');
      expect(enter.defaultPrevented).toBe(true);
      expect(host.client.value).toBe(2);
    });

    it('shows with serverFiltered every option in the order received', async () => {
      // Found by the server on a field that is not in the label
      const found = [
        { value: 7, label: 'Neri Luca' },
        { value: 2, label: 'Rossi Anna' },
      ];
      await typeText('via po');
      await answer(found);
      expect(rows()).toEqual([]);
      host.serverFiltered.set(true);
      await fixture.whenStable();
      expect(rows()).toEqual(['Neri Luca', 'Rossi Anna']);
      expect(activeRow()).toBe('client-opt-0');
    });

    it('keeps with serverFiltered the limit of maxRows', async () => {
      host.serverFiltered.set(true);
      host.maxRows.set(1);
      await typeText('zzz');
      await answer([
        { value: 1, label: 'One' },
        { value: 2, label: 'Two' },
      ]);
      expect(rows()).toEqual(['One']);
      expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain('Only the first 1');
    });

    it('has with serverFiltered no active row of an older text, until new options come', async () => {
      const found = () => [{ value: 2, label: 'Rossi Anna' }];
      host.serverFiltered.set(true);
      await answer(found());
      await typeText('ver');
      expect(rows()).toEqual(['Rossi Anna']);
      expect(activeRow()).toBeNull();

      // Also when the new answer has the same options
      await answer(found());
      expect(activeRow()).toBe('client-opt-0');
    });

    it('only stops Enter with serverFiltered while loading, also with older rows', async () => {
      host.serverFiltered.set(true);
      await answer([{ value: 2, label: 'Rossi Anna' }]);
      host.loading.set(true);
      await typeText('verdi');
      // Also on a row reached with the arrows
      await press('ArrowDown');
      const enter = await press('Enter');
      expect(enter.defaultPrevented).toBe(true);
      expect(host.client.value).toBeNull();
      expect(host.client.errors).toBeNull();
    });

    it('only stops Enter while loading with no rows: no error and no send', async () => {
      host.loading.set(true);
      await typeText('ross');
      const enter = await press('Enter');
      expect(enter.defaultPrevented).toBe(true);
      expect(host.client.errors).toBeNull();
      expect(errorText()).toBeNull();
    });

    it('takes the option written in full when it arrives after the field was left', async () => {
      host.loading.set(true);
      await typeText('rossi anna');
      await leave();
      expect(host.client.errors).toEqual({ autocompleteNoMatch: true });

      await answer([{ value: 2, label: 'Rossi Anna' }]);
      expect(host.client.value).toBe(2);
      expect(host.client.errors).toBeNull();
      expect(errorText()).toBeNull();
      expect(input().value).toBe('Rossi Anna');
    });

    it('keeps the error when what arrives does not have the text written', async () => {
      host.loading.set(true);
      await typeText('ross');
      await leave();
      await answer([{ value: 2, label: 'Rossi Anna' }]);
      expect(host.client.value).toBeNull();
      expect(host.client.errors).toEqual({ autocompleteNoMatch: true });
    });

    it('keeps the label of the value when a late answer has not its option', async () => {
      await answer([{ value: 2, label: 'Rossi Anna' }]);
      await typeText('ross');
      await press('Enter');
      await answer([{ value: 9, label: 'Bianchi Ugo' }]);
      expect(host.client.value).toBe(2);
      expect(input().value).toBe('Rossi Anna');

      // Another value without an option has no label of the one before
      host.client.setValue(5);
      await fixture.whenStable();
      expect(input().value).toBe('');
    });

    it('goes back to the first option with other options, not with the same ones again', async () => {
      const two = () => [
        { value: 2, label: 'Rossi Anna' },
        { value: 4, label: 'Annalisa Rossi' },
      ];
      await typeText('ross');
      await answer(two());
      await press('ArrowDown');
      await answer(two());
      expect(activeRow()).toBe('client-opt-1');

      await answer([{ value: 6, label: 'Rosso Bruno' }, ...two()]);
      expect(activeRow()).toBe('client-opt-0');
    });
  });

  it('uses the texts of the project from FMC_SEARCH_FIELD_TEXTS', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FMC_SEARCH_FIELD_TEXTS,
          useValue: {
            ...FMC_SEARCH_FIELD_TEXTS_EN,
            noResults: 'Nessun risultato',
            noMatch: 'Scegli una voce dell’elenco.',
          },
        },
      ],
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    await typeText('zzz');
    expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain('Nessun risultato');
    await leave();
    expect(errorText()).toContain('Scegli una voce dell’elenco.');
  });

  it('inside a dialog, Esc closes only the list: the dialog stays until the second Esc', async () => {
    TestBed.resetTestingModule();
    const dialogFixture = TestBed.createComponent(DialogHost);
    await dialogFixture.whenStable();
    const root = dialogFixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    const cancelled = vi.fn();
    dialogFixture.componentInstance.cancelled = cancelled;
    const field = root.querySelector<HTMLInputElement>('#inner')!;
    field.value = 'on';
    field.dispatchEvent(new Event('input'));
    await dialogFixture.whenStable();
    expect(root.querySelector('[role="listbox"]')).not.toBeNull();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    field.dispatchEvent(esc);
    await dialogFixture.whenStable();
    expect(esc.defaultPrevented).toBe(true);
    expect(root.querySelector('[role="listbox"]')).toBeNull();
    expect(cancelled).not.toHaveBeenCalled();
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await dialogFixture.whenStable();
    expect(cancelled).toHaveBeenCalledTimes(1);
    root.remove();
  });
});
