import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FMC_TABLE_TEXTS_EN as T } from '@fmc/ui/texts';
import { FmcDataTable } from './data-table';
import type { FmcColumn, FmcTableOptions } from './table-types';

interface Row {
  id: number;
  name: string;
}

// The warning is once per action for the whole run: a test of it needs a key of its own
let untippedKey = 'archive';

@Component({
  imports: [FmcDataTable],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<fmc-data-table [columns]="columns" [rows]="rows()" [options]="options" />',
})
class Host {
  readonly columns: FmcColumn<Row>[] = [{ key: 'name', label: 'Name', sortable: true }];
  readonly rows = signal<Row[]>([
    { id: 1, name: 'Rossi' },
    { id: 2, name: 'Bianchi' },
  ]);
  readonly options: FmcTableOptions<Row> = {
    canEdit: true,
    canDelete: true,
    deleteDisabledReason: (row) => (row.id === 2 ? 'It has invoices.' : null),
    rowActions: [
      { key: 'send', label: 'Send', icon: 'send', tip: (row) => `Writes to ${row.name}.` },
      { key: untippedKey, label: 'Archive', icon: 'archive' },
    ],
  };
}

describe('suggestions of the buttons of the table (U41)', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;
  let warned: string[];

  const rows = () => [...el.querySelectorAll('tbody tr')];
  const action = (row: number, name: string) =>
    rows()[row].querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const tipOf = (button: Element) => button.getAttribute('aria-description');
  const keyboardFocus = (target: Element) => {
    const matches = target.matches.bind(target);
    vi.spyOn(target, 'matches').mockImplementation((selector: string) =>
      selector === ':focus-visible' ? true : matches(selector),
    );
    target.dispatchEvent(new Event('focusin', { bubbles: true }));
  };

  beforeEach(async () => {
    warned = [];
    vi.spyOn(console, 'warn').mockImplementation((message: string) => warned.push(message));
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  it('gives its own buttons a sentence, and a row action the `tip` of the project', () => {
    expect(tipOf(action(0, T.edit))).toBe(T.editTip);
    expect(tipOf(action(0, T.delete))).toBe(T.deleteTip);
    expect(tipOf(action(0, 'Send'))).toBe('Writes to Rossi.');
    expect(tipOf(action(1, 'Send'))).toBe('Writes to Bianchi.');
  });

  it('gives no bubble to an action without `tip`, and says so once to who develops', async () => {
    expect(action(0, 'Archive').hasAttribute('aria-description')).toBe(false);
    warned.length = 0;
    untippedKey = 'said-once';
    // Two tables, two rows each: one warning
    const tables = [TestBed.createComponent(Host), TestBed.createComponent(Host)];
    await Promise.all(tables.map((table) => table.whenStable()));
    expect(warned).toEqual([expect.stringContaining('"said-once"')]);
    tables.forEach((table) => table.destroy());
  });

  it('gives a button off with a reason only the reason: never two bubbles', () => {
    const off = action(1, T.delete);
    expect(off.disabled).toBe(true);
    expect(off.hasAttribute('aria-description')).toBe(false);
    keyboardFocus(off);
    expect(document.querySelector('.fmc-tip')).toBeNull();
    // The box that holds the reason has a role, so that it is not read as an empty element
    const box = off.closest('.fmc-disabled-reason')!;
    expect(box.getAttribute('role')).toBe('group');
    const described = el.querySelector(`#${box.getAttribute('aria-describedby')}`);
    expect(described?.textContent).toBe('It has invoices.');
  });

  it('keeps the name of a button, and leaves no bubble when its row goes away', async () => {
    const button = action(0, T.edit);
    expect(button.getAttribute('aria-label')).toBe(T.edit);
    keyboardFocus(button);
    expect(document.querySelector('.fmc-tip')?.textContent).toBe(T.editTip);
    fixture.componentInstance.rows.set([]);
    await fixture.whenStable();
    expect(document.querySelector('.fmc-tip')).toBeNull();
  });
});
