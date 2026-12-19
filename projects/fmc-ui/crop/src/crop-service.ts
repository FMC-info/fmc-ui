import {
  ApplicationRef,
  type ComponentRef,
  createComponent,
  EnvironmentInjector,
  type OutputRef,
  type OutputRefSubscription,
  inject,
  Injectable,
  makeEnvironmentProviders,
  type EnvironmentProviders,
} from '@angular/core';
import {
  FMC_IMAGE_CROPPER,
  type FmcImageCropper,
  type FmcImageCropRequest,
  type FmcImageCropResult,
} from '@fmc/ui/form';
import { FMC_CROP_TEXTS } from '@fmc/ui/texts';
import { fmcCropSupport } from './crop-output';

/** Quanto si aspetta, al massimo, che la libreria finisca di caricare prima di distruggerla. */
export const FMC_CROP_RELEASE_MS = 10_000;

/**
 * Ritaglio per `fmc-file-field`: la finestra è un componente creato al momento e tolto alla
 * chiusura. Il codice della finestra (e con lui `ngx-image-cropper`) si carica con `import()` alla
 * prima immagine da ritagliare: resta un pezzo a parte, mai nel pacchetto iniziale (C07).
 *
 * - Non rifiuta mai: ogni esito è un `FmcImageCropResult`, i testi dei rifiuti sono quelli di
 *   `FMC_CROP_TEXTS`.
 * - Un file che non è un'immagine, o è GIF o SVG, si rifiuta prima di caricare la finestra.
 * - A finestra chiusa il focus torna a `returnFocusTo` (il campo), o a ciò che l'aveva prima.
 */
@Injectable()
export class FmcImageCropperService implements FmcImageCropper {
  private readonly environment = inject(EnvironmentInjector);
  private readonly appRef = inject(ApplicationRef);
  private readonly texts = inject(FMC_CROP_TEXTS);

  async crop(request: FmcImageCropRequest): Promise<FmcImageCropResult> {
    const support = fmcCropSupport(request.file);
    if (support !== 'ok') {
      const message = support === 'unsupported' ? this.texts.unsupported : this.texts.unreadable;
      return { status: 'refused', message };
    }
    const returnTo =
      request.returnFocusTo ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    let host: HTMLElement | null = null;
    try {
      const { FmcCropDialog } = await this.loadDialog();
      if (request.signal?.aborted) return { status: 'cancelled' };
      return await new Promise<FmcImageCropResult>((resolve) => {
        const element = document.body.appendChild(document.createElement('fmc-crop-dialog'));
        host = element;
        const ref = createComponent(FmcCropDialog, {
          environmentInjector: this.environment,
          hostElement: element,
        });
        let settled = false;
        const settle = (result: FmcImageCropResult): void => {
          if (settled) return;
          settled = true;
          request.signal?.removeEventListener('abort', onAbort);
          subscription.unsubscribe();
          // Il risultato torna subito al campo e la finestra sparisce: si chiude il `<dialog>`,
          // si nasconde l'elemento e lo si rende inerte (né Tab né lettori di schermo lo
          // raggiungono) e il focus torna al campo. Il componente, con la libreria, si distrugge
          // dopo: vedi `release`
          // `visible` a falso per `fmc-dialog` (che al prossimo rendering non riapre) e il
          // `<dialog>` nativo si chiude subito, senza aspettare un rendering
          ref.instance.close();
          element.querySelector('dialog')?.close();
          element.hidden = true;
          element.inert = true;
          element.setAttribute('aria-hidden', 'true');
          if (returnTo?.isConnected) returnTo.focus();
          resolve(result);
          this.release(ref, element);
        };
        const onAbort = (): void => settle({ status: 'cancelled' });
        const subscription = ref.instance.finished.subscribe(settle);
        request.signal?.addEventListener('abort', onAbort, { once: true });
        ref.setInput('file', request.file);
        ref.setInput('aspectRatio', request.aspectRatio);
        ref.setInput('maxSize', request.maxSize);
        this.appRef.attachView(ref.hostView);
      });
    } catch (error) {
      // Il pezzo della finestra non si è caricato (rete, versione nuova del sito): l'invito a
      // ricaricare la pagina; se un elemento era già nella pagina, si toglie
      console.error('fmc-crop: the crop window could not be loaded', error);
      (host as HTMLElement | null)?.remove();
      return { status: 'refused', message: this.texts.loadFailed };
    }
  }

  /**
   * Distrugge la finestra nascosta. La libreria di ritaglio crea indirizzi `blob:` e li dice solo
   * con `imageLoaded`: distrutta prima, quello non si conoscerebbe mai e resterebbe fino alla
   * chiusura della pagina. Si aspetta quindi che il caricamento finisca (`released`) o, al
   * massimo, `FMC_CROP_RELEASE_MS`.
   */
  private release(
    ref: ComponentRef<{ isReleasable(): boolean; released: OutputRef<void> }>,
    element: HTMLElement,
  ): void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let subscription: OutputRefSubscription | undefined;
    const destroy = (): void => {
      clearTimeout(timer);
      subscription?.unsubscribe();
      ref.destroy();
      element.remove();
    };
    if (ref.instance.isReleasable()) return destroy();
    subscription = ref.instance.released.subscribe(destroy);
    timer = setTimeout(destroy, FMC_CROP_RELEASE_MS);
  }

  /** Il pezzo con la finestra e la libreria di ritaglio: un metodo a parte per poterlo provare. */
  protected loadDialog(): Promise<typeof import('./crop-dialog')> {
    return import('./crop-dialog');
  }
}

/**
 * Registra il ritaglio per i campi file con `aspectRatio` (`@fmc/ui/form`). Va nei provider
 * dell'applicazione, o della rotta lazy che ha i form con immagini:
 *
 *   providers: [provideFmcImageCropper()]
 */
export function provideFmcImageCropper(): EnvironmentProviders {
  return makeEnvironmentProviders([
    FmcImageCropperService,
    { provide: FMC_IMAGE_CROPPER, useExisting: FmcImageCropperService },
  ]);
}
