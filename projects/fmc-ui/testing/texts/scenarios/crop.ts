import { Component, forwardRef, input, output } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FmcImageCropperService, provideFmcImageCropper } from '@fmc/ui/crop';
import type { FmcImageCropResult } from '@fmc/ui/form';
import { ImageCropperComponent } from 'ngx-image-cropper';
// The dialog is not exported: the entry point loads it with `import()`
import { FmcCropDialog } from '../../../crop/src/crop-dialog';
import type { Scenario, ScenarioContext } from '../scenario';
import { must } from './helpers';

// Rejection texts are not in the DOM: they come from `finished` or the service result, checked as `message`.

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

@Component({
  selector: 'image-cropper',
  providers: [{ provide: ImageCropperComponent, useExisting: forwardRef(() => StubCropper) }],
  // Like the real library, which puts the frame name on this element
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
    // An unreadable image is rejected at once: listen before the first render
    (created) => created.componentInstance.finished.subscribe((result) => results.push(result)),
  );
  return { fixture, results };
}

const stubOf = (fixture: ComponentFixture<unknown>): StubCropper | null =>
  (fixture.debugElement.query(By.directive(StubCropper))?.componentInstance as StubCropper) ?? null;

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
