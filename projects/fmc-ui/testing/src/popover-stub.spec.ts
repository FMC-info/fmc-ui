import { stubPopover } from './popover-stub';

describe('stubPopover', () => {
  // The setup file has stubbed it already; put it back for the tests that follow
  afterEach(() => {
    stubPopover();
  });

  const popover = () => {
    const element = document.createElement('div');
    element.setAttribute('popover', 'manual');
    return element;
  };

  it('marks an open popover and sends «toggle» only when the state changes', () => {
    const element = popover();
    const states: string[] = [];
    element.addEventListener('toggle', (event) =>
      states.push((event as Event & { newState: string }).newState),
    );
    element.showPopover();
    element.showPopover();
    expect(element.hasAttribute('data-popover-open')).toBe(true);
    element.hidePopover();
    expect(element.togglePopover()).toBe(true);
    expect(element.togglePopover(false)).toBe(false);
    expect(element.hasAttribute('data-popover-open')).toBe(false);
    expect(states).toEqual(['open', 'closed', 'open', 'closed']);
  });

  it('refuses an element with no popover attribute, as a browser does', () => {
    expect(() => document.createElement('div').showPopover()).toThrow(DOMException);
  });

  it('can be taken away and put back', () => {
    const remove = stubPopover();
    remove();
    expect('showPopover' in HTMLElement.prototype).toBe(false);
    stubPopover();
    expect('showPopover' in HTMLElement.prototype).toBe(true);
  });
});
