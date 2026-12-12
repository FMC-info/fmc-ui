import {
  FMC_CROP_QUALITY,
  fmcCropOutputName,
  fmcCropOutputSize,
  fmcCropOutputType,
  fmcCropPrepareSource,
  fmcCropRenderArea,
  fmcCropSourceScale,
  fmcCropSupport,
} from './crop-output';

describe('what can be cropped', () => {
  it('accepts the raster images the browser draws', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/heic']) {
      expect(fmcCropSupport(new File(['x'], 'a', { type }))).toBe('ok');
    }
  });

  it('refuses GIF and SVG, which would lose their animation or their vectors', () => {
    expect(fmcCropSupport(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBe('unsupported');
    expect(fmcCropSupport(new File(['x'], 'a.svg', { type: 'image/SVG+xml' }))).toBe('unsupported');
  });

  it('does not read what is not an image, or has no type', () => {
    expect(fmcCropSupport(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toBe('not-image');
    expect(fmcCropSupport(new File(['x'], 'a.png'))).toBe('not-image');
  });
});

describe('type and name of the file that comes out', () => {
  it('keeps JPEG, PNG and WebP and turns everything else into PNG', () => {
    expect(fmcCropOutputType('image/jpeg')).toBe('image/jpeg');
    expect(fmcCropOutputType('IMAGE/PNG')).toBe('image/png');
    expect(fmcCropOutputType('image/webp')).toBe('image/webp');
    expect(fmcCropOutputType('image/bmp')).toBe('image/png');
    expect(fmcCropOutputType('image/avif')).toBe('image/png');
    expect(fmcCropOutputType('')).toBe('image/png');
  });

  it('keeps the name when the extension already fits the type', () => {
    expect(fmcCropOutputName('me.jpg', 'image/jpeg')).toBe('me.jpg');
    expect(fmcCropOutputName('me.JPEG', 'image/jpeg')).toBe('me.JPEG');
    expect(fmcCropOutputName('photo.final.png', 'image/png')).toBe('photo.final.png');
  });

  it('gives the extension of the type, replacing the old one and never doubling it', () => {
    expect(fmcCropOutputName('scan.bmp', 'image/png')).toBe('scan.png');
    expect(fmcCropOutputName('shot.heic', 'image/png')).toBe('shot.png');
    expect(fmcCropOutputName('me.jpg', 'image/webp')).toBe('me.webp');
    expect(fmcCropOutputName('photo.final.bmp', 'image/png')).toBe('photo.final.png');
    expect(fmcCropOutputName('noextension', 'image/jpeg')).toBe('noextension.jpg');
    expect(fmcCropOutputName('.hidden', 'image/png')).toBe('.hidden.png');
    expect(fmcCropOutputName('', 'image/png')).toBe('image.png');
  });
});

describe('size of the file that comes out', () => {
  it('makes a square with equal sides for 1:1', () => {
    expect(fmcCropOutputSize(600, 601, 1, 1024)).toEqual({ width: 601, height: 601 });
    expect(fmcCropOutputSize(4000, 4001, 1, 1024)).toEqual({ width: 1024, height: 1024 });
  });

  it('caps the long side at maxSize and never enlarges', () => {
    expect(fmcCropOutputSize(3000, 2250, 4 / 3, 1024)).toEqual({ width: 1024, height: 768 });
    expect(fmcCropOutputSize(300, 225, 4 / 3, 1024)).toEqual({ width: 300, height: 225 });
    expect(fmcCropOutputSize(3000, 3000, 1, 512)).toEqual({ width: 512, height: 512 });
  });

  it('puts the long side on the height for a portrait ratio', () => {
    expect(fmcCropOutputSize(1500, 2000, 3 / 4, 1024)).toEqual({ width: 768, height: 1024 });
  });

  it('keeps the proportion within 1 % at every size, small sides included, or says it cannot', () => {
    let found = 0;
    for (const ratio of [16 / 9, 1.91, 0.8, 3 / 2, 2.35, 1 / 1.618, 1, 4 / 3]) {
      for (const source of [2, 3, 5, 9, 20, 49, 60, 101, 321, 1023, 2500]) {
        const size = fmcCropOutputSize(source * Math.max(ratio, 1), source, ratio, 1024);
        if (!size) continue;
        found++;
        const { width, height } = size;
        expect(Number.isInteger(width) && Number.isInteger(height)).toBe(true);
        expect(width).toBeGreaterThanOrEqual(1);
        expect(height).toBeGreaterThanOrEqual(1);
        expect(Math.abs(width / height / ratio - 1)).toBeLessThanOrEqual(0.01);
      }
    }
    expect(found).toBeGreaterThan(40);
  });

  it('looks for a slightly shorter long side when the first one has no integer pair', () => {
    // 100 / 1,91 = 52,4: 52 dà 1,923, lo 0,7 % in più, ammesso
    const size = fmcCropOutputSize(100, 52, 1.91, 1024)!;
    expect(Math.abs(size.width / size.height / 1.91 - 1)).toBeLessThanOrEqual(0.01);
    const small = fmcCropOutputSize(30, 15, 1.91, 1024);
    expect(small === null || Math.abs(small.width / small.height / 1.91 - 1) <= 0.01).toBe(true);
  });

  it('is null when no whole-pixel size respects the proportion: the image is too small', () => {
    expect(fmcCropOutputSize(1, 1, 5, 1024)).toBeNull();
    expect(fmcCropOutputSize(1, 1, 0.2, 1024)).toBeNull();
    expect(fmcCropOutputSize(3, 2, 1.91, 1024)).toBeNull();
  });
});

describe('how much to shrink a big photo before the cropper', () => {
  it('leaves a small image alone', () => {
    expect(fmcCropSourceScale(2000, 1500, 1024, 4)).toBe(1);
    expect(fmcCropSourceScale(4096, 3900, 1024, 4)).toBeCloseTo(1, 5);
  });

  it('keeps the resolution of the strongest zoom, but never above 4096 px', () => {
    // 1024 × 4 = 4096: una foto da 8000 px si riduce a 4096 sul lato lungo, e l'area è sotto 16 MP
    expect(fmcCropSourceScale(8000, 4000, 1024, 4)).toBeCloseTo(4096 / 8000, 5);
    // Con cropMaxSize 256 basta 1024 px
    expect(fmcCropSourceScale(8000, 6000, 256, 4)).toBeCloseTo(1024 / 8000, 5);
    // cropMaxSize 4000 non fa superare 4096
    expect(fmcCropSourceScale(9000, 9000, 4000, 4)).toBeLessThanOrEqual(4096 / 9000);
  });

  it('keeps the area under 16 million pixels (the iOS canvas limit is 16.7 million)', () => {
    for (const [w, h] of [
      [4096, 4096],
      [8000, 6000],
      [8000, 8000],
      [6000, 8000],
      [10000, 1200],
    ]) {
      const scale = fmcCropSourceScale(w, h, 1024, 4);
      expect(Math.floor(w * scale) * Math.floor(h * scale)).toBeLessThanOrEqual(16_000_000);
      expect(Math.max(w, h) * scale).toBeLessThanOrEqual(4096.0001);
    }
  });
});

describe('preparing the photo for the cropper', () => {
  class FakeImage {
    static width = 8000;
    static height = 6000;
    static fail = false;
    /** Ogni valore dato a `src`, in ordine. */
    static sources: string[] = [];
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    naturalWidth = FakeImage.width;
    naturalHeight = FakeImage.height;
    width = FakeImage.width;
    height = FakeImage.height;
    set src(value: string) {
      FakeImage.sources.push(value);
      queueMicrotask(() => (FakeImage.fail ? this.onerror?.() : this.onload?.()));
    }
  }
  let sizes: { width: number; height: number }[];
  /** Cosa si è disegnato sul canvas ridotto (non sulle copie 16 × 16 del controllo). */
  let sources: unknown[];
  /** Alfa che il controllo trova nel canvas ridotto, e nell'immagine originale. */
  let alpha: number;
  let originalAlpha: number;
  let sampleFails: boolean;
  let revoked: string[];
  let toBlobType: string | undefined;

  beforeEach(() => {
    FakeImage.width = 8000;
    FakeImage.height = 6000;
    FakeImage.fail = false;
    FakeImage.sources = [];
    vi.stubGlobal('Image', FakeImage);
    sizes = [];
    sources = [];
    alpha = 255;
    originalAlpha = 255;
    sampleFails = false;
    revoked = [];
    toBlobType = undefined;
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:source');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      let last: unknown;
      return {
        // Il canvas di 16 × 16 è la copia piccola con cui si controlla che non sia vuoto: l'alfa
        // dipende da cosa vi si è disegnato (il canvas ridotto o l'immagine originale)
        drawImage: (source: unknown) => {
          last = source;
          if (this.width !== 16) {
            sizes.push({ width: this.width, height: this.height });
            sources.push(source);
          }
        },
        getImageData: () => {
          if (sampleFails) throw new Error('getImageData is not reliable');
          const value = last instanceof FakeImage ? originalAlpha : alpha;
          return { data: new Uint8ClampedArray([0, 0, 0, value]) };
        },
      } as unknown as CanvasRenderingContext2D;
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      callback: BlobCallback,
      type?: string,
    ) {
      toBlobType = type;
      callback(new Blob(['reduced'], { type }));
    } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const photo = (name = 'big.jpg', type = 'image/jpeg') => new File(['x'], name, { type });

  it('gives back the same file, untouched, when the image is already small', async () => {
    FakeImage.width = 3000;
    FakeImage.height = 2000;
    const file = photo();
    expect(await fmcCropPrepareSource(file, 1024, 4)).toBe(file);
    expect(sizes).toEqual([]);
    expect(revoked).toEqual(['blob:source']);
  });

  it('shrinks a 48 MP photo with the bitmap API, orientation from the image', async () => {
    FakeImage.width = 8000;
    FakeImage.height = 6000;
    const close = vi.fn();
    const made = { close } as { close: () => void; width?: number; height?: number };
    const bitmap = vi.fn().mockImplementation((_file, o) => {
      made.width = o.resizeWidth;
      made.height = o.resizeHeight;
      return Promise.resolve(made);
    });
    vi.stubGlobal('createImageBitmap', bitmap);
    const file = await fmcCropPrepareSource(photo(), 1024, 4);
    const options = bitmap.mock.calls[0][1];
    expect(sources).toEqual([made]);
    expect(close).toHaveBeenCalledTimes(1);
    expect(options).toMatchObject({ imageOrientation: 'from-image', resizeQuality: 'high' });
    expect(options.resizeWidth).toBeLessThanOrEqual(4096);
    expect(options.resizeWidth * options.resizeHeight).toBeLessThan(16_000_000);
    expect(sizes).toEqual([{ width: options.resizeWidth, height: options.resizeHeight }]);
    expect(file.name).toBe('big.jpg');
    expect(file.type).toBe('image/jpeg');
    expect(toBlobType).toBe('image/jpeg');
    expect(revoked).toEqual(['blob:source']);
  });

  it('closes a bitmap with the sides swapped and draws the image element instead', async () => {
    const close = vi.fn();
    // 8000 × 6000 si riduce a 4096 × 3072: un browser che ruota dopo il resize dà 3072 × 4096
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 3072, height: 4096, close }),
    );
    await fmcCropPrepareSource(photo(), 1024, 4);
    expect(close).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toBeInstanceOf(FakeImage);
    expect(sizes).toEqual([{ width: 4096, height: 3072 }]);
  });

  it('draws the image element when the bitmap API is missing or refuses', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    await fmcCropPrepareSource(photo(), 1024, 4);
    expect(sizes).toHaveLength(1);
    sizes.length = 0;
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('options')));
    await fmcCropPrepareSource(photo(), 1024, 4);
    expect(sizes).toHaveLength(1);
  });

  it('turns a big PNG into a PNG, so the transparency stays', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    const file = await fmcCropPrepareSource(photo('logo.png', 'image/png'), 1024, 4);
    expect(toBlobType).toBe('image/png');
    expect(file.type).toBe('image/png');
    expect(file.name).toBe('logo.png');
  });

  it('refuses with failed, never a white file, when the canvas is empty and the original is not', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    alpha = 0;
    await expect(fmcCropPrepareSource(photo(), 1024, 4)).rejects.toMatchObject({
      reason: 'failed',
    });
    expect(revoked).toEqual(['blob:source']);
  });

  it('accepts a thin-stroke logo on transparent, whose small copy is empty before and after', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    alpha = 0;
    originalAlpha = 0;
    const file = await fmcCropPrepareSource(photo('logo.png', 'image/png'), 1024, 4);
    expect(file.type).toBe('image/png');
  });

  it('does not refuse when the check itself cannot be trusted', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    alpha = 0;
    sampleFails = true;
    await expect(fmcCropPrepareSource(photo(), 1024, 4)).resolves.toBeInstanceOf(File);
  });

  it('lets go of the decoded image at the end, small or big', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    await fmcCropPrepareSource(photo(), 1024, 4);
    expect(FakeImage.sources).toEqual(['blob:source', '']);
    FakeImage.sources.length = 0;
    FakeImage.width = 300;
    FakeImage.height = 300;
    await fmcCropPrepareSource(photo(), 1024, 4);
    expect(FakeImage.sources).toEqual(['blob:source', '']);
  });

  it('refuses with failed when the canvas gives no blob', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(((cb: BlobCallback) =>
      cb(null)) as never);
    await expect(fmcCropPrepareSource(photo(), 1024, 4)).rejects.toMatchObject({
      reason: 'failed',
    });
  });

  it('says unreadable only when the browser really cannot decode the image', async () => {
    FakeImage.fail = true;
    await expect(fmcCropPrepareSource(photo(), 1024, 4)).rejects.toMatchObject({
      reason: 'unreadable',
    });
    expect(revoked).toEqual(['blob:source']);
  });

  it('says tooSmall for an image of one pixel in a side, not «not an image»', async () => {
    FakeImage.width = 1;
    FakeImage.height = 600;
    await expect(fmcCropPrepareSource(photo(), 1024, 4)).rejects.toMatchObject({
      reason: 'tooSmall',
    });
  });
});

