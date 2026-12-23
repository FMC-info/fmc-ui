import { LiveAnnouncer } from '@angular/cdk/a11y';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  isDevMode,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { FMC_REORDER_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';
import { fmcMoveItem } from './move-item';
import { fmcReorderFormat } from './reorder-format';

/**
 * Riordino delle righe di una tabella (o di un elenco) con trascinamento e con pulsanti Su e Giù.
 * Il progetto non conosce il CDK: usa tre elementi del pacchetto.
 *
 *   <tbody fmcReorderList [items]="items()" [disabled]="saving()" (reordered)="reorder($event)">
 *     @for (row of rows(); track row.id) {
 *       <tr [fmcReorderRow]="row.id"><td><fmc-reorder-buttons /></td><td>{{ row.name }}</td></tr>
 *     }
 *   </tbody>
 *
 * La libreria non salva niente: propone il nuovo ordine in `(reordered)` e il progetto lo applica
 * ai suoi dati (e rimette il vecchio se il salvataggio fallisce). Gli id si confrontano con `===`:
 * non si mescolano numeri e stringhe.
 *
 * Accessibilità: la tastiera usa i pulsanti, la maniglia è solo per il puntatore e il dito
 * (`aria-hidden`, fuori dal Tab). I pulsanti restano sempre nel Tab, anche sulla prima e
 * sull'ultima riga e a elenco disabilitato: si segnano con `aria-disabled` e non con `disabled`,
 * perché un pulsante disabilitato che ha il focus lo fa perdere. Lo spostamento si annuncia in
 * una regione `aria-live="polite"` (LiveAnnouncer del CDK) solo quando `items` ha davvero
 * l'ordine proposto; se poi il progetto rimette quello di prima, si annuncia che la riga non si
 * è spostata. Dopo un clic sui pulsanti il focus torna sullo stesso pulsante della stessa riga
 * (anche se le righe sono ridisegnate), ma solo se era su quel pulsante o perso sul body.
 * Lo stile sta in `@fmc/ui/styles/reorder.css`. Solo da sinistra a destra (niente RTL).
 */

export type FmcReorderId = string | number;

/** Una riga come la vede la libreria: l'id (unico) e il nome da leggere ai lettori di schermo. */
export interface FmcReorderItem {
  id: FmcReorderId;
  /** Vuoto: si legge il numero della riga. */
  name: string;
}

/** Il nuovo ordine proposto: gli id nell'ordine nuovo e lo spostamento fatto (indici da 0). */
export interface FmcReorderEvent {
  ids: FmcReorderId[];
  previousIndex: number;
  currentIndex: number;
  /** Id della riga spostata. */
  id: FmcReorderId;
}

type Direction = 'up' | 'down';

// Una proposta si collega a un cambio di `items` per questo tempo (dalla proposta, dalla sua
// applicazione o dalla fine del salvataggio); dopo, un cambio senza relazione non annuncia e non
// muove il focus, e la proposta si chiude da sé. Finché l'elenco è spento con `disabled` (uso
// previsto: un salvataggio lungo) non c'è limite, e la finestra riparte quando si riaccende
const PENDING_MAX_MS = 10_000;

// Valore di `compareDocumentPosition` quando l'altro nodo segue (`Node.DOCUMENT_POSITION_FOLLOWING`;
// `Node` non esiste fuori dal browser)
const DOCUMENT_POSITION_FOLLOWING = 4;

interface Pending {
  id: FmcReorderId;
  /** `null` dopo un trascinamento: il focus non si muove. */
  direction: Direction | null;
  /** Il pulsante premuto, per sapere se il focus è ancora suo. */
  button: HTMLElement | null;
  previousIds: FmcReorderId[];
  proposedIds: FmcReorderId[];
  applied: boolean;
  /** Fino a quando la proposta vale; `null` mentre l'elenco è spento (nessun limite). */
  expiresAt: number | null;
  timer: ReturnType<typeof setTimeout> | null;
  /** L'utente ha toccato altrove dopo il clic: il focus non si rimette. */
  cancelled: boolean;
  cleanup: (() => void) | null;
}

function sameIds(a: readonly FmcReorderId[], b: readonly FmcReorderId[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** Contenitore delle righe (`tbody`, `ul`…): tiene l'elenco, lo stato e l'annuncio. */
@Directive({
  selector: '[fmcReorderList]',
  hostDirectives: [CdkDropList],
  host: {
    class: 'fmc-reorder-list',
    '[class.fmc-reorder-list-disabled]': 'disabled()',
  },
})
export class FmcReorderList {
  /** Le righe nell'ordine attuale. Un elenco nuovo a ogni cambio, mai modificato sul posto. */
  readonly items = input.required<readonly FmcReorderItem[]>();
  /** Spegne trascinamento e pulsanti (es. mentre si salva). */
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Il nuovo ordine proposto dopo un trascinamento o un clic su Su e Giù. */
  readonly reordered = output<FmcReorderEvent>();

  /** @internal Usato da `fmcReorderRow` e `fmc-reorder-buttons`. */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** @internal */
  readonly rows = new Set<FmcReorderRow>();

  private readonly texts = inject(FMC_REORDER_TEXTS);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private pending: Pending | null = null;
  // Dopo un clic sui pulsanti, finché non c'è stato un rendering ogni altro clic si ignora: il
  // progetto ha avuto il tempo di applicare l'ordine (o di rifiutarlo) e i pulsanti sono quelli
  // giusti. Il rendering segue sempre il clic: il gestore è un listener del template
  private unsettled = false;

  constructor() {
    const dropList = inject(CdkDropList);
    dropList.lockAxis = 'y';
    effect(() => {
      const disabled = this.disabled();
      dropList.disabled = disabled;
      untracked(() => this.disabledChanged(disabled));
    });
    const subscription = dropList.dropped.subscribe((event: CdkDragDrop<unknown>) =>
      this.drop(event),
    );
    inject(DestroyRef).onDestroy(() => {
      subscription.unsubscribe();
      this.closePending();
    });

    // Annuncio e focus seguono `items`, non il clic: è lì che si vede se il progetto ha applicato
    // l'ordine, se l'ha rimesso com'era o se non ha fatto niente
    effect(() => {
      const items = this.items();
      untracked(() => this.itemsChanged(items));
    });
  }

  /** @internal Posizione di una riga (da 0), -1 se l'id non è nell'elenco. */
  indexOf(id: FmcReorderId): number {
    return this.items().findIndex((item) => item.id === id);
  }

  /** @internal Nome di una riga per i lettori di schermo; senza nome, il numero della riga. */
  nameOf(id: FmcReorderId): string {
    const index = this.indexOf(id);
    if (index < 0) return '';
    return this.items()[index].name || String(index + 1);
  }

  /** @internal Sposta una riga di `delta` posti (dai pulsanti). */
  move(id: FmcReorderId, delta: -1 | 1, button: HTMLElement | null): void {
    if (this.disabled() || !this.domMatchesItems()) return;
    const from = this.indexOf(id);
    this.propose(from, from + delta, delta < 0 ? 'up' : 'down', button);
  }

  // Partenza e arrivo si ricavano dagli id delle righe registrate, non dagli indici del CDK, che
  // contano gli elementi nel DOM: se il DOM e `items` non coincidono non si propone niente
  private drop(event: CdkDragDrop<unknown>): void {
    if (this.disabled()) return;
    const domIds = this.domMatchesItems();
    if (!domIds) return;
    const element = event.item?.element?.nativeElement;
    const dragged =
      [...this.rows].find((row) => row.element === element)?.id() ?? domIds[event.previousIndex];
    const target = domIds[event.currentIndex];
    if (dragged === undefined || target === undefined) return;
    this.propose(this.indexOf(dragged), this.indexOf(target), null, null);
  }

  /** Gli id delle righe nel DOM, se sono quelli di `items` nello stesso ordine. */
  private domMatchesItems(): FmcReorderId[] | null {
    const domIds = [...this.rows]
      .sort((a, b) =>
        a.element.compareDocumentPosition(b.element) & DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      )
      .map((row) => row.id());
    const itemIds = this.items().map((item) => item.id);
    if (sameIds(domIds, itemIds)) return domIds;
    if (isDevMode()) {
      console.error(
        '[fmcReorderList] The rows in the page do not match `items` (same ids, same order): ' +
          'nothing is proposed. Check that every row has [fmcReorderRow] with the id of its item.',
      );
    }
    return null;
  }

  private propose(
    from: number,
    to: number,
    direction: Direction | null,
    button: HTMLElement | null,
  ): void {
    const items = this.items();
    if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return;
    // Clic ripetuti: finché non c'è stato un rendering, nessun'altra proposta dei pulsanti
    // (il trascinamento non ha blocchi)
    if (direction && this.unsettled) return;
    const previousIds = items.map((item) => item.id);
    const proposedIds = fmcMoveItem(previousIds, from, to);
    const id = items[from].id;
    this.closePending();
    // Prima del `reordered`: il progetto può applicare l'ordine nuovo nello stesso istante
    const pending: Pending = {
      id,
      direction,
      button,
      previousIds,
      proposedIds,
      applied: false,
      expiresAt: null,
      timer: null,
      cancelled: false,
      cleanup: null,
    };
    this.pending = pending;
    this.arm(pending);
    if (direction) {
      this.unsettled = true;
      afterNextRender(() => (this.unsettled = false), { injector: this.injector });
      this.watchPointer(pending);
    }
    this.reordered.emit({ ids: proposedIds, previousIndex: from, currentIndex: to, id });
  }

  // Un tocco o un clic altrove dopo il clic sul pulsante: l'utente ha scelto dove stare e il
  // focus perso sul body (clic su un'area vuota) non è un focus da rimettere. Si ascolta solo
  // mentre la proposta è aperta, e solo da un gestore di evento (A03)
  private watchPointer(pending: Pending): void {
    const document = this.document;
    const onPointerDown = (event: Event) => {
      const button = pending.button;
      if (!button || !event.composedPath().includes(button)) pending.cancelled = true;
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    pending.cleanup = () => document.removeEventListener('pointerdown', onPointerDown, true);
  }

  // La proposta vale per PENDING_MAX_MS: il controllo vero è su `expiresAt` a ogni cambio di
  // `items`; il timer serve solo a chiuderla (e togliere il listener) se `items` non cambia più
  private arm(pending: Pending): void {
    if (pending.timer) clearTimeout(pending.timer);
    pending.expiresAt = Date.now() + PENDING_MAX_MS;
    pending.timer = setTimeout(() => {
      if (this.pending === pending) this.closePending();
    }, PENDING_MAX_MS + 1);
  }

  private disarm(pending: Pending): void {
    if (pending.timer) clearTimeout(pending.timer);
    pending.timer = null;
    pending.expiresAt = null;
  }

  private closePending(): void {
    const pending = this.pending;
    if (!pending) return;
    if (pending.timer) clearTimeout(pending.timer);
    pending.cleanup?.();
    this.pending = null;
  }

  private disabledChanged(disabled: boolean): void {
    const pending = this.pending;
    if (!pending) return;
    if (disabled) {
      // Salvataggio in corso: nessun limite di tempo
      this.disarm(pending);
    } else if (pending.expiresAt === null) {
      // Salvataggio finito. La finestra riparte nel rendering successivo, dopo che il cambio di
      // `items` dello stesso ciclo ha potuto riconoscere «moved» o «notMoved»; se `items` torna
      // com'era in un ciclo dopo (rilettura dal server) c'è ancora tempo per il rollback e per il
      // focus. Poi la proposta si chiude da sola, con il suo listener
      afterNextRender(
        () => {
          if (this.pending === pending && !this.disabled()) this.arm(pending);
        },
        { injector: this.injector },
      );
    }
  }

  private itemsChanged(items: readonly FmcReorderItem[]): void {
    const pending = this.pending;
    if (!pending) return;
    if (pending.expiresAt !== null && Date.now() > pending.expiresAt) {
      this.closePending();
      return;
    }
    const ids = items.map((item) => item.id);
    if (!pending.applied) {
      if (sameIds(ids, pending.proposedIds)) {
        pending.applied = true;
        // La finestra per un eventuale rollback riparte dall'applicazione (se non è spento)
        if (pending.expiresAt !== null) this.arm(pending);
        this.announce(this.texts.moved, pending.id, items);
        this.restoreFocusLater(pending);
      } else if (!sameIds(ids, pending.previousIds)) {
        // Un cambio che con la proposta non c'entra: la proposta è chiusa
        this.closePending();
      }
      return;
    }
    // Applicata: una rilettura con lo stesso ordine non la chiude
    if (sameIds(ids, pending.proposedIds)) return;
    this.closePending();
    if (sameIds(ids, pending.previousIds)) {
      // Il progetto ha rimesso l'ordine di prima (salvataggio fallito)
      this.announce(this.texts.notMoved, pending.id, items);
      this.restoreFocusLater(pending);
    }
  }

  private announce(text: string, id: FmcReorderId, items: readonly FmcReorderItem[]): void {
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) return;
    this.announcer.announce(
      fmcReorderFormat(text, {
        name: items[index].name || String(index + 1),
        position: index + 1,
        total: items.length,
      }),
      'polite',
    );
  }

  private restoreFocusLater(pending: Pending): void {
    if (!pending.direction) return;
    afterNextRender(() => this.restoreFocus(pending), { injector: this.injector });
  }

  private restoreFocus(pending: Pending): void {
    // Solo se il focus è sul pulsante premuto o è andato perso (sul body, perché il pulsante è
    // stato tolto o spostato nella pagina) e l'utente non ha toccato altrove: se è su un altro
    // elemento, anche della lista, o ha cliccato un'area vuota, resta lì
    if (pending.cancelled) return;
    const active = this.document.activeElement;
    if (active && active !== this.document.body && active !== pending.button) return;
    for (const row of this.rows) {
      if (row.id() === pending.id) row.buttons?.focus(pending.direction!);
    }
  }
}

/** Una riga: va sull'elemento che si trascina (`tr`, `li`) con l'id della riga. */
@Directive({
  selector: '[fmcReorderRow]',
  hostDirectives: [CdkDrag],
  host: { class: 'fmc-reorder-row' },
})
export class FmcReorderRow {
  /** Id della riga, lo stesso di `FmcReorderItem.id`. */
  readonly id = input.required<FmcReorderId>({ alias: 'fmcReorderRow' });

  /** @internal */
  readonly list = inject(FmcReorderList);
  /** @internal */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** @internal I pulsanti di questa riga, per rimettere il focus dopo un ridisegno. */
  buttons: FmcReorderButtons | null = null;

  constructor() {
    const drag = inject(CdkDrag);
    // L'anteprima va nel contenitore delle righe (non nel body): così una riga di tabella
    // tiene gli stili delle sue celle; le larghezze delle celle si copiano all'avvio
    drag.previewContainer = 'parent';
    drag.previewClass = 'fmc-reorder-preview';
    effect(() => {
      drag.disabled = this.list.disabled();
    });
    const started = drag.started.subscribe(() => this.preparePreview());

    this.list.rows.add(this);
    inject(DestroyRef).onDestroy(() => {
      started.unsubscribe();
      this.list.rows.delete(this);
    });
  }

  // Il CDK copia la riga in un elemento fuori dal layout a tabella e le celle perderebbero la
  // larghezza delle colonne: si legge dal segnaposto, che sta ancora nella tabella, e si scrive
  // sulla copia. La copia è un doppione della riga: i lettori di schermo la saltano
  private preparePreview(): void {
    const container = this.list.element;
    const preview = container.querySelector<HTMLElement>('.fmc-reorder-preview');
    const placeholder = container.querySelector<HTMLElement>('.cdk-drag-placeholder');
    if (!preview || !placeholder) return;
    preview.setAttribute('aria-hidden', 'true');
    Array.from(preview.children).forEach((cell, index) => {
      const source = placeholder.children[index];
      if (source && cell instanceof HTMLElement) {
        cell.style.width = `${source.getBoundingClientRect().width}px`;
      }
    });
  }
}

/** Maniglia di trascinamento e pulsanti Su e Giù di una riga, da mettere in una sua cella. */
@Component({
  selector: 'fmc-reorder-buttons',
  imports: [CdkDragHandle, FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fmc-reorder-buttons' },
  template: `
    <span class="fmc-reorder-handle" cdkDragHandle aria-hidden="true">
      <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" focusable="false">
        <circle cx="5.5" cy="3.5" r="1.25" />
        <circle cx="10.5" cy="3.5" r="1.25" />
        <circle cx="5.5" cy="8" r="1.25" />
        <circle cx="10.5" cy="8" r="1.25" />
        <circle cx="5.5" cy="12.5" r="1.25" />
        <circle cx="10.5" cy="12.5" r="1.25" />
      </svg>
    </span>
    <button
      #up
      type="button"
      class="fmc-reorder-button"
      [attr.aria-label]="upLabel()"
      [fmcTip]="upTip"
      [attr.aria-disabled]="canMoveUp() ? null : 'true'"
      (click)="moveUp($event)"
    >
      <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
        <path d="M8 4.5 14 10.5l-1.2 1.2L8 6.9l-4.8 4.8L2 10.5z" />
      </svg>
    </button>
    <button
      #down
      type="button"
      class="fmc-reorder-button"
      [attr.aria-label]="downLabel()"
      [fmcTip]="downTip"
      [attr.aria-disabled]="canMoveDown() ? null : 'true'"
      (click)="moveDown($event)"
    >
      <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
        <path d="M8 11.5 2 5.5l1.2-1.2L8 9.1l4.8-4.8L14 5.5z" />
      </svg>
    </button>
  `,
})
export class FmcReorderButtons {
  private readonly row = inject(FmcReorderRow);
  private readonly texts = inject(FMC_REORDER_TEXTS);
  protected readonly upTip = this.texts.moveUpTip;
  protected readonly downTip = this.texts.moveDownTip;
  private readonly upButton = viewChild.required<ElementRef<HTMLButtonElement>>('up');
  private readonly downButton = viewChild.required<ElementRef<HTMLButtonElement>>('down');

  private readonly index = computed(() => this.row.list.indexOf(this.row.id()));
  private readonly name = computed(() => {
    this.row.list.items();
    return this.row.list.nameOf(this.row.id());
  });

  protected readonly canMoveUp = computed(() => !this.row.list.disabled() && this.index() > 0);
  protected readonly canMoveDown = computed(() => {
    const index = this.index();
    return !this.row.list.disabled() && index >= 0 && index < this.row.list.items().length - 1;
  });
  protected readonly upLabel = computed(() =>
    fmcReorderFormat(this.texts.moveUp, { name: this.name() }),
  );
  protected readonly downLabel = computed(() =>
    fmcReorderFormat(this.texts.moveDown, { name: this.name() }),
  );

  constructor() {
    this.row.buttons = this;
    inject(DestroyRef).onDestroy(() => {
      if (this.row.buttons === this) this.row.buttons = null;
    });
  }

  /** @internal Il focus tornato dopo un ridisegno delle righe. */
  focus(direction: Direction): void {
    (direction === 'up' ? this.upButton() : this.downButton()).nativeElement.focus();
  }

  protected moveUp(event: Event): void {
    if (this.canMoveUp()) this.row.list.move(this.row.id(), -1, event.currentTarget as HTMLElement);
  }

  protected moveDown(event: Event): void {
    if (this.canMoveDown())
      this.row.list.move(this.row.id(), 1, event.currentTarget as HTMLElement);
  }
}
