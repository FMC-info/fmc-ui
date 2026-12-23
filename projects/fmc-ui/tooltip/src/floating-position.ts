// Where a floating panel goes (U41): pure geometry, no DOM. All numbers are CSS px of the viewport,
// as given by getBoundingClientRect(). Left to right only.

/** Smallest distance from the edges of the visible area. */
export const FMC_FLOATING_EDGE = 8;

export type FmcFloatingSide = 'below' | 'above';
export type FmcFloatingAlign = 'start' | 'center' | 'end';
export type FmcFloatingMatchWidth = 'none' | 'min' | 'exact';

export interface FmcFloatingRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

export interface FmcFloatingRequest {
  anchor: FmcFloatingRect;
  /** Size of the panel as it would be with no limit of height. */
  panel: { width: number; height: number };
  /** The visible area of the page. */
  area: FmcFloatingRect;
  align?: FmcFloatingAlign;
  matchWidth?: FmcFloatingMatchWidth;
  /** Preference: the panel goes to the other side when it does not fit and there is more room. */
  placement?: FmcFloatingSide;
  /** Distance between anchor and panel. */
  gap?: number;
}

export interface FmcFloatingWidth {
  /** Width to force (`exact`), else null. */
  width: number | null;
  /** Smallest width (`min`), else null. */
  minWidth: number | null;
  maxWidth: number;
}

export interface FmcFloatingPosition extends FmcFloatingWidth {
  side: FmcFloatingSide;
  top: number;
  left: number;
  maxHeight: number;
}

// The lower bound wins when the two cross
const clamp = (value: number, min: number, max: number) => Math.max(Math.min(value, max), min);

/** Limits of width, needed before the panel is measured: its height depends on them. */
export function fmcFloatingWidth(
  anchor: FmcFloatingRect,
  area: FmcFloatingRect,
  matchWidth: FmcFloatingMatchWidth,
): FmcFloatingWidth {
  const maxWidth = Math.max(area.right - area.left - 2 * FMC_FLOATING_EDGE, 0);
  const wanted = Math.min(anchor.right - anchor.left, maxWidth);
  return {
    width: matchWidth === 'exact' ? wanted : null,
    minWidth: matchWidth === 'min' ? wanted : null,
    maxWidth,
  };
}

export function fmcFloatingPosition(request: FmcFloatingRequest): FmcFloatingPosition {
  const { anchor, panel, area, align = 'start', matchWidth = 'min' } = request;
  const { placement = 'below', gap = 4 } = request;
  const limits = fmcFloatingWidth(anchor, area, matchWidth);
  const width =
    limits.width ?? Math.min(Math.max(panel.width, limits.minWidth ?? 0), limits.maxWidth);

  const preferred =
    align === 'end'
      ? anchor.right - width
      : align === 'center'
        ? (anchor.left + anchor.right - width) / 2
        : anchor.left;
  const left = clamp(
    preferred,
    area.left + FMC_FLOATING_EDGE,
    area.right - FMC_FLOATING_EDGE - width,
  );

  const room = {
    below: area.bottom - FMC_FLOATING_EDGE - anchor.bottom - gap,
    above: anchor.top - gap - area.top - FMC_FLOATING_EDGE,
  };
  const other = placement === 'below' ? 'above' : 'below';
  const side = panel.height > room[placement] && room[other] > room[placement] ? other : placement;
  const maxHeight = Math.max(
    Math.min(room[side], area.bottom - area.top - 2 * FMC_FLOATING_EDGE),
    0,
  );
  const height = Math.min(panel.height, maxHeight);
  const top = clamp(
    side === 'below' ? anchor.bottom + gap : anchor.top - gap - height,
    area.top + FMC_FLOATING_EDGE,
    area.bottom - FMC_FLOATING_EDGE - height,
  );

  return { ...limits, side, top, left, maxHeight };
}
