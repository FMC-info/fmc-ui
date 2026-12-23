import { TestBed } from '@angular/core/testing';

/**
 * A `fmc-select-field` or a `fmc-autocomplete-field`: its element, its combobox, anything that
 * holds exactly one of them, or a CSS selector of one of these, searched in the document.
 */
export type FmcOptionField = Element | string;

/**
 * Chooses an option by its text (the whole text, or a RegExp), as a click would: it opens the list,
 * picks and leaves the list closed. An autocomplete that does not show the option among its first
 * rows gets the text typed first (only with a text, not a RegExp).
 *
 * Synchronous, also in a zoneless test: it draws what is pending with `TestBed.tick()` before and
 * after, so no `detectChanges()` and no wait is needed for the field. What the choice starts (a
 * request, a timer) is up to the test, as with any click.
 */
export function chooseOption(field: FmcOptionField, label: string | RegExp): void {
  const combobox = comboboxOf(field);
  const opened = open(combobox);
  let options = optionsOf(combobox);
  let found = options.find((option) => matches(option, label));
  if (!found && combobox instanceof HTMLInputElement && typeof label === 'string') {
    combobox.value = label;
    combobox.dispatchEvent(new Event('input', { bubbles: true }));
    TestBed.tick();
    options = optionsOf(combobox);
    found = options.find((option) => matches(option, label));
  }
  const problem = !found
    ? `no option «${label}»; the list has: ${options.map(textOf).join(', ') || 'nothing'}`
    : found.getAttribute('aria-disabled') === 'true'
      ? `the option «${label}» is disabled`
      : null;
  if (problem) {
    if (opened) close(combobox);
    throw new Error(`chooseOption: ${problem}`);
  }
  found!.click();
  TestBed.tick();
}

/**
 * The texts of the options, in the order shown; it opens the list and closes it again. For an
 * autocomplete, only the rows it shows (`maxRows`). The field must not be disabled or read-only.
 */
export function optionLabels(field: FmcOptionField): string[] {
  const combobox = comboboxOf(field);
  const opened = open(combobox);
  const labels = optionsOf(combobox).map(textOf);
  if (opened) close(combobox);
  return labels;
}

function comboboxOf(field: FmcOptionField): HTMLElement {
  TestBed.tick();
  const element = typeof field === 'string' ? document.querySelector(field) : field;
  if (!element) throw new Error(`no element matches «${String(field)}»`);
  const found = element.matches('[role="combobox"]')
    ? [element]
    : Array.from(element.querySelectorAll('[role="combobox"]'));
  if (found.length !== 1) {
    throw new Error(`${found.length} comboboxes in the element: give the one field`);
  }
  return found[0] as HTMLElement;
}

/** True when this call opened the list. */
function open(combobox: HTMLElement): boolean {
  if (combobox.getAttribute('aria-expanded') === 'true') return false;
  if (combobox.matches(':disabled') || combobox.getAttribute('aria-readonly') === 'true') {
    throw new Error('the field is disabled or read-only: its list does not open');
  }
  combobox.click();
  TestBed.tick();
  return true;
}

// Esc only where there is a list to close: otherwise a window around the field would take it
function close(combobox: HTMLElement): void {
  if (!combobox.parentElement?.querySelector('[role="listbox"], .fmc-combobox-popup')) return;
  combobox.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  );
  TestBed.tick();
}

// The list stands beside its combobox, also while the fixture is not in the document
function optionsOf(combobox: HTMLElement): HTMLElement[] {
  return Array.from(combobox.parentElement?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
}

function textOf(option: Element): string {
  return (option.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function matches(option: Element, label: string | RegExp): boolean {
  if (typeof label === 'string') return textOf(option) === label.replace(/\s+/g, ' ').trim();
  label.lastIndex = 0;
  return label.test(textOf(option));
}
