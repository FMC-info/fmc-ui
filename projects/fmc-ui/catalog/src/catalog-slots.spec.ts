import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FmcCropCatalog } from '@fmc/ui/crop';
import { FMC_CHART_LOADER } from '@fmc/ui/dashboard';
import { FmcReorderCatalog } from '@fmc/ui/reorder';
import { FmcCatalog } from './catalog';

class NoChart {
  update(): void {
    /* niente da disegnare */
  }
  destroy(): void {
    /* niente da togliere */
  }
}

// Le sezioni di reorder e crop stanno nei loro pacchetti (peer facoltative) e il progetto le
// proietta negli slot del catalogo: qui si prova che gli slot le mostrano così come sono scritti
// nel README.
@Component({
  imports: [FmcCatalog, FmcReorderCatalog, FmcCropCatalog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fmc-catalog>
      <fmc-reorder-catalog fmcCatalogReorder />
      <fmc-crop-catalog fmcCatalogCrop />
    </fmc-catalog>
  `,
})
class Host {}

describe('@fmc/ui/catalog projected sections', () => {
  it('shows the row reorder and image crop sections in their slots', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: FMC_CHART_LOADER, useValue: () => Promise.resolve(NoChart) }],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const reorder = el.querySelector('#fmc-catalog-reorder');
    const crop = el.querySelector('#fmc-catalog-crop');
    expect(reorder?.textContent).toContain('Row reorder');
    expect(crop?.textContent).toContain('Image crop');
    // Dentro la pagina-catalogo, non in coda all'host
    expect(reorder!.closest('main')).not.toBeNull();
    expect(crop!.closest('main')).not.toBeNull();
    // Il campo per provare il ritaglio c'è, con la proporzione 1:1 del catalogo
    expect(crop!.parentElement!.querySelector('input[type="file"]')).not.toBeNull();
    expect(el.querySelectorAll('.fmc-crop-sample button, .fmc-crop-sample input')).toHaveLength(1);
    // A render of the whole catalog: 1.5 s alone, up to 8 s while the full suite loads the CPU
  }, 20_000);
});
