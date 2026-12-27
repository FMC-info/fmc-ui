import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  isDevMode,
  model,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { watchTabsScroll } from './scroll';
import { FmcTabsVariant } from './tabs';

/**
 * Schede locali: il contenuto sta nella stessa pagina.
 *
 *   <fmc-tab-group variant="menu" label="Customer" [(selectedIndex)]="index">
 *     <fmc-tab label="Info">...</fmc-tab>
 *     <fmc-tab label="Hours">...</fmc-tab>
 *   </fmc-tab-group>
 *
 * Modello ARIA completo: `tablist`, `tab` e `tabpanel` legati con `aria-controls` e
 * `aria-labelledby`, `aria-selected`, una sola scheda nell'ordine del Tab (`tabindex` mobile).
 * Tastiera: frecce sinistra e destra (si ricomincia dall'altra parte), Home e Fine.
 * Attivazione automatica: la scheda col focus si apre subito, perché i pannelli sono già nella
 * pagina (niente caricamenti da aspettare); clic, Invio e Spazio la aprono come sempre.
 * I pannelli non attivi restano nella pagina con `hidden`, così lo stato dei loro campi si
 * conserva. Sul telefono le schede scorrono in orizzontale.
 *
 * Le `fmc-tab` devono essere figli diretti del gruppo (anche dentro `@if` e `@for`): non si
 * cercano più in profondità, così due gruppi uno dentro l'altro non si confondono. Se una scheda
 * si toglie o si aggiunge, la scheda aperta resta la stessa (`selectedIndex` la segue e emette il
 * nuovo indice); se quella aperta sparisce o l'indice è fuori intervallo, si ferma ai bordi.
 * Stile in `@fmc/ui/styles/tabs.css`. Solo da sinistra a destra (niente RTL).
 */

let nextGroupId = 0;

// Written before the group: its query reads this class as the module loads, and under JIT
// (the tests of a site) a class written further down is still undefined
/** Una scheda locale: `label` è il testo della scheda, il contenuto è il suo pannello. */
@Component({
  selector: 'fmc-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'tabpanel',
    tabindex: '0',
    '[id]': 'panelId()',
    '[attr.aria-labelledby]': 'tabId()',
    '[hidden]': '!active()',
  },
  template: '<ng-content />',
})
export class FmcTab {
  readonly label = input.required<string>();

  private readonly group: FmcTabGroup = inject(FmcTabGroup);
  private readonly index = computed(() => this.group.tabs().indexOf(this));
  protected readonly active = computed(() => this.index() === this.group.current());
  protected readonly panelId = computed(() => `${this.group.id}-panel-${this.index()}`);
  protected readonly tabId = computed(() => `${this.group.id}-tab-${this.index()}`);

  constructor() {
    // Solo in sviluppo: una scheda dentro un altro elemento non è un figlio diretto, il gruppo
    // non la vede e resterebbe senza scheda né pannello collegato
    afterNextRender(() => {
      if (isDevMode() && this.index() < 0) {
        console.error(
          `fmc-tab "${this.label()}" is not a direct child of fmc-tab-group: the group ignores it.`,
        );
      }
    });
  }
}

@Component({
  selector: 'fmc-tab-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #list
      role="tablist"
      [class]="listClass()"
      [attr.aria-label]="label()"
      (keydown)="onKeydown($event)"
    >
      @for (tab of tabs(); track tab; let i = $index) {
        <button
          #tabButton
          type="button"
          role="tab"
          class="tab"
          [id]="tabId(i)"
          [attr.aria-selected]="i === current()"
          [attr.aria-controls]="panelId(i)"
          [attr.tabindex]="i === current() ? 0 : -1"
          (click)="select(i)"
        >
          {{ tab.label() }}
        </button>
      }
    </div>
    <div class="fmc-tabs-panel" [class]="panelClass()">
      <ng-content />
    </div>
  `,
})
export class FmcTabGroup {
  readonly variant = input<FmcTabsVariant>('lift');
  /** Nome dell'insieme di schede per i lettori di schermo (obbligatorio: ci sono più gruppi). */
  readonly label = input.required<string>();
  /**
   * Indice della scheda aperta, da 0: vale come indice iniziale e, con `[(selectedIndex)]`, resta
   * allineato; `selectedIndexChange` è l'output del cambio. Fuori intervallo si ferma ai bordi.
   */
  readonly selectedIndex = model(0);

  readonly tabs = contentChildren(FmcTab);
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');
  readonly id = `fmc-tabs-${nextGroupId++}`;

  /** Indice della scheda aperta, già riportato dentro l'intervallo. */
  readonly current = computed(() =>
    Math.min(Math.max(0, this.selectedIndex()), Math.max(0, this.tabs().length - 1)),
  );
  protected readonly listClass = computed(
    () =>
      'tabs fmc-tab-list ' +
      (this.variant() === 'lift' ? 'tabs-lift fmc-tabs-lift' : 'tabs-border fmc-tabs-menu'),
  );
  protected readonly panelClass = computed(() =>
    this.variant() === 'lift' ? 'fmc-tabs-panel-lift' : 'fmc-tabs-panel-menu',
  );

  /** Elenco e scheda aperta all'ultimo controllo: serve a seguire la scheda se cambia l'elenco. */
  private lastTabs: readonly FmcTab[] | undefined;
  private openTab: FmcTab | undefined;

  constructor() {
    // Tiene `selectedIndex` allineato a ciò che si vede (emettendo il cambio) e fa seguire la
    // scheda aperta se un'altra viene tolta o aggiunta prima di lei
    effect(() => {
      const tabs = this.tabs();
      const index = this.selectedIndex();
      if (tabs.length === 0) return;
      untracked(() => {
        const listChanged = tabs !== this.lastTabs;
        const followed = listChanged && this.openTab ? tabs.indexOf(this.openTab) : -1;
        const target = followed >= 0 ? followed : this.current();
        this.lastTabs = tabs;
        this.openTab = tabs[target];
        if (target !== index) this.selectedIndex.set(target);
      });
    });
    const destroyRef = inject(DestroyRef);
    // Dopo il rendering e solo nel browser (A03)
    afterNextRender(() =>
      watchTabsScroll(this.list().nativeElement, destroyRef, '[aria-selected="true"]'),
    );
  }

  protected tabId(index: number): string {
    return `${this.id}-tab-${index}`;
  }

  protected panelId(index: number): string {
    return `${this.id}-panel-${index}`;
  }

  protected select(index: number): void {
    if (index !== this.current()) this.selectedIndex.set(index);
  }

  protected onKeydown(event: KeyboardEvent): void {
    // Con un modificatore la combinazione è del browser o del sistema (es. Alt+Freccia = indietro)
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const count = this.tabs().length;
    if (count === 0) return;
    const current = this.current();
    let target: number;
    switch (event.key) {
      case 'ArrowRight':
        target = (current + 1) % count;
        break;
      case 'ArrowLeft':
        target = (current - 1 + count) % count;
        break;
      case 'Home':
        target = 0;
        break;
      case 'End':
        target = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.select(target);
    this.buttons()[target]?.nativeElement.focus();
  }
}
