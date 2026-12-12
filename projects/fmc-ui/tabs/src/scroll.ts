import { DestroyRef } from '@angular/core';

/**
 * Scorrimento orizzontale delle schede sul telefono. Si chiama solo dentro `afterNextRender`
 * (mai durante il prerender: A03), perché usa il DOM:
 * - la scheda attiva, quando cambia (attributi aria), si porta in vista con `scrollTo` sul solo
 *   contenitore: `scrollIntoView` sposterebbe anche la pagina;
 * - le classi `fmc-tabs-fade-start` e `fmc-tabs-fade-end` ci sono solo dove c'è altro da scorrere
 *   e si aggiornano anche quando le schede cambiano (aggiunte, tolte, rinominate, font caricati).
 * Pensato per la lettura da sinistra a destra.
 */

/** Larghezza della sfumatura (1.75rem di tabs.css) più un respiro: l'attiva non ci finisce sotto. */
export const FMC_TABS_FADE_MARGIN = 32;

/** Dove portare `scrollLeft` perché la scheda stia in vista fuori dalle sfumature. */
export function scrollTarget(
  scrollLeft: number,
  viewport: number,
  total: number,
  tabLeft: number,
  tabWidth: number,
): number {
  let target = scrollLeft;
  if (tabLeft - FMC_TABS_FADE_MARGIN < target) target = tabLeft - FMC_TABS_FADE_MARGIN;
  else if (tabLeft + tabWidth + FMC_TABS_FADE_MARGIN > target + viewport) {
    target = tabLeft + tabWidth + FMC_TABS_FADE_MARGIN - viewport;
  }
  return Math.min(Math.max(0, target), Math.max(0, total - viewport));
}

export function watchTabsScroll(
  scroller: HTMLElement,
  destroyRef: DestroyRef,
  activeSelector: string,
): void {
  const updateFades = () => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    scroller.classList.toggle('fmc-tabs-fade-start', max > 1 && scroller.scrollLeft > 1);
    scroller.classList.toggle('fmc-tabs-fade-end', max > 1 && scroller.scrollLeft < max - 1);
  };

  // Calcolo a mano e scrollTo sul contenitore (non scrollIntoView): la pagina non si muove
  const reveal = () => {
    const active = scroller.querySelector<HTMLElement>(activeSelector);
    if (!active || scroller.scrollWidth <= scroller.clientWidth) return;
    // Posizione della scheda dentro il contenuto che scorre, misurata dai rettangoli: non
    // dipende da quale elemento sia il suo offsetParent
    const box = active.getBoundingClientRect();
    const left = scrollTarget(
      scroller.scrollLeft,
      scroller.clientWidth,
      scroller.scrollWidth,
      box.left - scroller.getBoundingClientRect().left + scroller.scrollLeft,
      box.width,
    );
    if (left === scroller.scrollLeft) return;
    if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ left });
    else scroller.scrollLeft = left;
  };

  const resizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateFades);
  const watchChildren = () => {
    for (const child of Array.from(scroller.children)) resizes?.observe(child);
  };

  const mutations = new MutationObserver((records) => {
    // Le schede tolte non si osservano più; quelle nuove (e le rimaste) sì
    for (const record of records) {
      for (const node of Array.from(record.removedNodes)) {
        if (node instanceof Element) resizes?.unobserve(node);
      }
    }
    watchChildren();
    // Una scheda aggiunta, tolta o rinominata cambia la larghezza e le sfumature
    updateFades();
    if (records.some((r) => r.type === 'attributes')) reveal();
  });
  mutations.observe(scroller, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-current', 'aria-selected'],
  });
  resizes?.observe(scroller);
  watchChildren();
  scroller.addEventListener('scroll', updateFades, { passive: true });

  // Un font caricato dopo cambia la larghezza delle schede
  let alive = true;
  const onFonts = () => {
    if (!alive) return;
    updateFades();
    reveal();
  };
  void document.fonts?.ready.then(onFonts);

  destroyRef.onDestroy(() => {
    alive = false;
    mutations.disconnect();
    resizes?.disconnect();
    scroller.removeEventListener('scroll', updateFades);
  });

  reveal();
  updateFades();
}
