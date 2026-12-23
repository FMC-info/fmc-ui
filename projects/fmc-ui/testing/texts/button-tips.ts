// U41: every button of the package says what it does, with a sentence that is not its name.

/** The elements that look and act as buttons. */
const BUTTONS = 'button, a.btn, label.fmc-file-button';

export interface Exemption {
  applies: (button: Element) => boolean;
  reason: string;
}

const hasRole = (role: string) => (button: Element) => button.getAttribute('role') === role;
const hasClass = (name: string) => (button: Element) => button.classList.contains(name);

/** A new entry is a decision, not a way to pass. */
export const WITHOUT_TIP: readonly Exemption[] = [
  { applies: hasRole('combobox'), reason: 'a field (the select): its name is the label' },
  { applies: hasRole('switch'), reason: 'a field with a state, open or closed' },
  { applies: hasRole('tab'), reason: 'a tab says by its name what it shows' },
  { applies: hasClass('fmc-field-tip-button'), reason: 'the «?» of a field opens its own bubble' },
  { applies: hasClass('fmc-table-help'), reason: 'the «?» of a header opens its own bubble' },
  {
    // In a box with the reason as its bubble, or with the reason written beside
    applies: (button) =>
      (button as HTMLButtonElement).disabled === true &&
      (button.closest('.fmc-disabled-reason') !== null ||
        button.nextElementSibling?.classList.contains('fmc-disabled-reason') === true),
    reason: 'off with a reason (UI65): the reason is the bubble, never two of them',
  },
];

export interface UntippedButton {
  button: string;
  problem: 'no suggestion' | 'the suggestion repeats the name';
}

const words = (text: string | null): string =>
  (text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.…]+$/, '')
    .toLowerCase();

function describeButton(button: Element): string {
  const name = button.getAttribute('aria-label') ?? button.textContent?.replace(/\s+/g, ' ').trim();
  const classes = [...button.classList]
    .filter((c) => c.startsWith('fmc-') || c.startsWith('btn-'))
    .slice(0, 3)
    .join('.');
  return `<${button.tagName.toLowerCase()}${classes ? `.${classes}` : ''}> ${JSON.stringify(name ?? '')}`;
}

/**
 * The signal is `aria-description`, which `[fmcTip]` writes: what a screen reader really gets. A tip
 * equal to the `aria-label` is not written there, and is wrong anyway: it repeats the name.
 */
export function buttonsWithoutTip(root: ParentNode): UntippedButton[] {
  const found: UntippedButton[] = [];
  for (const button of Array.from(root.querySelectorAll(BUTTONS))) {
    if (button.closest('[hidden], dialog:not([open])')) continue;
    if (WITHOUT_TIP.some((exemption) => exemption.applies(button))) continue;
    const tip = words(button.getAttribute('aria-description'));
    const name = words(button.getAttribute('aria-label') ?? button.textContent);
    if (!tip) found.push({ button: describeButton(button), problem: 'no suggestion' });
    else if (tip === name) {
      found.push({ button: describeButton(button), problem: 'the suggestion repeats the name' });
    }
  }
  return found;
}
