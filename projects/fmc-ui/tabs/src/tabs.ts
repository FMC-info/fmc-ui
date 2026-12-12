import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  Directive,
  DestroyRef,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import { watchTabsScroll } from './scroll';

/**
 * Schede per la navigazione fra pagine, senza dipendere dal router: il progetto proietta i
 * link e ci mette `routerLink`, `routerLinkActive` e `ariaCurrentWhenActive="page"`; la scheda
 * attiva è quella con `aria-current="page"`.
 *
 *   <nav fmcTabs variant="lift" label="Customer sections">
 *     <a fmcTab routerLink="info" routerLinkActive ariaCurrentWhenActive="page">Info</a>
 *   </nav>
 *   <div fmcTabsPanel variant="lift"><router-outlet /></div>
 *
 * ARIA: `nav` con `aria-label` e `aria-current`; non `role="tablist"`, perché le schede sono
 * link a pagine e il tablist chiede la tastiera a frecce e i pannelli. Due varianti: `lift`
 * (schede attaccate al contenuto, DaisyUI `tabs-lift`) e `menu` (voci in fila con la sottolineatura
 * sull'attiva, DaisyUI `tabs-border`). Sul telefono le schede scorrono in orizzontale.
 * Lo stile sta in `@fmc/ui/styles/tabs.css`, da importare nel foglio globale; il progetto fa
 * leggere a Tailwind il codice del pacchetto (`@source` del file fesm di `tabs`), perché le
 * classi di DaisyUI sono scritte lì, e non mette `tab` e `tabs` nell'exclude di DaisyUI.
 * Solo da sinistra a destra (niente RTL).
 */

export type FmcTabsVariant = 'lift' | 'menu';

// Nomi per intero: Tailwind li genera solo se li trova scritti così nel codice del pacchetto
const VARIANT_CLASS: Record<FmcTabsVariant, string> = {
  lift: 'tabs-lift fmc-tabs-lift',
  menu: 'tabs-border fmc-tabs-menu',
};

const FMC_TABS_ACTIVE_SELECTOR = '[aria-current]:not([aria-current="false"])';

@Component({
  selector: 'nav[fmcTabs]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tabs fmc-tabs',
    '[class]': 'variantClass()',
    '[attr.aria-label]': 'label()',
  },
  template: '<ng-content />',
})
export class FmcTabs {
  readonly variant = input<FmcTabsVariant>('lift');
  /** Nome della navigazione per i lettori di schermo (obbligatorio: ci sono più `nav` nella pagina). */
  readonly label = input.required<string>();

  protected variantClass(): string {
    return VARIANT_CLASS[this.variant()];
  }

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    // Dopo il rendering e solo nel browser (A03)
    afterNextRender(() => watchTabsScroll(element, destroyRef, FMC_TABS_ACTIVE_SELECTOR));
  }
}

/** Una scheda di navigazione: un link (o un pulsante) con la classe `tab` di DaisyUI. */
@Directive({
  selector: 'a[fmcTab], button[fmcTab]',
  host: { class: 'tab fmc-tab-link' },
})
export class FmcTabLink {}

/** Riquadro del contenuto sotto le schede, con lo stesso aspetto della variante scelta. */
@Directive({
  selector: '[fmcTabsPanel]',
  host: { class: 'fmc-tabs-panel', '[class]': 'variantClass()' },
})
export class FmcTabsPanel {
  readonly variant = input<FmcTabsVariant>('lift');

  protected variantClass(): string {
    return this.variant() === 'lift' ? 'fmc-tabs-panel-lift' : 'fmc-tabs-panel-menu';
  }
}
