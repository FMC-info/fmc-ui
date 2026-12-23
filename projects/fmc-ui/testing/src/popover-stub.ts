/**
 * jsdom has no Popover API: without it `@fmc/ui/tooltip` takes its fallback. This stub adds
 * `showPopover()`, `hidePopover()` and `togglePopover()`: an open popover carries
 * `data-popover-open` and each change sends a `toggle` event (with `oldState` and `newState`).
 * No top layer, no light dismiss. Call it once in the setup file of the tests; where the methods
 * exist already, it does nothing.
 *
 * Returns a function that takes the stub away, to test the fallback; call `stubPopover()` again
 * to put it back.
 */
export function stubPopover(): () => void {
  const proto = HTMLElement.prototype as Partial<HTMLElement>;
  proto.showPopover ??= show;
  proto.hidePopover ??= hide;
  proto.togglePopover ??= toggle;
  return () => {
    // Only what this stub added, never the methods of a browser
    if (proto.showPopover === show) delete proto.showPopover;
    if (proto.hidePopover === hide) delete proto.hidePopover;
    if (proto.togglePopover === toggle) delete proto.togglePopover;
  };
}

const OPEN = 'data-popover-open';

function change(element: HTMLElement, open: boolean): void {
  if (!element.hasAttribute('popover')) {
    throw new DOMException('The element has no popover attribute', 'NotSupportedError');
  }
  if (element.hasAttribute(OPEN) === open) return;
  element.toggleAttribute(OPEN, open);
  const [oldState, newState] = open ? ['closed', 'open'] : ['open', 'closed'];
  element.dispatchEvent(Object.assign(new Event('toggle'), { oldState, newState }));
}

function show(this: HTMLElement): void {
  change(this, true);
}

function hide(this: HTMLElement): void {
  change(this, false);
}

function toggle(this: HTMLElement, options?: boolean | { force?: boolean }): boolean {
  const force = typeof options === 'object' ? options.force : options;
  const open = force ?? !this.hasAttribute(OPEN);
  change(this, open);
  return open;
}
