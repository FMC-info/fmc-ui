import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FMC_IMAGE_CROPPER, type FmcImageCropper } from '@fmc/ui/form';
import { FMC_CROP_TEXTS_EN } from '@fmc/ui/texts';
import {
  FMC_CROP_RELEASE_MS,
  FmcImageCropperService,
  provideFmcImageCropper,
} from './crop-service';

describe('provideFmcImageCropper and the cropper service', () => {
  let service: FmcImageCropper;
  let origin: HTMLInputElement;
  // Qualche byte: la libreria ne legge due per cercare l'EXIF e con un solo byte darebbe un errore
  const photo = new File(['xxxxxxxx'], 'me.jpg', { type: 'image/jpeg' });
  const dialog = () => document.querySelector('fmc-crop-dialog');

  /** La finestra si crea al momento: si aspetta che sia nella pagina e aperta. */
  const opened = () =>
    vi.waitFor(() => {
      TestBed.inject(ApplicationRef).tick();
      // toBeTruthy e non not.toBeNull: senza finestra il risultato è undefined, che «non è null»
      expect(dialog()?.querySelector('dialog[open]')).toBeTruthy();
    });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideFmcImageCropper()] });
    service = TestBed.inject(FMC_IMAGE_CROPPER);
    origin = document.body.appendChild(document.createElement('input'));
    origin.focus();
  });

  afterEach(() => {
    // Una finestra chiusa prima del caricamento resta nel DOM (nascosta) fino al tetto di tempo
    document.querySelectorAll('fmc-crop-dialog').forEach((element) => element.remove());
    origin.remove();
  });

  it('registers the service under the token the file field looks for', () => {
    expect(service).toBeInstanceOf(FmcImageCropperService);
  });

  it('refuses a GIF or an SVG without opening anything, and says why', async () => {
    const gif = await service.crop({
      file: new File(['x'], 'a.gif', { type: 'image/gif' }),
      aspectRatio: 1,
      maxSize: 1024,
    });
    const svg = await service.crop({
      file: new File(['x'], 'a.svg', { type: 'image/svg+xml' }),
      aspectRatio: 1,
      maxSize: 1024,
    });
    expect(gif).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.unsupported });
    expect(svg).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.unsupported });
    expect(dialog()).toBeNull();
  });

  it('refuses a file that is not an image as unreadable', async () => {
    const result = await service.crop({
      file: new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }),
      aspectRatio: 1,
      maxSize: 1024,
    });
    expect(result).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.unreadable });
    expect(dialog()).toBeNull();
  });

  it('answers cancelled at once when the field is already gone', async () => {
    const abort = new AbortController();
    abort.abort();
    const result = await service.crop({
      file: photo,
      aspectRatio: 1,
      maxSize: 1024,
      signal: abort.signal,
    });
    expect(result).toEqual({ status: 'cancelled' });
    expect(dialog()).toBeNull();
  });

  it('asks to reload the page when the code of the window cannot be loaded, leaving nothing behind', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(
      service as unknown as { loadDialog(): Promise<unknown> },
      'loadDialog',
    ).mockRejectedValue(new Error('Failed to fetch dynamically imported module'));
    const result = await service.crop({ file: photo, aspectRatio: 1, maxSize: 1024 });
    expect(result).toEqual({ status: 'refused', message: FMC_CROP_TEXTS_EN.loadFailed });
    expect(FMC_CROP_TEXTS_EN.loadFailed).toContain('Reload the page');
    expect(dialog()).toBeNull();
  });

  it('opens the window with the focus inside and, on Cancel, removes it and gives the focus back', async () => {
    const pending = service.crop({
      file: photo,
      aspectRatio: 1,
      maxSize: 1024,
      returnFocusTo: origin,
    });
    await opened();
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(origin);
    const cancel = Array.from(dialog()!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    )!;
    cancel.click();
    expect(await pending).toEqual({ status: 'cancelled' });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(origin);
  });

  it('closes with Esc and gives the focus back to where it was, without being told', async () => {
    const pending = service.crop({ file: photo, aspectRatio: 1, maxSize: 1024 });
    await opened();
    dialog()!
      .querySelector('dialog')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await pending).toEqual({ status: 'cancelled' });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(origin);
  });

  describe('closing before the library has loaded the image', () => {
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      // `complete`: la libreria rifiuta un'immagine che non lo dice
      complete = true;
      naturalWidth = 800;
      naturalHeight = 800;
      width = 800;
      height = 800;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    let createdByLibrary: string[];
    let revoked: string[];
    const host = () => document.querySelector<HTMLElement>('fmc-crop-dialog');
    /** Il componente della libreria c'è e ha messo la sua immagine, ma `load` non è ancora arrivato. */
    const libraryStarted = () =>
      vi.waitFor(() => {
        TestBed.inject(ApplicationRef).tick();
        expect(host()?.querySelector('img.ngx-ic-source-image')).toBeTruthy();
      });

    beforeEach(() => {
      vi.stubGlobal('Image', FakeImage);
      createdByLibrary = [];
      revoked = [];
      const create = URL.createObjectURL.bind(URL);
      vi.spyOn(URL, 'createObjectURL').mockImplementation((object) => {
        const url = create(object);
        createdByLibrary.push(url);
        return url;
      });
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    const cancel = () =>
      Array.from(dialog()!.querySelectorAll('button'))
        .find((b) => b.textContent?.trim() === 'Cancel')!
        .click();

    it('answers at once, hides the window from the screen and from the keyboard, gives the focus back', async () => {
      const pending = service.crop({
        file: photo,
        aspectRatio: 1,
        maxSize: 1024,
        returnFocusTo: origin,
      });
      await libraryStarted();
      cancel();
      expect(await pending).toEqual({ status: 'cancelled' });
      // La libreria aspetta il suo `load`: l'elemento resta nel DOM ma nessuno lo raggiunge
      const element = host()!;
      expect(element.hidden).toBe(true);
      expect(element.inert).toBe(true);
      expect(element.getAttribute('aria-hidden')).toBe('true');
      expect(element.querySelector('dialog[open]')).toBeNull();
      expect(document.activeElement).toBe(origin);
    });

    it('destroys the window, and frees the address, when the library says it has loaded', async () => {
      const pending = service.crop({ file: photo, aspectRatio: 1, maxSize: 1024 });
      await libraryStarted();
      // Un altro Blob, creato dal progetto mentre la finestra è aperta: non è della finestra
      const other = URL.createObjectURL(new Blob(['other']));
      // La preparazione ha già liberato il suo indirizzo: da qui conta solo ciò che si libera dopo
      const before = revoked.length;
      // Chiusa la finestra, l'immagine esce dal DOM ma continua a caricarsi: `load` arriva lo stesso
      const image = host()!.querySelector('img.ngx-ic-source-image')!;
      cancel();
      await pending;
      expect(host()).not.toBeNull();
      expect(revoked).toHaveLength(before);
      image.dispatchEvent(new Event('load'));
      expect(host()).toBeNull();
      expect(revoked.length).toBeGreaterThan(before);
      for (const url of revoked) expect(createdByLibrary).toContain(url);
      expect(revoked).not.toContain(other);
    });

    it('destroys the window anyway after the time limit, if the library never answers', async () => {
      const pending = service.crop({ file: photo, aspectRatio: 1, maxSize: 1024 });
      await libraryStarted();
      vi.useFakeTimers();
      cancel();
      await pending;
      vi.advanceTimersByTime(FMC_CROP_RELEASE_MS - 1);
      expect(host()).not.toBeNull();
      vi.advanceTimersByTime(1);
      expect(host()).toBeNull();
    });

    it('opens a second window after a first one that is still waiting for its library', async () => {
      const first = service.crop({ file: photo, aspectRatio: 1, maxSize: 1024 });
      await libraryStarted();
      cancel();
      await first;
      const second = service.crop({
        file: photo,
        aspectRatio: 1,
        maxSize: 1024,
        returnFocusTo: origin,
      });
      await vi.waitFor(() => {
        TestBed.inject(ApplicationRef).tick();
        expect(
          document.querySelectorAll('fmc-crop-dialog:not([hidden]) dialog[open]'),
        ).toHaveLength(1);
      });
      // La prima, nascosta e inerte, non pesta la seconda
      expect(document.querySelectorAll('fmc-crop-dialog[hidden][aria-hidden="true"]')).toHaveLength(
        1,
      );
      const visible = document.querySelector('fmc-crop-dialog:not([hidden])')!;
      expect(visible.contains(document.activeElement)).toBe(true);
      Array.from(visible.querySelectorAll('button'))
        .find((b) => b.textContent?.trim() === 'Cancel')!
        .click();
      expect(await second).toEqual({ status: 'cancelled' });
      expect(document.activeElement).toBe(origin);
    });

    it('never replaces the global URL.createObjectURL, open or closed', async () => {
      const mine = vi.mocked(URL.createObjectURL);
      const pending = service.crop({ file: photo, aspectRatio: 1, maxSize: 1024 });
      await libraryStarted();
      expect(URL.createObjectURL).toBe(mine);
      cancel();
      await pending;
      expect(URL.createObjectURL).toBe(mine);
    });
  });

  it('closes the window when the field says it is not needed any more', async () => {
    const abort = new AbortController();
    const pending = service.crop({
      file: photo,
      aspectRatio: 1,
      maxSize: 1024,
      returnFocusTo: origin,
      signal: abort.signal,
    });
    await opened();
    abort.abort();
    expect(await pending).toEqual({ status: 'cancelled' });
    expect(dialog()).toBeNull();
  });
});
