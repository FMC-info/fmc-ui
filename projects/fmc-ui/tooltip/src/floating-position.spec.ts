import { fmcFloatingPosition, type FmcFloatingRequest } from './floating-position';

// A phone: 390 x 844
const area = { top: 0, left: 0, right: 390, bottom: 844 };
const anchor = { top: 100, left: 20, right: 220, bottom: 144 };
const place = (request: Partial<FmcFloatingRequest> = {}) =>
  fmcFloatingPosition({ anchor, area, panel: { width: 120, height: 300 }, ...request });

describe('fmcFloatingPosition', () => {
  it('puts the panel below the anchor, at its left edge and at least as wide', () => {
    expect(place()).toEqual({
      side: 'below',
      top: 148,
      left: 20,
      width: null,
      minWidth: 200,
      maxWidth: 374,
      maxHeight: 688,
    });
  });

  it('flips above when the panel does not fit below and there is more room above', () => {
    const position = place({ anchor: { top: 700, left: 20, right: 220, bottom: 744 } });
    expect(position.side).toBe('above');
    expect(position.top).toBe(396);
    expect(position.maxHeight).toBe(688);
  });

  it('stays on the preferred side when the other one has less room', () => {
    const position = place({ panel: { width: 120, height: 2000 } });
    expect(position.side).toBe('below');
    expect(position.top).toBe(148);
    // The height that is left: the panel scrolls inside
    expect(position.maxHeight).toBe(688);
  });

  it('honours the preference «above», and flips below when there is no room', () => {
    const roomy = { top: 500, left: 20, right: 220, bottom: 544 };
    expect(place({ anchor: roomy, placement: 'above' })).toMatchObject({
      side: 'above',
      top: 196,
    });
    expect(place({ placement: 'above' })).toMatchObject({ side: 'below', top: 148 });
  });

  it('keeps 8 px from the right edge of a 390 px screen', () => {
    const position = place({
      anchor: { top: 100, left: 300, right: 380, bottom: 144 },
      panel: { width: 240, height: 100 },
    });
    expect(position.left).toBe(142);
    expect(position.maxWidth).toBe(374);
  });

  it('shrinks to the area when the anchor is wider than it', () => {
    const wide = { top: 100, left: -20, right: 500, bottom: 144 };
    expect(place({ anchor: wide })).toMatchObject({ left: 8, minWidth: 374, maxWidth: 374 });
    expect(place({ anchor: wide, matchWidth: 'exact' })).toMatchObject({ left: 8, width: 374 });
  });

  it('takes the width of the anchor with «exact», none of it with «none»', () => {
    expect(place({ matchWidth: 'exact' })).toMatchObject({ width: 200, minWidth: null });
    expect(place({ matchWidth: 'none' })).toMatchObject({ width: null, minWidth: null });
  });

  it('aligns the right edges with «end» and the centres with «center»', () => {
    const narrow = { matchWidth: 'none' as const, anchor: { ...anchor, left: 120 } };
    expect(place({ ...narrow, align: 'end' }).left).toBe(100);
    expect(place({ ...narrow, align: 'center' }).left).toBe(110);
  });

  it('works inside the visible area of an open keyboard, not only from zero', () => {
    const position = place({
      area: { top: 200, left: 0, right: 390, bottom: 600 },
      anchor: { top: 520, left: 20, right: 220, bottom: 564 },
      gap: 10,
    });
    expect(position).toMatchObject({ side: 'above', top: 210, maxHeight: 302 });
  });

  // The calendar with the time (about 465 px) on a 1280 x 900 screen
  describe('never covers its anchor', () => {
    const screen = { top: 0, left: 0, right: 1280, bottom: 900 };
    const calendar = { width: 326, height: 465 };
    const at = (top: number) => {
      const field = { top, left: 800, right: 1100, bottom: top + 44 };
      const position = fmcFloatingPosition({
        anchor: field,
        area: screen,
        panel: calendar,
        align: 'end',
        matchWidth: 'none',
      });
      const height = Math.min(calendar.height, position.maxHeight);
      return { field, position, height };
    };

    it('opens above a field at the bottom, whole and ending before it', () => {
      const { field, position, height } = at(830);
      expect(position).toMatchObject({ side: 'above', top: 361 });
      expect(height).toBe(465);
      expect(position.top + height).toBe(field.top - 4);
    });

    it('takes the side with more room and a smaller height where neither side fits', () => {
      const { field, position, height } = at(440);
      expect(position).toMatchObject({ side: 'above', top: 8, maxHeight: 428 });
      expect(position.top + height).toBeLessThanOrEqual(field.top - 4);
    });

    it('does so wherever the field stands on the screen', () => {
      for (let top = 8; top <= 848; top += 4) {
        const { field, position, height } = at(top);
        const clear =
          position.side === 'above'
            ? position.top + height <= field.top
            : position.top >= field.bottom;
        expect(clear, `field at ${top}`).toBe(true);
        expect(position.top, `field at ${top}`).toBeGreaterThanOrEqual(8);
        expect(position.top + height, `field at ${top}`).toBeLessThanOrEqual(892);
      }
    });
  });

  it('stays inside the area when the anchor has scrolled out of it', () => {
    const below = place({ anchor: { top: 1200, left: 20, right: 220, bottom: 1244 } });
    expect(below).toMatchObject({ side: 'above', top: 536, maxHeight: 828 });
    const above = place({ anchor: { top: -400, left: 20, right: 220, bottom: -356 } });
    expect(above).toMatchObject({ side: 'below', top: 8 });
  });
});
