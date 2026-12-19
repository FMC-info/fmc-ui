import { Component, forwardRef, input, output } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { FmcImageCropResult } from '@fmc/ui/form';
import { ImageCropperComponent } from 'ngx-image-cropper';
import { FmcCropDialog } from './crop-dialog';
import { fmcCropZoomFrame } from './crop-frame';
import { FMC_CROP_TEXTS_EN } from '@fmc/ui/texts';

type Box = { x1: number; y1: number; x2: number; y2: number };

/**
 * Al posto di `image-cropper`: jsdom non carica le immagini, quindi quello vero non diventa mai
 * pronto. Ha gli stessi ingressi e uscite che la finestra usa, e un `crop()` che si comanda.
 * `useExisting` fa trovare il finto a `viewChild(ImageCropperComponent)`.
 */
@Component({
  selector: 'image-cropper',
  providers: [{ provide: ImageCropperComponent, useExisting: forwardRef(() => StubCropper) }],
  template: '<div class="ngx-ic-cropper" tabindex="0"></div>',
})
class StubCropper {
  readonly imageFile = input<File>();
  readonly maintainAspectRatio = input<boolean>();
  readonly aspectRatio = input<number>();
  readonly autoCrop = input<boolean>();
  readonly hideResizeSquares = input<boolean>();
  readonly format = input<string>();
  readonly resizeToWidth = input<number>();
  readonly resizeToHeight = input<number>();
  readonly onlyScaleDown = input<boolean>();
  readonly initialStepSize = input<number>();
  readonly cropperFrameAriaLabel = input<string>();
  readonly cropper = input<Box>();
  readonly imageLoaded = output<unknown>();
  readonly cropperReady = output<{ width: number; height: number }>();
  readonly cropperChange = output<Box>();
  readonly loadImageFailed = output<void>();
  crop = vi.fn();
}

