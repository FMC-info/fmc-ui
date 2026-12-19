import { Component, forwardRef, input, output } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FmcImageCropperService, provideFmcImageCropper } from '@fmc/ui/crop';
import type { FmcImageCropResult } from '@fmc/ui/form';
import { ImageCropperComponent } from 'ngx-image-cropper';
// La finestra non è esportata: il punto di ingresso la carica con `import()` alla prima immagine
import { FmcCropDialog } from '../../../crop/src/crop-dialog';
import type { Scenario, ScenarioContext } from '../scenario';
import { must } from './helpers';

/*
 * La finestra di ritaglio, montata come fanno i suoi spec: al posto di `image-cropper` una
 * copia finta (jsdom non carica le immagini) e un browser finto che «decodifica» l'immagine.
 * I testi dei rifiuti non stanno nel DOM: la finestra li restituisce in `finished` e il servizio
 * nel risultato, e qui si controllano come `message`.
 */

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

@Component({
  selector: 'image-cropper',
  providers: [{ provide: ImageCropperComponent, useExisting: forwardRef(() => StubCropper) }],
  // Come la libreria vera, che mette il nome del riquadro su questo elemento
  template:
    '<div class="ngx-ic-cropper" tabindex="0" [attr.aria-label]="cropperFrameAriaLabel()"></div>',
})
class StubCropper {
  readonly imageFile = input<File>();
  readonly maintainAspectRatio = input<boolean>();
  readonly aspectRatio = input<number>();
  readonly autoCrop = input<boolean>();
  readonly hideResizeSquares = input<boolean>();
  readonly format = input<string>();
  readonly initialStepSize = input<number>();
  readonly cropperFrameAriaLabel = input<string>();
  readonly cropper = input<Box>();
  readonly imageLoaded = output<unknown>();
  readonly cropperReady = output<{ width: number; height: number }>();
  readonly cropperChange = output<Box>();
  readonly loadImageFailed = output<void>();
  crop = () => undefined;
}

/** L'immagine che «decodifica» il browser: dimensioni e riuscita si decidono dallo scenario. */
class FakeImage {
  static width = 800;
  static height = 800;
  static fail = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = FakeImage.width;
  naturalHeight = FakeImage.height;
  width = FakeImage.width;
  height = FakeImage.height;
  set src(_value: string) {
    queueMicrotask(() => (FakeImage.fail ? this.onerror?.() : this.onload?.()));
  }
}

const FULL: Box = { x1: 50, y1: 0, x2: 350, y2: 300 };
const AREA = { width: 400, height: 300 };

async function until(ctx: ScenarioContext, condition: () => boolean, what: string): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    await ctx.settle();
    if (condition()) return;
    await ctx.wait(5);
  }
  throw new Error(`never happened: ${what}`);
}

interface Opened {
  fixture: ComponentFixture<FmcCropDialog>;
  results: FmcImageCropResult[];
}

async function open(
  ctx: ScenarioContext,
  width: number,
  height: number,
  fail = false,
): Promise<Opened> {
  FakeImage.width = width;
  FakeImage.height = height;
  FakeImage.fail = fail;
  const results: FmcImageCropResult[] = [];
  const fixture = await ctx.mount(
    FmcCropDialog,
    {
      file: new File(['x'], 'me.jpg', { type: 'image/jpeg' }),
      aspectRatio: 1,
      maxSize: 1024,
    },
    // Un'immagine che non si legge si rifiuta subito: si ascolta prima del primo disegno
    (created) => created.componentInstance.finished.subscribe((result) => results.push(result)),
  );
  return { fixture, results };
}

const stubOf = (fixture: ComponentFixture<unknown>): StubCropper | null =>
  (fixture.debugElement.query(By.directive(StubCropper))?.componentInstance as StubCropper) ?? null;

/** Il testo di un rifiuto, come lo restituisce la finestra o il servizio. */
function refusal(
  ctx: ScenarioContext,
  state: string,
  result: FmcImageCropResult | undefined,
): void {
  if (result?.status !== 'refused') throw new Error(`${state}: the window did not refuse`);
  ctx.message(state, 'message of the refusal', result.message);
}

