import {
  FMC_CROP_ZOOM_MAX,
  fmcCropFullFrame,
  fmcCropRescaleFrame,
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

  it('scales the frame with the image when the screen is rotated', () => {
    const f = fmcCropRescaleFrame(
      { x1: 100, y1: 50, x2: 200, y2: 150 },
      { width: 400, height: 300 },
      { width: 200, height: 150 },
    );
    expect(f).toEqual({ x1: 50, y1: 25, x2: 100, y2: 75 });
  });
});