/** L'immagine che «decodifica» il browser: dimensioni e riuscita si decidono dal test. */
class FakeImage {
  static width = 800;
  static height = 800;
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

describe('fmc-crop-dialog', () => {
  let fixture: ComponentFixture<FmcCropDialog>;
  let cropper: StubCropper;
  let results: FmcImageCropResult[];
  const full: Box = { x1: 50, y1: 0, x2: 350, y2: 300 };
  const area = { width: 400, height: 300 };
  const root = () => fixture.nativeElement as HTMLElement;
  // Per il testo (i pulsanti in fondo) e poi per il nome (zoom): la X della finestra si chiama
  // come «Cancel» ma non ha testo
  const button = (label: string) => {
    const all = Array.from(root().querySelectorAll('button'));
    return (all.find((b) => b.textContent?.trim() === label) ??
      all.find((b) => b.getAttribute('aria-label') === label)) as HTMLButtonElement;
  };
  const slider = () => root().querySelector<HTMLInputElement>('input[type="range"]')!;
  const flush = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const stubOf = () => fixture.debugElement.query(By.directive(StubCropper));
  /** Aspetta che l'immagine sia preparata e la libreria (finta) sia nella finestra. */
  const loaded = () =>
    vi.waitFor(() => {
      fixture.detectChanges();
      expect(stubOf()).toBeTruthy();
    });
  /** Come la libreria: prima il riquadro intero, poi «pronto». */
  const makeReady = async () => {
    cropper.cropperChange.emit(full);
    cropper.cropperReady.emit(area);
    await flush();
  };

  async function open(width = 800, height = 800, fail = false) {
    FakeImage.width = width;
    FakeImage.height = height;
    FakeImage.fail = fail;
    FakeImage.sources = [];
    fixture = TestBed.createComponent(FmcCropDialog);
    fixture.componentRef.setInput('file', new File(['x'], 'me.jpg', { type: 'image/jpeg' }));
    fixture.componentRef.setInput('aspectRatio', 1);
    fixture.componentRef.setInput('maxSize', 1024);
    results = [];
    fixture.componentInstance.finished.subscribe((r) => results.push(r));
    await flush();
  }

  beforeEach(() => {
    TestBed.overrideComponent(FmcCropDialog, {
      remove: { imports: [ImageCropperComponent] },
      add: { imports: [StubCropper] },
    });
    vi.stubGlobal('Image', FakeImage);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('with an image the browser reads', () => {
    beforeEach(async () => {
      await open();
      await loaded();
      cropper = stubOf().componentInstance;
    });

    it('opens a dialog with the frame ratio of the field and the right options for the library', () => {
      expect(root().querySelector('dialog')!.hasAttribute('open')).toBe(true);
      expect(cropper.imageFile()!.name).toBe('me.jpg');
      expect(cropper.maintainAspectRatio()).toBe(true);
      expect(cropper.aspectRatio()).toBe(1);
      // Niente ritaglio a ogni spostamento, niente maniglie da 6 px; la libreria non ridimensiona
      // niente: il ritaglio lo fa la finestra
      expect(cropper.autoCrop()).toBe(false);
      expect(cropper.hideResizeSquares()).toBe(true);
      expect(cropper.resizeToWidth()).toBeUndefined();
      expect(cropper.resizeToHeight()).toBeUndefined();
      expect(cropper.cropperFrameAriaLabel()).toBe(FMC_CROP_TEXTS_EN.frameLabel);
    });

    it('gives the library the original file when the image is small enough', () => {
      expect(cropper.imageFile()).toBe(fixture.componentInstance.file());
    });

    it('puts the focus in the dialog, on Cancel, until the image is ready', () => {
      expect(document.activeElement).toBe(button('Cancel'));
    });

    it('moves the focus to the frame once the image is ready, if the user has not moved', async () => {
      await makeReady();
      expect(document.activeElement).toBe(root().querySelector('.ngx-ic-cropper'));
    });

    it('leaves the focus where the user put it', async () => {
      const close = root().querySelector<HTMLButtonElement>('.fmc-dialog-close')!;
      close.focus();
      await makeReady();
      expect(document.activeElement).toBe(close);
    });

    it('gives the frame the role of a group, described by the instructions', async () => {
      await makeReady();
      const frame = root().querySelector('.ngx-ic-cropper')!;
      expect(frame.getAttribute('role')).toBe('group');
      const hint = root().querySelector(`#${frame.getAttribute('aria-describedby')}`)!;
      expect(hint.textContent).toContain(FMC_CROP_TEXTS_EN.hint);
    });

    it('keeps the controls off while the image loads, with a status text', async () => {
      expect(root().querySelector('[role="status"]')!.textContent).toContain('Loading the image');
      expect(button('Use this area').disabled).toBe(true);
      expect(button('Zoom in').disabled).toBe(true);
      expect(slider().disabled).toBe(true);
      await makeReady();
      expect(root().textContent).not.toContain('Loading the image');
      expect(button('Use this area').disabled).toBe(false);
      expect(button('Zoom in').disabled).toBe(false);
      expect(slider().disabled).toBe(false);
    });

    it('turns Zoom out off at the end of the run without losing the focus (aria-disabled)', async () => {
      await makeReady();
      const out = button('Zoom out');
      expect(out.getAttribute('aria-disabled')).toBe('true');
      expect(out.disabled).toBe(false);
      button('Zoom in').click();
      await flush();
      expect(out.getAttribute('aria-disabled')).toBeNull();
    });

    it('has buttons with a type and a name, and a slider with a named, spoken value', async () => {
      await makeReady();
      for (const b of Array.from(root().querySelectorAll('button'))) {
        expect(b.getAttribute('type')).toBe('button');
        expect(b.textContent!.trim() || b.getAttribute('aria-label')).toBeTruthy();
      }
      expect(slider().getAttribute('aria-label')).toBe('Zoom');
      expect(slider().getAttribute('aria-valuetext')).toBe('1×');
      button('Zoom in').click();
      await flush();
      expect(slider().getAttribute('aria-valuetext')).toBe('1.25×');
    });

    it('zooms with the buttons by giving the library a smaller frame around the same centre', async () => {
      await makeReady();
      button('Zoom in').click();
      await flush();
      const expected = fmcCropZoomFrame(full, area, 1, 1.25);
      expect(cropper.cropper()).toEqual(expected);
      expect(slider().value).toBe('1.25');
      button('Zoom out').click();
      await flush();
      expect(cropper.cropper()).toEqual(fmcCropZoomFrame(expected, area, 1, 1));
    });

    it('zooms with the slider (keyboard and touch use the same input)', async () => {
      await makeReady();
      slider().value = '2';
      slider().dispatchEvent(new Event('input'));
      await flush();
      expect(cropper.cropper()).toEqual(fmcCropZoomFrame(full, area, 1, 2));
    });

    it('follows the frame when the library moves or resizes it (arrow keys, finger, pinch)', async () => {
      await makeReady();
      cropper.cropperChange.emit({ x1: 100, y1: 100, x2: 250, y2: 250 });
      await flush();
      expect(slider().value).toBe('2');
      cropper.cropperChange.emit({ x1: 130, y1: 0, x2: 190, y2: 60 });
      await flush();
      expect(slider().value).toBe('4');
      expect(button('Zoom in').getAttribute('aria-disabled')).toBe('true');
    });

    it('cancels with the Cancel button, without a file', () => {
      button('Cancel').click();
      expect(results).toEqual([{ status: 'cancelled' }]);
    });

    it('cancels with the X of the dialog', () => {
      root().querySelector<HTMLButtonElement>('.fmc-dialog-close')!.click();
      expect(results).toEqual([{ status: 'cancelled' }]);
    });

    it('cancels with Esc', () => {
      root()
        .querySelector('dialog')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(results).toEqual([{ status: 'cancelled' }]);
    });

    it('does not close by a click outside, which could lose the area chosen', () => {
      root().querySelector<HTMLElement>('.modal-backdrop')!.click();
      expect(results).toEqual([]);
    });

    it('refuses with failed, not «not an image», when the library cannot show an image the browser read', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      cropper.loadImageFailed.emit();
      expect(results).toEqual([{ status: 'refused', message: FMC_CROP_TEXTS_EN.failed }]);
    });

    describe('use this area', () => {
      // L'immagine vera (ridotta, con l'EXIF applicato) che la libreria dice con imageLoaded
      const transformed = { tag: 'the transformed image' };
      let draws: { args: unknown[]; canvas: { width: number; height: number } }[];
      /** Il `toBlob` in sospeso, se un test vuole tenere la finestra al lavoro. */
      let pendingBlob: (() => void) | null;
      let holdBlob: boolean;

      const ready = async () => {
        cropper.imageLoaded.emit({
          original: { objectUrl: 'blob:o' },
          transformed: {
            objectUrl: 'blob:o',
            image: transformed,
            size: { width: 4000, height: 3000 },
          },
        });
        await makeReady();
      };

      beforeEach(() => {
        draws = [];
        pendingBlob = null;
        holdBlob = false;
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
          this: HTMLCanvasElement,
        ) {
          return {
            fillRect: () => undefined,
            canvas: this,
            drawImage: (...args: unknown[]) =>
              draws.push({ args, canvas: { width: this.width, height: this.height } }),
          } as unknown as CanvasRenderingContext2D;
        } as never);
        vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
          callback: BlobCallback,
          type?: string,
        ) {
          const done = () => callback(new Blob(['pixels'], { type }));
          if (holdBlob) pendingBlob = done;
          else done();
        } as never);
      });

      it('draws the chosen area straight from the image, never asking the library to crop', async () => {
        await ready();
        button('Use this area').click();
        await vi.waitFor(() => expect(results).toHaveLength(1));
        const result = results[0];
        expect(result.status).toBe('done');
        const file = (result as { file: File }).file;
        expect(file.name).toBe('me.jpg');
        expect(file.type).toBe('image/jpeg');
        // Riquadro intero (300 × 300 su 400 × 300 in vista) = area 3000 × 3000 dall'immagine
        // 4000 × 3000, a partire da x 500; 3000 → 1024 passa per una metà (1500)
        expect(draws[0].args).toEqual([transformed, 500, 0, 3000, 3000, 0, 0, 1500, 1500]);
        expect(draws.at(-1)!.canvas).toEqual({ width: 1024, height: 1024 });
        expect(cropper.crop).not.toHaveBeenCalled();
      });

      it('follows the zoom and the movement of the frame', async () => {
        await ready();
        button('Zoom in').click();
        await flush();
        slider().value = '2';
        slider().dispatchEvent(new Event('input'));
        await flush();
        button('Use this area').click();
        await vi.waitFor(() => expect(results).toHaveLength(1));
        // Zoom 2: riquadro 150 × 150 attorno al centro (200, 150) = area 1500 × 1500 da (1250, 750)
        expect(draws[0].args).toEqual([transformed, 1250, 750, 1500, 1500, 0, 0, 1024, 1024]);
        expect(draws).toHaveLength(1);
      });

      it('uses the frame the library moved last (arrow keys, finger)', async () => {
        await ready();
        cropper.cropperChange.emit({ x1: 0, y1: 0, x2: 150, y2: 150 });
        await flush();
        button('Use this area').click();
        await vi.waitFor(() => expect(results).toHaveLength(1));
        expect(draws[0].args).toEqual([transformed, 0, 0, 1500, 1500, 0, 0, 1024, 1024]);
      });

      it('is busy while it works: no second click, no closing, focus kept, state announced', async () => {
        holdBlob = true;
        await ready();
        const apply = button('Use this area');
        apply.focus();
        apply.click();
        await flush();
        const working = button('Preparing the image…');
        expect(working).toBe(apply);
        expect(document.activeElement).toBe(apply);
        // aria-disabled e non disabled: il pulsante che ha il focus non lo perde
        expect(working.getAttribute('aria-disabled')).toBe('true');
        expect(working.disabled).toBe(false);
        expect(button('Cancel').getAttribute('aria-disabled')).toBe('true');
        expect(slider().getAttribute('aria-disabled')).toBe('true');
        expect(root().querySelector('.fmc-crop-live[role="status"]')!.textContent).toContain(
          'Preparing the image',
        );
        button('Cancel').click();
        working.click();
        root()
          .querySelector('dialog')!
          .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(results).toEqual([]);
        // Un solo disegno finale in corso: il secondo clic non ne fa partire un altro
        expect(draws).toHaveLength(2);
        pendingBlob!();
        await vi.waitFor(() => expect(results).toHaveLength(1));
      });

      it('does not change the zoom with the slider while busy: the handle goes back', async () => {
        holdBlob = true;
        await ready();
        button('Use this area').click();
        await flush();
        slider().value = '3';
        slider().dispatchEvent(new Event('input'));
        await flush();
        expect(slider().value).toBe('1');
        expect(cropper.cropper()).toEqual(full);
        pendingBlob!();
        await vi.waitFor(() => expect(results).toHaveLength(1));
      });

      it('refuses with the failure text when the library never gave the image', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        await makeReady();
        button('Use this area').click();
        await vi.waitFor(() => expect(results).toHaveLength(1));
        expect(results[0]).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.failed });
      });