describe('drawing the file from the chosen area', () => {
  interface Draw {
    args: unknown[];
    /** Misura del canvas su cui si disegna, presa al momento del disegno. */
    canvas: { width: number; height: number };
  }
  interface FakeContext {
    fillStyle: string;
    imageSmoothingQuality: string;
    fillRect: ReturnType<typeof vi.fn>;
    drawImage: (...args: unknown[]) => void;
    canvas: HTMLCanvasElement;
  }
  let contexts: FakeContext[];
  let draws: Draw[];
  let canvases: HTMLCanvasElement[];
  let toBlobCalls: [string | undefined, number | undefined][];
  const source = { name: 'the reduced image' } as unknown as CanvasImageSource;
  const region = (sw: number, sh = sw, sx = 0, sy = 0) => ({ sx, sy, sw, sh });
  const jpeg = () => new File(['x'], 'me.jpg', { type: 'image/jpeg' });

  beforeEach(() => {
    contexts = [];
    draws = [];
    canvases = [];
    toBlobCalls = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      canvases.push(this);
      const context: FakeContext = {
        fillStyle: '',
        imageSmoothingQuality: '',
        fillRect: vi.fn(),
        canvas: this,
        drawImage: (...args: unknown[]) =>
          draws.push({ args, canvas: { width: this.width, height: this.height } }),
      };
      contexts.push(context);
      return context as unknown as CanvasRenderingContext2D;
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      callback: BlobCallback,
      type?: string,
      quality?: number,
    ) {
      toBlobCalls.push([type, quality]);
      callback(new Blob(['pixels'], { type }));
    } as never);
  });

  afterEach(() => vi.restoreAllMocks());

  it('draws the area straight from the image in one pass, in the exact size, with one blob', async () => {
    const file = await fmcCropRenderArea(source, region(1500, 1500, 100, 50), jpeg(), 1, 1024);
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe('me.jpg');
    expect(file.type).toBe('image/jpeg');
    // 1500 → 1024 non arriva a un fattore 2: un solo disegno, da quell'area dell'immagine
    expect(draws).toEqual([
      {
        args: [source, 100, 50, 1500, 1500, 0, 0, 1024, 1024],
        canvas: { width: 1024, height: 1024 },
      },
    ]);
    expect(toBlobCalls).toEqual([['image/jpeg', FMC_CROP_QUALITY]]);
    expect(contexts.every((c) => c.imageSmoothingQuality === 'high')).toBe(true);
  });

  it('keeps the exact proportion in whole pixels from a region that is not whole', async () => {
    await fmcCropRenderArea(source, region(1503.7, 1503.7, 12.3, 4.4), jpeg(), 1, 1024);
    expect(draws[0].canvas).toEqual({ width: 1024, height: 1024 });
    await fmcCropRenderArea(source, region(1200.4, 900.3), jpeg(), 4 / 3, 1024);
    expect(draws[1].canvas).toEqual({ width: 1024, height: 768 });
  });

  it('never enlarges: a small area gives a small file', async () => {
    await fmcCropRenderArea(source, region(300, 300), jpeg(), 1, 1024);
    expect(draws.at(-1)!.canvas).toEqual({ width: 300, height: 300 });
  });

  it('goes through half sizes when the reduction is more than 2×, never by one big jump', async () => {
    const original = new File(['x'], 'big.png', { type: 'image/png' });
    await fmcCropRenderArea(source, region(4000), original, 1, 1024);
    // 4000 / 1024 = 3,9 → una metà (2000, 1,95×) poi la misura finale
    expect(draws.map((d) => d.canvas)).toEqual([
      { width: 2000, height: 2000 },
      { width: 1024, height: 1024 },
    ]);
    expect(draws[0].args).toEqual([source, 0, 0, 4000, 4000, 0, 0, 2000, 2000]);
    // Il secondo disegno parte dal canvas a metà, per intero
    expect(draws[1].args[0]).toBe(canvases[0]);
    expect(draws[1].args.slice(1)).toEqual([0, 0, 2000, 2000, 0, 0, 1024, 1024]);
    expect(toBlobCalls).toHaveLength(1);
  });

  it('halves as many times as needed, and every step is at most 2× the next', async () => {
    await fmcCropRenderArea(source, region(9000), jpeg(), 1, 1024);
    expect(draws.map((d) => d.canvas.width)).toEqual([4500, 2250, 1125, 1024]);
    expect(toBlobCalls).toHaveLength(1);
  });

  it('keeps the offset of the area only for the first step', async () => {
    await fmcCropRenderArea(source, region(3000, 3000, 700, 200), jpeg(), 1, 1024);
    expect(draws[0].args).toEqual([source, 700, 200, 3000, 3000, 0, 0, 1500, 1500]);
    expect(draws[1].args.slice(1, 5)).toEqual([0, 0, 1500, 1500]);
  });

  it('frees every canvas it made, the half ones too', async () => {
    await fmcCropRenderArea(source, region(9000), jpeg(), 1, 1024);
    expect(canvases).toHaveLength(4);
    for (const canvas of canvases) expect(canvas.width).toBe(0);
  });

  it('paints a white background under a JPEG, only on the final canvas', async () => {
    await fmcCropRenderArea(source, region(4000), jpeg(), 1, 1024);
    expect(contexts.map((c) => c.fillRect.mock.calls.length)).toEqual([0, 1]);
    expect(contexts[1].fillStyle).toBe('#ffffff');
    expect(contexts[1].fillRect).toHaveBeenCalledWith(0, 0, 1024, 1024);
  });

  it('leaves a PNG transparent and renames what is not JPEG, PNG or WebP', async () => {
    const file = await fmcCropRenderArea(
      source,
      region(800, 600),
      new File(['x'], 'scan.bmp', { type: 'image/bmp' }),
      4 / 3,
      1024,
    );
    expect(contexts.every((c) => c.fillRect.mock.calls.length === 0)).toBe(true);
    expect(file.name).toBe('scan.png');
    expect(file.type).toBe('image/png');
    expect(draws[0].canvas).toEqual({ width: 800, height: 600 });
  });

  it('fails when the canvas cannot be used or gives nothing', async () => {
    const original = new File(['x'], 'a.png', { type: 'image/png' });
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null as never);
    await expect(fmcCropRenderArea(source, region(10), original, 1, 1024)).rejects.toMatchObject({
      reason: 'failed',
    });
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
      drawImage: () => undefined,
      canvas: document.createElement('canvas'),
    } as never);
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(((cb: BlobCallback) =>
      cb(null)) as never);
    await expect(fmcCropRenderArea(source, region(10), original, 1, 1024)).rejects.toMatchObject({
      reason: 'failed',
    });
  });

  it('says tooSmall when no whole-pixel size has the proportion', async () => {
    const original = new File(['x'], 'a.png', { type: 'image/png' });
    await expect(
      fmcCropRenderArea(source, region(3, 2), original, 1.91, 1024),
    ).rejects.toMatchObject({ reason: 'tooSmall' });
    expect(draws).toEqual([]);
  });

  it('takes type and extension from what the browser really made (Safari gives PNG for WebP)', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(((cb: BlobCallback) =>
      cb(new Blob(['png'], { type: 'image/png' }))) as never);
    const file = await fmcCropRenderArea(
      source,
      region(600),
      new File(['x'], 'me.webp', { type: 'image/webp' }),
      1,
      1024,
    );
    expect(file.type).toBe('image/png');
    expect(file.name).toBe('me.png');
  });

  it('keeps the wanted type when the browser reports none', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(((cb: BlobCallback) =>
      cb(new Blob(['x']))) as never);
    const file = await fmcCropRenderArea(source, region(600), jpeg(), 1, 1024);
    expect(file.type).toBe('image/jpeg');
  });
});