const cropDialog: Scenario = {
  component: 'FmcCropDialog',
  providers: [provideFmcImageCropper()],
  setup() {
    TestBed.overrideComponent(FmcCropDialog, {
      remove: { imports: [ImageCropperComponent] },
      add: { imports: [StubCropper] },
    });
  },
  async run(ctx) {
    vi.stubGlobal('Image', FakeImage);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const canvas = {
      getContext: vi.spyOn(HTMLCanvasElement.prototype, 'getContext'),
      toBlob: vi.spyOn(HTMLCanvasElement.prototype, 'toBlob'),
    };
    try {
      // L'immagine che si carica, poi pronta, poi al lavoro
      let { fixture, results } = await open(ctx, 800, 800);
      await until(ctx, () => stubOf(fixture) !== null, 'the cropper appears');
      const cropper = stubOf(fixture)!;
      await ctx.check('loading the image');
      cropper.cropperChange.emit(FULL);
      cropper.cropperReady.emit(AREA);
      await ctx.check('ready: the area, the zoom, the buttons');

      canvas.getContext.mockImplementation(function (this: HTMLCanvasElement) {
        return {
          fillRect: () => undefined,
          canvas: this,
          drawImage: () => undefined,
        } as unknown as CanvasRenderingContext2D;
      } as never);
      let finish: () => void = () => undefined;
      canvas.toBlob.mockImplementation(function (callback: BlobCallback, type?: string) {
        finish = () => callback(new Blob(['pixels'], { type }));
      } as never);
      cropper.imageLoaded.emit({
        original: { objectUrl: 'blob:o' },
        transformed: { objectUrl: 'blob:o', image: {}, size: { width: 4000, height: 3000 } },
      });
      await ctx.settle();
      must<HTMLButtonElement>(fixture.nativeElement, '.fmc-crop-button-primary').click();
      await ctx.check('busy: preparing the image');
      finish();
      await until(ctx, () => results.length > 0, 'the area is cut');
      fixture.destroy();

      // Rifiuti: la libreria non mostra l'immagine, il browser non la legge, è troppo piccola
      ({ fixture, results } = await open(ctx, 800, 800));
      await until(ctx, () => stubOf(fixture) !== null, 'the cropper appears');
      stubOf(fixture)!.loadImageFailed.emit();
      await ctx.settle();
      refusal(ctx, 'refused: the library cannot show the image', results[0]);
      fixture.destroy();

      ({ fixture, results } = await open(ctx, 800, 800, true));
      await until(ctx, () => results.length > 0, 'the image is refused');
      refusal(ctx, 'refused: the browser cannot read the image', results[0]);
      fixture.destroy();

      ({ fixture, results } = await open(ctx, 1, 600));
      await until(ctx, () => results.length > 0, 'the image is refused');
      refusal(ctx, 'refused: the image is too small', results[0]);
      fixture.destroy();

      // Il servizio che apre la finestra: formati che non si ritagliano, file che non è un'immagine,
      // pezzo di codice che non si carica
      const service = TestBed.inject(FmcImageCropperService);
      const base = { aspectRatio: 1, maxSize: 1024 };
      refusal(
        ctx,
        'service: a GIF',
        await service.crop({ ...base, file: new File(['x'], 'a.gif', { type: 'image/gif' }) }),
      );
      refusal(
        ctx,
        'service: not an image',
        await service.crop({
          ...base,
          file: new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }),
        }),
      );
      vi.spyOn(
        service as unknown as { loadDialog(): Promise<unknown> },
        'loadDialog',
      ).mockRejectedValue(new Error('Failed to fetch dynamically imported module'));
      refusal(
        ctx,
        'service: the window could not be loaded',
        await service.crop({
          ...base,
          file: new File(['xxxxxxxx'], 'me.jpg', { type: 'image/jpeg' }),
        }),
      );
    } finally {
      errors.mockRestore();
      canvas.getContext.mockRestore();
      canvas.toBlob.mockRestore();
      vi.unstubAllGlobals();
    }
  },
};

export const cropScenarios: readonly Scenario[] = [cropDialog];
