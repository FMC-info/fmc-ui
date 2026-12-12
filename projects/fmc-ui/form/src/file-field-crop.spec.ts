import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FMC_CROP_MAX_INPUT_SIZE, FmcFileField } from './file-field';
import {
  FMC_IMAGE_CROPPER,
  type FmcImageCropper,
  type FmcImageCropRequest,
  type FmcImageCropResult,
} from './image-cropper';

// Campo file con `aspectRatio`: il ritaglio lo fa il fornitore (token), qui finto e comandato dal test
@Component({
  imports: [ReactiveFormsModule, FmcFileField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (shown()) {
      <fmc-file-field
        fieldId="avatar"
        label="Photo"
        image
        accept="image/*"
        [maxSize]="limit()"
        [aspectRatio]="ratio()"
        [cropMaxSize]="cropMax()"
        [formControl]="avatar"
      />
    }
    <fmc-file-field fieldId="plain" label="Plain" image accept="image/*" [formControl]="plain" />
  `,
})
class Host {
  readonly avatar = new FormControl<File | null>(null);
  readonly plain = new FormControl<File | null>(null);
  readonly ratio = signal<number | string | null>(1);
  readonly limit = signal<number | null>(null);
  readonly shown = signal(true);
  readonly cropMax = signal<number | string | null | undefined>(512);
}

function choose(input: HTMLInputElement, ...files: File[]) {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change'));
}

const picture = (name = 'big.jpg', type = 'image/jpeg') => new File(['original'], name, { type });

describe('fmc-file-field with aspectRatio', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;
  let requests: FmcImageCropRequest[];
  /** Cosa risponde il fornitore finto; con `hold` si decide a mano quando. */
  let answer: () => Promise<FmcImageCropResult>;
  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const field = (id: string) => input(id).closest('fmc-file-field')!;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const originals = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

  function setup(provide = true) {
    requests = [];
    answer = () => Promise.resolve({ status: 'cancelled' });
    const cropper: FmcImageCropper = {
      crop: (request) => {
        requests.push(request);
        return answer();
      },
    };
    TestBed.configureTestingModule({
      providers: provide ? [{ provide: FMC_IMAGE_CROPPER, useValue: cropper }] : [],
    });
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  beforeEach(() => {
    URL.createObjectURL = vi.fn((file: File) => `blob:${file.name}`) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originals.create;
    URL.revokeObjectURL = originals.revoke;
    vi.restoreAllMocks();
  });

  describe('with a cropper provided', () => {
    beforeEach(() => setup());

    it('asks the cropper only for a field with aspectRatio', async () => {
      choose(input('plain'), picture('plain.jpg'));
      await settle();
      expect(requests).toHaveLength(0);
      expect(fixture.componentInstance.plain.value!.name).toBe('plain.jpg');
      choose(input('avatar'), picture());
      await settle();
      expect(requests).toHaveLength(1);
    });

    it('sends the file, the ratio, the size cap and the input to give the focus back to', () => {
      const file = picture();
      choose(input('avatar'), file);
      expect(requests[0].file).toBe(file);
      expect(requests[0].aspectRatio).toBe(1);
      expect(requests[0].maxSize).toBe(512);
      expect(requests[0].returnFocusTo).toBe(input('avatar'));
      expect(requests[0].signal!.aborted).toBe(false);
    });

    it('does not change the value until the crop is done', async () => {
      let finish!: (r: FmcImageCropResult) => void;
      answer = () => new Promise((resolve) => (finish = resolve));
      choose(input('avatar'), picture());
      await settle();
      expect(fixture.componentInstance.avatar.value).toBeNull();
      expect(field('avatar').querySelector('img')).toBeNull();
      finish({ status: 'done', file: picture('big.jpg') });
      await settle();
      expect(fixture.componentInstance.avatar.value).not.toBeNull();
    });

    it('takes the cropped file as the value and shows its preview, not the original', async () => {
      const cropped = new File(['cropped'], 'big.jpg', { type: 'image/jpeg' });
      answer = () => Promise.resolve({ status: 'done', file: cropped });
      choose(input('avatar'), picture('original.jpg'));
      await settle();
      expect(fixture.componentInstance.avatar.value).toBe(cropped);
      expect(field('avatar').querySelector('img')!.getAttribute('src')).toBe('blob:big.jpg');
      expect(field('avatar').querySelector('.fmc-file-info')!.textContent).toContain('big.jpg');
      expect(fixture.componentInstance.avatar.valid).toBe(true);
    });

    it('keeps the value and the preview of before when the user cancels', async () => {
      const first = new File(['first'], 'first.jpg', { type: 'image/jpeg' });
      answer = () => Promise.resolve({ status: 'done', file: first });
      choose(input('avatar'), picture('first-original.jpg'));
      await settle();
      answer = () => Promise.resolve({ status: 'cancelled' });
      choose(input('avatar'), picture('second.jpg'));
      await settle();
      expect(fixture.componentInstance.avatar.value).toBe(first);
      expect(field('avatar').querySelector('img')!.getAttribute('src')).toBe('blob:first.jpg');
      expect(field('avatar').querySelector('.fmc-file-info')!.textContent).toContain('first.jpg');
      // Il campo nativo si svuota: scegliere di nuovo lo stesso file farebbe scattare `change`
      expect(input('avatar').value).toBe('');
    });

    it('cancelling on the first choice leaves the field empty and valid', async () => {
      choose(input('avatar'), picture());
      await settle();
      expect(fixture.componentInstance.avatar.value).toBeNull();
      expect(fixture.componentInstance.avatar.errors).toBeNull();
      expect(field('avatar').querySelector('img')).toBeNull();
    });

    it('shows the text of a refusal on the field, makes it invalid and drops the file', async () => {
      answer = () => Promise.resolve({ status: 'refused', message: 'Not an image I can read.' });
      choose(input('avatar'), picture());
      await settle();
      expect(fixture.componentInstance.avatar.value).toBeNull();
      expect(fixture.componentInstance.avatar.errors).toEqual({ fileCrop: true });
      expect(field('avatar').textContent).toContain('Not an image I can read.');
      expect(input('avatar').getAttribute('aria-invalid')).toBe('true');
      // Un file buono dopo il rifiuto toglie l'errore
      answer = () => Promise.resolve({ status: 'done', file: picture('ok.jpg') });
      choose(input('avatar'), picture());
      await settle();
      expect(fixture.componentInstance.avatar.errors).toBeNull();
      expect(field('avatar').textContent).not.toContain('Not an image I can read.');
    });

    it('does not hold the original to maxSize: a photo heavier than the limit is cropped', async () => {
      // maxSize 4 byte, il file scelto ne ha 8: una foto da telefono pesa 3-12 MB e dopo il ritaglio poco
      fixture.componentInstance.limit.set(4);
      fixture.detectChanges();
      answer = () =>
        Promise.resolve({
          status: 'done',
          file: new File(['ok'], 'big.jpg', { type: 'image/jpeg' }),
        });
      choose(input('avatar'), picture());
      await settle();
      expect(requests).toHaveLength(1);
      expect(fixture.componentInstance.avatar.errors).toBeNull();
      expect(fixture.componentInstance.avatar.value!.size).toBe(2);
    });

    it('refuses at once only a file above the safety ceiling, naming that ceiling', async () => {
      const huge = picture();
      Object.defineProperty(huge, 'size', { value: FMC_CROP_MAX_INPUT_SIZE + 1 });
      choose(input('avatar'), huge);
      await settle();
      expect(requests).toHaveLength(0);
      expect(fixture.componentInstance.avatar.errors).toHaveProperty('fileTooLarge');
      expect(field('avatar').textContent).toContain('50 MB');
    });

    it('empties the native input after a successful crop, so the same photo can be chosen again', async () => {
      const set = vi.fn();
      Object.defineProperty(input('avatar'), 'value', { set, get: () => '' });
      answer = () => Promise.resolve({ status: 'done', file: picture('big.jpg') });
      choose(input('avatar'), picture());
      await settle();
      expect(set).toHaveBeenCalledWith('');
    });

    it('drops the error of an earlier choice when the next one is cancelled', async () => {
      choose(input('avatar'), new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }));
      await settle();
      expect(fixture.componentInstance.avatar.errors).toHaveProperty('fileType');
      choose(input('avatar'), picture());
      await settle();
      expect(fixture.componentInstance.avatar.errors).toBeNull();
      expect(field('avatar').textContent).not.toContain('not accepted');
    });

    it('closes the window when the field is disabled or read-only meanwhile', async () => {
      choose(input('avatar'), picture());
      const { signal } = requests[0];
      fixture.componentInstance.avatar.disable();
      fixture.detectChanges();
      await settle();
      expect(signal!.aborted).toBe(true);
    });

    it('uses the default size cap for a cropMaxSize that is empty, zero, negative or not a number', () => {
      for (const nonsense of [null, undefined, NaN, 0, -5, 'abc', '']) {
        fixture.componentInstance.cropMax.set(nonsense);
        fixture.detectChanges();
        requests.length = 0;
        choose(input('avatar'), picture());
        expect(requests[0].maxSize).toBe(1024);
      }
      fixture.componentInstance.cropMax.set('256');
      fixture.detectChanges();
      choose(input('avatar'), picture());
      expect(requests.at(-1)!.maxSize).toBe(256);
    });

    it('checks the weight again on the cropped file', async () => {
      fixture.componentInstance.limit.set(100);
      fixture.detectChanges();
      answer = () =>
        Promise.resolve({
          status: 'done',
          file: new File(['x'.repeat(200)], 'big.jpg', { type: 'image/jpeg' }),
        });
      choose(input('avatar'), picture());
      await settle();
      expect(requests).toHaveLength(1);
      expect(fixture.componentInstance.avatar.value).toBeNull();
      expect(fixture.componentInstance.avatar.errors).toHaveProperty('fileTooLarge');
      expect(field('avatar').textContent).toContain('too large');
    });

    it('checks the type again on the cropped file', async () => {
      answer = () =>
        Promise.resolve({
          status: 'done',
          file: new File(['x'], 'big.bin', { type: 'text/plain' }),
        });
      choose(input('avatar'), picture());
      await settle();
      expect(fixture.componentInstance.avatar.value).toBeNull();
      expect(fixture.componentInstance.avatar.errors).toHaveProperty('fileType');
    });

    it('does not crop a file of the wrong type: the type error comes first', async () => {
      choose(input('avatar'), new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }));
      await settle();
      expect(requests).toHaveLength(0);
      expect(fixture.componentInstance.avatar.errors).toHaveProperty('fileType');
    });

    it('ignores the answer for a file chosen before another one, and closes its window', async () => {
      const resolvers: ((r: FmcImageCropResult) => void)[] = [];
      answer = () => new Promise((resolve) => resolvers.push(resolve));
      choose(input('avatar'), picture('one.jpg'));
      choose(input('avatar'), picture('two.jpg'));
      expect(requests[0].signal!.aborted).toBe(true);
      expect(requests[1].signal!.aborted).toBe(false);
      resolvers[0]({ status: 'done', file: picture('one-cropped.jpg') });
      await settle();
      expect(fixture.componentInstance.avatar.value).toBeNull();
      resolvers[1]({ status: 'done', file: picture('two-cropped.jpg') });
      await settle();
      expect(fixture.componentInstance.avatar.value!.name).toBe('two-cropped.jpg');
    });

    it('closes the window and drops the answer when the field goes away', async () => {
      let finish!: (r: FmcImageCropResult) => void;
      answer = () => new Promise((resolve) => (finish = resolve));
      choose(input('avatar'), picture());
      const { signal } = requests[0];
      fixture.componentInstance.shown.set(false);
      fixture.detectChanges();
      expect(signal!.aborted).toBe(true);
      finish({ status: 'done', file: picture('late.jpg') });
      await settle();
      expect(fixture.componentInstance.avatar.value).toBeNull();
    });

    it('empties the native input also when the answer arrives after an abort', async () => {
      const set = vi.fn();
      Object.defineProperty(input('avatar'), 'value', { set, get: () => '' });
      let finish!: (r: FmcImageCropResult) => void;
      answer = () => new Promise((resolve) => (finish = resolve));
      choose(input('avatar'), picture());
      fixture.componentInstance.avatar.disable();
      fixture.detectChanges();
      finish({ status: 'cancelled' });
      await settle();
      expect(set).toHaveBeenCalledWith('');
    });

    it('closes the window when the form is reset', async () => {
      choose(input('avatar'), picture());
      fixture.componentInstance.avatar.reset();
      expect(requests[0].signal!.aborted).toBe(true);
    });

    it('treats a cropper that fails as a cancel, and says so to the developer', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      answer = () => Promise.reject(new Error('boom'));
      choose(input('avatar'), picture());
      await settle();
      expect(error).toHaveBeenCalled();
      expect(fixture.componentInstance.avatar.value).toBeNull();
      expect(fixture.componentInstance.avatar.errors).toBeNull();
    });

    it('takes the ratio as a number or a numeric string, and ignores nonsense', async () => {
      fixture.componentInstance.ratio.set('1.5');
      fixture.detectChanges();
      choose(input('avatar'), picture());
      expect(requests[0].aspectRatio).toBe(1.5);
      for (const nonsense of [0, -1, 'abc', null]) {
        fixture.componentInstance.ratio.set(nonsense);
        fixture.detectChanges();
        requests.length = 0;
        choose(input('avatar'), picture());
        await settle();
        expect(requests).toHaveLength(0);
      }
    });
  });

  describe('without a cropper provided', () => {
    beforeEach(() => setup(false));

    it('works as before and warns once, in development', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      choose(input('avatar'), picture('a.jpg'));
      choose(input('avatar'), picture('b.jpg'));
      await settle();
      expect(fixture.componentInstance.avatar.value!.name).toBe('b.jpg');
      expect(field('avatar').querySelector('img')!.getAttribute('src')).toBe('blob:b.jpg');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain('provideFmcImageCropper');
    });

    it('does not warn for a field without aspectRatio', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      choose(input('plain'), picture());
      expect(warn).not.toHaveBeenCalled();
    });
  });
});
