// Internal: keeps an element next to its anchor. Shared by [fmcFloatingPanel] and [fmcTip].
// Browser only: call it from an event or a render hook, with the element already in the page.
import {
  fmcFloatingPosition,
  fmcFloatingWidth,
  type FmcFloatingAlign,
  type FmcFloatingMatchWidth,
  type FmcFloatingRect,
  type FmcFloatingSide,
} from './floating-position';

export interface FloatingOptions {
  anchor: HTMLElement;
  align: FmcFloatingAlign;
  matchWidth: FmcFloatingMatchWidth;
  placement: FmcFloatingSide;
  gap: number;
}

export interface FloatingConfig {
  /** Without the Popover API: `absolute` under the anchor in its parent, or `fixed` as computed. */
  fallback: 'absolute' | 'fixed';
  /** The element scrolls its content, so its natural height is the height of the content. */
  scrolls: boolean;
}

export interface FloatingHandle {
  update(options?: FloatingOptions): void;
  destroy(): void;
}

const MAX_HEIGHT = '--fmc-floating-max-height';
const MAX_WIDTH = '--fmc-floating-max-width';

// The visual viewport is what stays visible with the keyboard of a phone open
function visibleArea(view: Window): FmcFloatingRect {
  const viewport = view.visualViewport;
  if (viewport) {
    const { offsetTop: top, offsetLeft: left, width, height } = viewport;
    return { top, left, right: left + width, bottom: top + height };
  }
  const root = view.document.documentElement;
  return {
    top: 0,
    left: 0,
    right: root.clientWidth || view.innerWidth,
    bottom: root.clientHeight || view.innerHeight,
  };
}

const px = (value: number | null) => (value === null ? '' : `${Math.round(value)}px`);

export function floatElement(
  element: HTMLElement,
  options: FloatingOptions,
  config: FloatingConfig,
): FloatingHandle {
  const doc = element.ownerDocument;
  const view = doc.defaultView!;
  const popover = typeof element.showPopover === 'function';
  let current = options;

  if (popover) {
    element.setAttribute('popover', 'manual');
    element.showPopover();
  } else if (config.fallback === 'absolute') {
    return fallbackElement(element, options);
  }

  // Height the element would have with no limit of ours
  const naturalHeight = () => {
    const shown = element.offsetHeight;
    const limit = parseFloat(element.style.getPropertyValue(MAX_HEIGHT));
    // Not cut by our limit (none yet, or a smaller one of its own): what is shown is all
    if (!config.scrolls || !(shown >= limit - 1)) return shown;
    return Math.max(shown, element.scrollHeight + shown - element.clientHeight);
  };

  const place = () => {
    const { anchor, align, matchWidth, placement, gap } = current;
    if (!anchor.isConnected || !element.isConnected) return;
    const box = anchor.getBoundingClientRect();
    const area = visibleArea(view);
    const limits = fmcFloatingWidth(box, area, matchWidth);
    element.style.width = px(limits.width);
    element.style.minWidth = px(limits.minWidth);
    element.style.setProperty(MAX_WIDTH, px(limits.maxWidth));
    const panel = { width: element.offsetWidth, height: naturalHeight() };
    const position = fmcFloatingPosition({
      anchor: box,
      area,
      panel,
      align,
      matchWidth,
      placement,
      gap,
    });
    element.style.top = px(position.top);
    element.style.left = px(position.left);
    element.style.setProperty(MAX_HEIGHT, `${Math.floor(position.maxHeight)}px`);
    element.style.setProperty(
      '--fmc-floating-anchor-x',
      px((box.left + box.right) / 2 - position.left),
    );
    element.setAttribute('data-fmc-side', position.side);
  };

  // A scroll of the panel's own content moves nothing
  const onScroll = (event: Event) => {
    if (event.target instanceof Node && element.contains(event.target)) return;
    place();
  };
  const viewport = view.visualViewport;
  doc.addEventListener('scroll', onScroll, true);
  view.addEventListener('resize', place);
  viewport?.addEventListener('resize', place);
  viewport?.addEventListener('scroll', place);

  let frame = 0;
  const Observer = (view as Window & typeof globalThis).ResizeObserver;
  // One frame later: the observer must not change what it observes in the same pass
  const observer = Observer
    ? new Observer(() => {
        view.cancelAnimationFrame(frame);
        frame = view.requestAnimationFrame(place);
      })
    : null;
  observer?.observe(element);
  observer?.observe(current.anchor);

  place();

  return {
    update(next) {
      if (next) {
        if (next.anchor !== current.anchor) {
          observer?.unobserve(current.anchor);
          observer?.observe(next.anchor);
        }
        current = next;
      }
      place();
    },
    destroy() {
      doc.removeEventListener('scroll', onScroll, true);
      view.removeEventListener('resize', place);
      viewport?.removeEventListener('resize', place);
      viewport?.removeEventListener('scroll', place);
      observer?.disconnect();
      if (frame) view.cancelAnimationFrame(frame);
      if (!popover) return;
      try {
        element.hidePopover();
      } catch {
        // Already out of the page: the browser has hidden it, older ones throw
      }
    },
  };
}

// Where the Popover API is missing: under the anchor, inside its `position: relative` parent
function fallbackElement(element: HTMLElement, options: FloatingOptions): FloatingHandle {
  element.classList.add('fmc-floating-fallback');
  const apply = ({ align, matchWidth, gap }: FloatingOptions) => {
    element.style.setProperty('--fmc-floating-gap', `${gap}px`);
    element.style.minWidth = matchWidth === 'none' ? '' : '100%';
    element.style.width = matchWidth === 'exact' ? '100%' : '';
    element.style.left = align === 'end' ? 'auto' : '0px';
    element.style.right = align === 'end' ? '0px' : 'auto';
  };
  apply(options);
  return {
    update: (next) => next && apply(next),
    destroy: () => undefined,
  };
}
