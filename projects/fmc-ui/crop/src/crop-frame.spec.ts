import {
  FMC_CROP_ZOOM_MAX,
  fmcCropFullFrame,
  fmcCropRescaleFrame,
  fmcCropSourceArea,
  fmcCropZoomFrame,
  fmcCropZoomOf,
} from './crop-frame';

const area = { width: 400, height: 300 };

describe('crop frame and zoom', () => {
  it('fits the biggest frame of the ratio inside the image', () => {
    expect(fmcCropFullFrame(area, 1)).toEqual({ width: 300, height: 300 });
    expect(fmcCropFullFrame(area, 2)).toEqual({ width: 400, height: 200 });
    expect(fmcCropFullFrame(area, 0.5)).toEqual({ width: 150, height: 300 });
  });

  it('makes the frame smaller around its centre when zooming in', () => {
    const full = { x1: 50, y1: 0, x2: 350, y2: 300 };
    expect(fmcCropZoomFrame(full, area, 1, 2)).toEqual({ x1: 125, y1: 75, x2: 275, y2: 225 });
  });

  it('keeps the proportion at every zoom', () => {
    const full = { x1: 50, y1: 0, x2: 350, y2: 300 };
    for (const zoom of [1, 1.25, 1.7, 2.35, 4]) {
      const f = fmcCropZoomFrame(full, area, 1, zoom);
      expect((f.x2 - f.x1) / (f.y2 - f.y1)).toBeCloseTo(1, 10);
    }
  });

  it('keeps the frame inside the image when the centre is near an edge', () => {
    const corner = { x1: 0, y1: 0, x2: 60, y2: 60 };
    const f = fmcCropZoomFrame(corner, area, 1, 1);
    expect(f).toEqual({ x1: 0, y1: 0, x2: 300, y2: 300 });
    const right = { x1: 340, y1: 240, x2: 400, y2: 300 };
    expect(fmcCropZoomFrame(right, area, 1, 2)).toEqual({ x1: 250, y1: 150, x2: 400, y2: 300 });
  });

  it('limits the zoom between 1 and the maximum', () => {
    const frame = { x1: 0, y1: 0, x2: 300, y2: 300 };
    expect(fmcCropZoomFrame(frame, area, 1, 0.2)).toEqual(fmcCropZoomFrame(frame, area, 1, 1));
    expect(fmcCropZoomFrame(frame, area, 1, 99)).toEqual(
      fmcCropZoomFrame(frame, area, 1, FMC_CROP_ZOOM_MAX),
    );
  });

  it('reads the zoom back from a frame, also after the user resized it', () => {
    expect(fmcCropZoomOf({ x1: 0, y1: 0, x2: 300, y2: 300 }, area, 1)).toBe(1);
    expect(fmcCropZoomOf({ x1: 0, y1: 0, x2: 150, y2: 150 }, area, 1)).toBe(2);
    expect(fmcCropZoomOf({ x1: 0, y1: 0, x2: 10, y2: 10 }, area, 1)).toBe(FMC_CROP_ZOOM_MAX);
    expect(fmcCropZoomOf({ x1: 5, y1: 5, x2: 5, y2: 5 }, area, 1)).toBe(1);
  });

  describe('area of the real image', () => {
    // Immagine vera 4000 × 3000, in vista 400 × 300: ogni pixel in vista vale 10
    const image = { width: 4000, height: 3000 };

    it('is the whole image side at zoom 1, with the exact proportion', () => {
      const frame = { x1: 50, y1: 0, x2: 350, y2: 300 };
      expect(fmcCropSourceArea(frame, area, image, 1)).toEqual({
        sx: 500,
        sy: 0,
        sw: 3000,
        sh: 3000,
      });
    });

    it('follows zoom and movement, in pixels of the real image', () => {
      const frame = { x1: 100, y1: 75, x2: 250, y2: 225 };
      expect(fmcCropSourceArea(frame, area, image, 1)).toEqual({
        sx: 1000,
        sy: 750,
        sw: 1500,
        sh: 1500,
      });
      // Zoom 4 spostato nell'angolo in alto a sinistra
      expect(fmcCropSourceArea({ x1: 0, y1: 0, x2: 75, y2: 75 }, area, image, 1)).toEqual({
        sx: 0,
        sy: 0,
        sw: 750,
        sh: 750,
      });
    });

    it('takes the height from the width, so rounding of the frame never spoils the ratio', () => {
      const region = fmcCropSourceArea({ x1: 0, y1: 0, x2: 150.37, y2: 150.2 }, area, image, 1);
      expect(region.sw / region.sh).toBeCloseTo(1, 12);
      const wide = fmcCropSourceArea({ x1: 0, y1: 0, x2: 200, y2: 99 }, area, image, 2);
      expect(wide.sw / wide.sh).toBeCloseTo(2, 12);
    });

    it('stays inside the image at the edges, also with rounding errors past them', () => {
      const edge = { x1: 250.0004, y1: 150.0003, x2: 400.0004, y2: 300.0003 };
      const region = fmcCropSourceArea(edge, area, image, 1);
      expect(region.sx + region.sw).toBeLessThanOrEqual(4000);
      expect(region.sy + region.sh).toBeLessThanOrEqual(3000);
      expect(region.sx).toBeGreaterThanOrEqual(0);
      const before = fmcCropSourceArea(
        { x1: -0.5, y1: -0.4, x2: 149.5, y2: 149.6 },
        area,
        image,
        1,
      );
      expect(before.sx).toBe(0);
      expect(before.sy).toBe(0);
    });

    it('shrinks a region bigger than the image, and keeps the proportion', () => {
      const tall = fmcCropSourceArea({ x1: 0, y1: 0, x2: 400, y2: 300 }, area, image, 1);
      expect(tall).toEqual({ sx: 0, sy: 0, sw: 3000, sh: 3000 });
      const wide = fmcCropSourceArea({ x1: 0, y1: 0, x2: 400, y2: 300 }, area, image, 4 / 3);
      expect(wide.sw).toBeCloseTo(4000, 9);
      expect(wide.sh).toBeCloseTo(3000, 9);
    });
  });

  it('scales the frame with the image when the screen is rotated', () => {
    const f = fmcCropRescaleFrame(
      { x1: 100, y1: 50, x2: 200, y2: 150 },
      { width: 400, height: 300 },
      { width: 200, height: 150 },
    );
    expect(f).toEqual({ x1: 50, y1: 25, x2: 100, y2: 75 });
  });
});
