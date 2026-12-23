import { TestBed } from '@angular/core/testing';

/**
 * A `fmc-date-field` written as text (date, date and time, month and year), or a
 * `fmc-date-range-field`: its element, its input, anything that holds exactly one of them, or a CSS
 * selector of one of these, searched in the document.
 */
export type FmcDateFieldRef = Element | string;

const INPUT = 'input.fmc-date-input';

/**
 * Writes in the date field as a person would, without opening the calendar. `value` is an ISO value
 * (`2026-03-05`, `2026-03-05T14:30` with the time, `2026-03` for a month, the same in every
 * language) or the text the person would type (`5/3/2026 14:30`, also a wrong one, to test the
 * errors); `null` empties the field. A good value ends up in the format of the page. Like
 * `chooseOption`, it does not mark the control as touched.
 *
 * A range has two inputs: give one of them, or the range with `end`.
 *
 * Synchronous, also in a zoneless test: it draws what is pending with `TestBed.tick()` before and
 * after.
 */
export function setDateField(
  field: FmcDateFieldRef,
  value: string | null,
  end?: 'from' | 'to',
): void {
  const input = inputOf(field, end);
  if (input.disabled || input.readOnly) {
    throw new Error('setDateField: the field is disabled or read-only: it takes no text');
  }
  input.value = value ?? '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  TestBed.tick();
}

function inputOf(field: FmcDateFieldRef, end?: 'from' | 'to'): HTMLInputElement {
  TestBed.tick();
  const element = typeof field === 'string' ? document.querySelector(field) : field;
  if (!element) throw new Error(`setDateField: no element matches «${String(field)}»`);
  const part = `[data-fmc-range="${end}"]`;
  const scope = !end || element.matches(part) ? element : element.querySelector(part);
  const found = !scope
    ? []
    : scope.matches(INPUT)
      ? [scope]
      : Array.from(scope.querySelectorAll(INPUT));
  if (found.length !== 1) {
    throw new Error(`setDateField: ${found.length} date fields in the element: give the one field`);
  }
  return found[0] as HTMLInputElement;
}
