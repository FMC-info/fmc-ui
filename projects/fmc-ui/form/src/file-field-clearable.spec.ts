import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcFileField } from './file-field';
import {
  FMC_IMAGE_CROPPER,
  type FmcImageCropper,
  type FmcImageCropRequest,
  type FmcImageCropResult,
} from './image-cropper';

// Campo file «clearable»: «Rimuovi» mette '' (da togliere), «Annulla» rimette null (invariato)
@Component({
  imports: [ReactiveFormsModule, FmcFileField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-file-field
      fieldId="logo"
      label="Dark logo"
      image
      accept="image/*"
      [clearable]="clearable()"
      [required]="required()"
      [aspectRatio]="ratio()"
      [currentUrl]="currentUrl()"
      [readonly]="locked()"
      [formControl]="logo"
    />
  `,
})
class Host {
  readonly logo = new FormControl<File | '' | null>(null);
  readonly currentUrl = signal<string | null>('/media/logo.png');
  readonly clearable = signal(true);
  readonly required = signal(false);
  readonly ratio = signal<number | null>(null);
  readonly locked = signal(false);
}

function choose(input: HTMLInputElement, ...files: File[]) {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change'));
}

describe('fmc-file-field clearable', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  const originals = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const input = () => el.querySelector<HTMLInputElement>('#logo')!;
  const remove = () => el.querySelector<HTMLButtonElement>('button.fmc-file-remove');
  const preview = () => el.querySelector('img.fmc-file-preview');
  const status = () => el.querySelector('[role="status"]')!.textContent!.trim();
  const settle = () => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };
  /** Ritaglio finto: risponde `answer`, e tiene le richieste. */
  let requests: FmcImageCropRequest[];
  let answer: () => Promise<FmcImageCropResult>;

  beforeEach(() => {
    URL.createObjectURL = vi.fn((file: File) => `blob:${file.name}`) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    requests = [];
    answer = () => Promise.resolve({ status: 'cancelled' });
    const cropper: FmcImageCropper = {
      crop: (request) => {
        requests.push(request);
        return answer();
      },
    };
    TestBed.configureTestingModule({
      providers: [{ provide: FMC_IMAGE_CROPPER, useValue: cropper }],
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    settle();
  });

  afterEach(() => {
    URL.createObjectURL = originals.create;
    URL.revokeObjectURL = originals.revoke;
  });

  it('shows «Remove» only with a saved file, with the field label in its name', () => {
    const button = remove()!;
    expect(button.type).toBe('button');
    expect(button.textContent!.trim()).toBe('Remove');
    expect(button.getAttribute('aria-label')).toBe('Remove Dark logo');
    expect(preview()!.getAttribute('src')).toBe('/media/logo.png');
  });

  it('shows no button without clearable, without a saved file, or when read-only or disabled', () => {
    host.clearable.set(false);
    settle();
    expect(remove()).toBeNull();
    host.clearable.set(true);
    host.currentUrl.set(null);
    settle();
    expect(remove()).toBeNull();
    host.currentUrl.set('/media/logo.png');
    host.locked.set(true);
    settle();
    expect(remove()).toBeNull();
    host.locked.set(false);
    host.logo.disable();
    settle();
    expect(remove()).toBeNull();
  });

  it('marks the saved file for removal: value empty string, no preview, text, «Cancel»', () => {
    remove()!.click();
    settle();
    expect(host.logo.value).toBe('');
    expect(preview()).toBeNull();
    expect(el.textContent).toContain('The file will be removed when you save.');
    expect(remove()!.textContent!.trim()).toBe('Cancel');
    expect(remove()!.getAttribute('aria-label')).toBe('Cancel removal of Dark logo');
    expect(el.querySelector('label.fmc-file-button')!.textContent!.trim()).toBe('Choose image');
    expect(input().getAttribute('aria-describedby')).toContain('logo-removed');
    expect(status()).toBe('The file will be removed when you save.');
  });

  it('«Cancel» goes back to null (unchanged) and shows the preview again', () => {
    remove()!.click();
    settle();
    remove()!.click();
    settle();
    expect(host.logo.value).toBeNull();
    expect(preview()!.getAttribute('src')).toBe('/media/logo.png');
    expect(remove()!.textContent!.trim()).toBe('Remove');
    expect(el.textContent).not.toContain('will be removed');
    expect(status()).toBe('Removal cancelled.');
  });

  it('keeps the same button, so the focus does not get lost when it changes', () => {
    const button = remove()!;
    button.focus();
    button.click();
    settle();
    expect(remove()).toBe(button);
    expect(document.activeElement).toBe(button);
    button.click();
    settle();
    expect(remove()).toBe(button);
  });

  it('a file chosen after «Remove» wins, and then there is no button', () => {
    remove()!.click();
    settle();
    const file = new File(['a'], 'new.png', { type: 'image/png' });
    choose(input(), file);
    settle();
    expect(host.logo.value).toBe(file);
    expect(el.textContent).not.toContain('will be removed');
    expect(remove()).toBeNull();
    expect(preview()!.getAttribute('src')).toBe('blob:new.png');
  });

  it('a file just chosen (not saved) has no button: today behaviour', () => {
    const file = new File(['a'], 'new.png', { type: 'image/png' });
    choose(input(), file);
    settle();
    expect(host.logo.value).toBe(file);
    expect(remove()).toBeNull();
  });

  it('a refused file after «Remove» does not undo the removal', () => {
    remove()!.click();
    settle();
    choose(input(), new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }));
    settle();
    expect(host.logo.value).toBe('');
    expect(host.logo.invalid).toBe(true);
    expect(remove()!.textContent!.trim()).toBe('Cancel');
    // «Cancel» toglie anche l'errore del file rifiutato: controllo valido, nessun messaggio
    remove()!.click();
    settle();
    expect(host.logo.value).toBeNull();
    expect(host.logo.valid).toBe(true);
    expect(el.querySelector('.fmc-field-error')).toBeNull();
  });

  it('when the saved file disappears the removal ends, without marking the form as changed', () => {
    remove()!.click();
    settle();
    host.logo.markAsPristine();
    const seen: unknown[] = [];
    host.logo.valueChanges.subscribe((v) => seen.push(v));
    host.currentUrl.set(null);
    settle();
    expect(host.logo.value).toBeNull();
    expect(host.logo.dirty).toBe(false);
    expect(seen).toEqual([null]);
    expect(remove()).toBeNull();
    expect(el.textContent).not.toContain('will be removed');
  });

  it('when the saved file disappears, the error of a refused file goes too', () => {
    remove()!.click();
    settle();
    choose(input(), new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }));
    settle();
    expect(host.logo.invalid).toBe(true);
    host.currentUrl.set(null);
    settle();
    expect(host.logo.valid).toBe(true);
    expect(el.querySelector('.fmc-field-error')).toBeNull();
  });

  it('a new file saved after «Remove» ends the pending removal: cancelling the picker keeps it', () => {
    remove()!.click();
    settle();
    const file = new File(['a'], 'new.png', { type: 'image/png' });
    choose(input(), file);
    settle();
    host.currentUrl.set('/media/new.png');
    settle();
    choose(input());
    settle();
    expect(host.logo.value).toBeNull();
  });

  it('turning clearable off while marked for removal puts the value back to null', () => {
    remove()!.click();
    settle();
    host.clearable.set(false);
    settle();
    expect(host.logo.value).toBeNull();
    expect(el.textContent).not.toContain('will be removed');
    expect(preview()).not.toBeNull();
  });

  it('a new address for the same file does not cancel the removal', () => {
    remove()!.click();
    settle();
    host.currentUrl.set('/media/logo.png?v=2');
    settle();
    expect(host.logo.value).toBe('');
    expect(remove()!.textContent!.trim()).toBe('Cancel');
  });

  it('has the state only when clearable: with it off, an empty string changes nothing', () => {
    host.clearable.set(false);
    settle();
    host.logo.setValue('');
    settle();
    expect(preview()!.getAttribute('src')).toBe('/media/logo.png');
    expect(el.textContent).not.toContain('will be removed');
    expect(remove()).toBeNull();
    expect(el.querySelector('[role="status"]')).toBeNull();
  });

  it('a required field marked for removal asks for a file again', () => {
    host.required.set(true);
    settle();
    expect(input().required).toBe(false);
    remove()!.click();
    settle();
    expect(input().required).toBe(true);
  });

  it('a disabled field marked for removal keeps the state and shows no button', () => {
    remove()!.click();
    settle();
    host.logo.disable();
    settle();
    expect(remove()).toBeNull();
    expect(host.logo.value).toBe('');
    expect(el.textContent).toContain('will be removed');
  });

  describe('with the cropper', () => {
    const picture = (name = 'big.jpg') => new File(['x'], name, { type: 'image/jpeg' });
    const flush = async () => {
      await fixture.whenStable();
      settle();
    };

    beforeEach(() => {
      host.ratio.set(1);
      settle();
    });

    it('«Remove» with the window open aborts the crop', () => {
      let signal: AbortSignal | undefined;
      answer = () => {
        signal = requests[0].signal;
        return new Promise(() => undefined);
      };
      choose(input(), picture());
      expect(remove()).not.toBeNull();
      remove()!.click();
      settle();
      expect(signal!.aborted).toBe(true);
      expect(host.logo.value).toBe('');
    });

    it('a crop cancelled after «Remove» leaves the removal as it was', async () => {
      remove()!.click();
      settle();
      choose(input(), picture());
      await flush();
      expect(requests).toHaveLength(1);
      expect(host.logo.value).toBe('');
      expect(remove()!.textContent!.trim()).toBe('Cancel');
    });

    it('a cropped file after «Remove» wins', async () => {
      const cropped = picture('cropped.jpg');
      answer = () => Promise.resolve({ status: 'done', file: cropped });
      remove()!.click();
      settle();
      choose(input(), picture());
      await flush();
      expect(host.logo.value).toBe(cropped);
    });
  });

  it('«Remove», a new file, then the picker reopened and cancelled: back to the removal', () => {
    remove()!.click();
    settle();
    const file = new File(['a'], 'new.png', { type: 'image/png' });
    choose(input(), file);
    settle();
    expect(host.logo.value).toBe(file);
    choose(input());
    settle();
    expect(host.logo.value).toBe('');
    expect(remove()!.textContent!.trim()).toBe('Cancel');
    expect(preview()).toBeNull();
  });

  it('«Remove», «Cancel», a new file, then the picker cancelled: unchanged (null)', () => {
    remove()!.click();
    settle();
    remove()!.click();
    settle();
    choose(input(), new File(['a'], 'new.png', { type: 'image/png' }));
    settle();
    choose(input());
    settle();
    expect(host.logo.value).toBeNull();
    expect(remove()!.textContent!.trim()).toBe('Remove');
  });

  it('shows the removed state from a value written by the form, and reset clears it', () => {
    host.logo.setValue('');
    settle();
    expect(preview()).toBeNull();
    expect(remove()!.textContent!.trim()).toBe('Cancel');
    host.logo.reset();
    settle();
    expect(preview()!.getAttribute('src')).toBe('/media/logo.png');
    expect(remove()!.textContent!.trim()).toBe('Remove');
  });
});