      it('refuses with the failure text when the file cannot be drawn', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(((cb: BlobCallback) =>
          cb(null)) as never);
        await ready();
        button('Use this area').click();
        await vi.waitFor(() => expect(results).toHaveLength(1));
        expect(results[0]).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.failed });
      });
    });

    describe('addresses created by the library', () => {
      const loadedImage = (original: string, transformed: string) => ({
        original: { objectUrl: original },
        transformed: { objectUrl: transformed },
      });

      it('frees the addresses the library told with imageLoaded, and only those, on destroy', () => {
        const revoked: string[] = [];
        vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));
        const other = URL.createObjectURL(new Blob(['not ours']));
        cropper.imageLoaded.emit(loadedImage('blob:original', 'blob:transformed'));
        expect(revoked).toEqual([]);
        fixture.destroy();
        expect(revoked.sort()).toEqual(['blob:original', 'blob:transformed']);
        expect(revoked).not.toContain(other);
      });

      it('frees an address once when the image needed no transformation', () => {
        const revoked: string[] = [];
        vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));
        cropper.imageLoaded.emit(loadedImage('blob:same', 'blob:same'));
        fixture.destroy();
        expect(revoked).toEqual(['blob:same']);
      });

      it('can be destroyed only once the library has answered: loaded, ready or failed', () => {
        const dialog = fixture.componentInstance;
        expect(dialog.isReleasable()).toBe(false);
        let released = 0;
        dialog.released.subscribe(() => released++);
        cropper.imageLoaded.emit(loadedImage('blob:a', 'blob:a'));
        expect(dialog.isReleasable()).toBe(true);
        cropper.cropperReady.emit(area);
        expect(released).toBe(1);
      });

      it('counts a failed load as an answer', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        cropper.loadImageFailed.emit();
        expect(fixture.componentInstance.isReleasable()).toBe(true);
      });

      it('does not touch the global URL.createObjectURL', () => {
        const mine = vi.spyOn(URL, 'createObjectURL');
        expect(URL.createObjectURL).toBe(mine);
        fixture.destroy();
        expect(URL.createObjectURL).toBe(mine);
      });
    });
  });

  describe('with an image the browser does not read', () => {
    it('refuses with the «not an image» text, and never opens the library', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      await open(800, 800, true);
      await vi.waitFor(() => expect(results).toHaveLength(1));
      expect(results[0]).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.unreadable });
      expect(stubOf()).toBeNull();
    });

    it('says the image is too small, not «not an image», for one pixel in a side', async () => {
      await open(1, 600);
      await vi.waitFor(() => expect(results).toHaveLength(1));
      expect(results[0]).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.tooSmall });
    });
  });

  describe('with a very big photo', () => {
    it('gives the library a shrunk copy, in the same type and name', async () => {
      vi.stubGlobal('createImageBitmap', undefined);
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
        return {
          drawImage: () => undefined,
          getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) }),
        } as unknown as CanvasRenderingContext2D;
      } as never);
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
        callback: BlobCallback,
        type?: string,
      ) {
        callback(new Blob(['small'], { type }));
      } as never);
      await open(8000, 6000);
      await loaded();
      const given = stubOf().componentInstance.imageFile()!;
      expect(given).not.toBe(fixture.componentInstance.file());
      expect(given.name).toBe('me.jpg');
      expect(given.type).toBe('image/jpeg');
    });

    it('refuses with failed when the shrunk copy is empty, never a white file', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.stubGlobal('createImageBitmap', undefined);
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
        // Il canvas ridotto è vuoto, l'immagine originale no
        let last: unknown;
        return {
          drawImage: (source: unknown) => (last = source),
          getImageData: () => ({
            data: new Uint8ClampedArray([0, 0, 0, last instanceof HTMLCanvasElement ? 0 : 255]),
          }),
        } as unknown as CanvasRenderingContext2D;
      } as never);
      await open(8000, 6000);
      await vi.waitFor(() => expect(results).toHaveLength(1));
      expect(results[0]).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.failed });
      expect(stubOf()).toBeNull();
    });
  });
});
