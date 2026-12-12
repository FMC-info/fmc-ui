import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcFileField, FMC_IMAGE_CROPPER } from '@fmc/ui/form';
import { FmcImageCropperService } from './crop-service';

/**
 * Sezione «Image crop» della pagina-catalogo (S11). Sta qui e non in `@fmc/ui/catalog` perché il
 * ritaglio ha bisogno di `ngx-image-cropper`, peer facoltativa: il catalogo non lo importa, così
 * un progetto che non ritaglia non deve installarlo. Chi lo usa mette la sezione nello slot:
 *
 *   <fmc-catalog><fmc-crop-catalog fmcCatalogCrop /></fmc-catalog>
 *
 * Mostra com'è fatta la finestra (disegno fisso, vale anche nelle pagine statiche senza
 * JavaScript) e un campo vero per provarla; il campo ha il suo fornitore, non quello del
 * progetto. Testi in inglese senza traduzione, come il resto del catalogo.
 */
@Component({
  selector: 'fmc-crop-catalog',
  imports: [ReactiveFormsModule, FmcFileField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    FmcImageCropperService,
    { provide: FMC_IMAGE_CROPPER, useExisting: FmcImageCropperService },
  ],
  host: { style: 'display: block' },
  template: `
    <section aria-labelledby="fmc-catalog-crop">
      <h2 id="fmc-catalog-crop">Image crop (&#64;fmc/ui/crop)</h2>
      <p>
        A file field with an <code>aspectRatio</code> opens this window when an image is chosen:
        move the frame (mouse, finger or arrow keys), zoom with the slider or the two buttons, then
        use the area. The file that comes out has the exact proportion, at most
        <code>cropMaxSize</code> pixels on the long side, and no EXIF data.
      </p>
      <div class="fmc-crop-sample" aria-hidden="true">
        <div class="fmc-crop-sample-stage">
          <div class="fmc-crop-sample-frame"></div>
        </div>
        <div class="fmc-crop-zoom">
          <span class="fmc-crop-icon-button"><i class="bi bi-dash-lg"></i></span>
          <input
            type="range"
            class="fmc-crop-slider"
            min="1"
            max="4"
            step="0.05"
            value="2"
            disabled
          />
          <span class="fmc-crop-icon-button"><i class="bi bi-plus-lg"></i></span>
        </div>
        <div class="fmc-crop-sample-actions">
          <span class="fmc-crop-button">Cancel</span>
          <span class="fmc-crop-button fmc-crop-button-primary">Use this area</span>
        </div>
      </div>
      <fmc-file-field
        fieldId="fmc-catalog-crop-field"
        label="Photo (square, 1:1)"
        help="Choose an image to open the crop window."
        accept="image/*"
        image
        [aspectRatio]="1"
        [cropMaxSize]="1024"
        [formControl]="photo"
      />
    </section>
  `,
})
export class FmcCropCatalog {
  protected readonly photo = new FormControl<File | null>(null);
}
