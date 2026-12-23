import { TestBed } from '@angular/core/testing';

/**
 * A `fmc-date-field` of a date without time: its element, its input, anything that holds exactly
 * one of them, or a CSS selector of one of these, searched in the document.
 */
export type FmcDateFieldRef = Element | string;

const INPUT = 'input.fmc-date-input';

/**
 * Writes in the date field as a person would, without opening the calendar. `value` is an ISO date
 * (`2026-03-05`, the same in every language) or the text the person would type (`5/3/2026`, also a
 * wrong one, to test the errors); `null` empties the field. A good date ends up in the format of
 * the page. Like `chooseOption`, it does not mark the control as touched.
 *
 * Synchronous, also in a zoneless test: it draws what is pending with `TestBed.tick()` before and
 * after.
 */
export function setDateField(field: FmcDateFieldRef, value: string | null): void {
  const input = inputOf(field);
  if (input.disabled || input.readOnly) {
    throw new Error('setDateField: the field is disabled or read-only: it takes no text');
  }
  input.value = value ?? '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  TestBed.tick();
}

function inputOf(field: FmcDateFieldRef): HTMLInputElement {
  TestBed.tick();
  const element = typeof field === 'string' ? document.querySelector(field) : field;
  if (!element) throw new Error(`setDateField: no element matches «${String(field)}»`);
  const found = element.matches(INPUT) ? [element] : Array.from(element.querySelectorAll(INPUT));
  if (found.length !== 1) {
    throw new Error(`setDateField: ${found.length} date fields in the element: give the one field`);
  }
  return found[0] as HTMLInputElement;
}
