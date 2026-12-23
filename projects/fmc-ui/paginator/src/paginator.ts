import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FMC_PAGINATOR_TEXTS } from '@fmc/ui/texts';
import { FmcTip } from '@fmc/ui/tooltip';

/**
 * Paginatore delle liste, senza PrimeNG, con l'aspetto del `p-paginator` di prima: resoconto
 * («Page 1 of 2 · 86 items»), prima, precedente, i numeri vicini alla pagina corrente,
 * successiva, ultima e la scelta delle righe per pagina. Pagine numerate da 1. Con più di 5
 * pagine anche il campo «Go to page» (pulsante o Invio): un numero fuori da 1…ultima lo dice
 * sotto il campo e la pagina non cambia.
 *
 * Emette `pageChange` con pagina e righe: cambiando le righe per pagina si riparte dalla prima.
 * Prima, precedente, successiva e ultima non si disabilitano davvero (`aria-disabled` e clic
 * ignorato): con `disabled` il focus, arrivati all'ultima pagina, cadrebbe sul body.
 * In `report` e `pageLabel` i segnaposto `{page}`, `{pages}`, `{total}` li sostituisce il componente.
 */

export interface FmcPageChange {
  page: number;
  pageSize: number;
}

/** Numero di pagine per `total` elementi, almeno 1. */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

/** Le `size` pagine da mostrare attorno a `page`, senza uscire da 1 … `pages`. */
export function pageWindow(page: number, pages: number, size = 5): number[] {
  const count = Math.min(size, pages);
  let start = Math.max(1, page - Math.floor(count / 2));
  start = Math.min(start, pages - count + 1);
  return Array.from({ length: count }, (_, i) => start + i);
}

/** Oltre questo numero di pagine compare il campo «Go to page». */
export const FMC_PAGINATOR_GOTO_FROM = 5;

let nextId = 0;

@Component({
  selector: 'fmc-paginator',
  imports: [FmcTip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .fmc-paginator {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 8px 16px;
      background: var(--brand-bg);
      color: var(--brand-text-muted);
    }
    .fmc-paginator-report {
      margin-right: 8px;
    }
    .fmc-paginator-page {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 2.5rem;
      height: 2.5rem;
      border: 0;
      border-radius: 9999px;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }
    .fmc-paginator-page:hover:not([aria-disabled='true']) {
      background: var(--brand-surface);
    }
    .fmc-paginator-page[aria-disabled='true'] {
      opacity: 0.5;
      cursor: default;
    }
    .fmc-paginator-page[aria-current='page'] {
      background: var(--brand-primary-soft);
      color: var(--brand-text);
    }
    .fmc-paginator-field {
      display: inline-flex;
    }
    .fmc-paginator-size-field {
      margin-left: 8px;
    }
    .fmc-paginator-size {
      height: 2.5rem;
      padding: 0 0.75rem;
      border: 1px solid var(--brand-field-border, var(--brand-border));
      border-radius: var(--brand-field-radius, 6px);
      background: var(--brand-field-bg, var(--brand-bg));
      color: var(--brand-field-text, var(--brand-text));
    }
    .fmc-paginator-goto {
      position: relative;
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-left: 8px;
    }
    .fmc-paginator-goto-input {
      width: 4.5rem;
      height: 2.5rem;
      padding: 0 0.5rem;
      border: 1px solid var(--brand-field-border, var(--brand-border));
      border-radius: var(--brand-field-radius, 6px);
      background: var(--brand-field-bg, var(--brand-bg));
      color: var(--brand-field-text, var(--brand-text));
    }
    .fmc-paginator-goto-input[aria-invalid='true'] {
      border-color: var(--brand-field-error, var(--brand-error-text));
    }
    .fmc-paginator-goto-button {
      height: 2.5rem;
      padding: 0 0.75rem;
      border: 1px solid var(--brand-field-border, var(--brand-border));
      border-radius: var(--brand-field-radius, 6px);
      background: var(--brand-surface);
      color: var(--brand-text);
      cursor: pointer;
    }
    .fmc-paginator-goto-error {
      flex-basis: 100%;
      font-size: 0.85rem;
      color: var(--brand-field-error, var(--brand-error-text));
    }
    .fmc-paginator-sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    /* X03: pulsanti, select e campo restano alti 40 px; sul telefono la zona sensibile al tocco
       arriva a 44 px con uno pseudo-elemento trasparente. Fra due pulsanti vicini (4 px) le zone
       si toccano senza sovrapporsi (2 px per lato). Select e campo non hanno ::after: lo ha il
       label che li avvolge, e il tocco sul label passa al controllo. Con il mouse non cambia
       niente. */
    @media (pointer: coarse) {
      .fmc-paginator-page,
      .fmc-paginator-goto-button,
      .fmc-paginator-field {
        position: relative;
      }
      .fmc-paginator-page::after,
      .fmc-paginator-goto-button::after,
      .fmc-paginator-field::after {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: max(100%, 44px);
        height: max(100%, 44px);
        transform: translate(-50%, -50%);
      }
    }
  `,
  template: `
    <nav class="fmc-paginator" [attr.aria-label]="navLabel()">
      <span class="fmc-paginator-report">{{ reportText() }}</span>
      <button
        type="button"
        class="fmc-paginator-page fmc-paginator-first"
        [attr.aria-label]="firstLabel()"
        [fmcTip]="firstTip()"
        [attr.aria-disabled]="page() <= 1 ? 'true' : null"
        (click)="goTo(1)"
      >
        <i class="bi bi-chevron-double-left" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="fmc-paginator-page fmc-paginator-prev"
        [attr.aria-label]="prevLabel()"
        [fmcTip]="prevTip()"
        [attr.aria-disabled]="page() <= 1 ? 'true' : null"
        (click)="goTo(page() - 1)"
      >
        <i class="bi bi-chevron-left" aria-hidden="true"></i>
      </button>
      @for (p of pages(); track p) {
        <button
          type="button"
          class="fmc-paginator-page"
          [attr.aria-label]="label(pageLabel(), p)"
          [fmcTip]="label(pageTip(), p)"
          [attr.aria-current]="p === page() ? 'page' : null"
          (click)="goTo(p)"
        >
          {{ p }}
        </button>
      }
      <button
        type="button"
        class="fmc-paginator-page fmc-paginator-next"
        [attr.aria-label]="nextLabel()"
        [fmcTip]="nextTip()"
        [attr.aria-disabled]="page() >= last() ? 'true' : null"
        (click)="goTo(page() + 1)"
      >
        <i class="bi bi-chevron-right" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="fmc-paginator-page fmc-paginator-last"
        [attr.aria-label]="lastLabel()"
        [fmcTip]="lastTip()"
        [attr.aria-disabled]="page() >= last() ? 'true' : null"
        (click)="goTo(last())"
      >
        <i class="bi bi-chevron-double-right" aria-hidden="true"></i>
      </button>
      @if (last() > gotoFrom) {
        <span class="fmc-paginator-goto">
          <label [for]="gotoId">{{ gotoLabel() }}</label>
          <!-- Label senza testo attorno al campo: porta l'area di tocco di 44 px (X03); il nome resta quello del label sopra -->
          <label class="fmc-paginator-field">
            <input
              #gotoInput
              class="fmc-paginator-goto-input"
              type="number"
              inputmode="numeric"
              min="1"
              [max]="last()"
              [id]="gotoId"
              [attr.aria-invalid]="gotoInvalid() || null"
              [attr.aria-describedby]="gotoInvalid() ? gotoErrorId : null"
              (keydown.enter)="$event.preventDefault(); jump(gotoInput)"
              (input)="gotoInvalid.set(false)"
            />
          </label>
          <!-- Nome completo per i lettori di schermo: «Go» da solo non dice dove va -->
          <button
            type="button"
            class="fmc-paginator-goto-button"
            [attr.aria-label]="gotoLabel()"
            [fmcTip]="gotoTip()"
            (click)="jump(gotoInput)"
          >
            {{ gotoButton() }}
          </button>
          @if (gotoInvalid()) {
            <span class="fmc-paginator-goto-error" role="alert" [id]="gotoErrorId">
              {{ label(gotoError(), page()) }}
            </span>
          }
        </span>
      }
      @if (pageSizeOptions().length > 1) {
        <label class="fmc-paginator-sr" [for]="sizeId">{{ sizeLabel() }}</label>
        <!-- Label senza testo attorno al select: porta l'area di tocco di 44 px (X03); il nome resta quello del label sopra -->
        <label class="fmc-paginator-field fmc-paginator-size-field">
          <select
            class="fmc-paginator-size"
            [id]="sizeId"
            [value]="pageSize()"
            (change)="changeSize($event)"
          >
            @for (s of pageSizeOptions(); track s) {
              <option [value]="s" [selected]="s === pageSize()">{{ s }}</option>
            }
          </select>
        </label>
      }
    </nav>
  `,
})
export class FmcPaginator {
  // G03: default texts from the token; declared before the inputs that read it
  private readonly texts = inject(FMC_PAGINATOR_TEXTS);

  readonly page = input(1);
  readonly pageSize = input(50);
  readonly total = input(0);
  readonly pageSizeOptions = input<number[]>([]);
  readonly report = input(this.texts.report);
  readonly navLabel = input(this.texts.nav);
  readonly firstLabel = input(this.texts.first);
  readonly prevLabel = input(this.texts.prev);
  readonly nextLabel = input(this.texts.next);
  readonly lastLabel = input(this.texts.last);
  readonly pageLabel = input(this.texts.page);
  readonly sizeLabel = input(this.texts.size);
  readonly gotoLabel = input(this.texts.goto);
  readonly gotoButton = input(this.texts.gotoButton);
  /** Numero fuori da 1…ultima; `{pages}` è l'ultima pagina. */
  readonly gotoError = input(this.texts.gotoError);
  /** Suggestions of the buttons (U41); `{page}` in `pageTip` is the number of the page. */
  readonly firstTip = input(this.texts.firstTip);
  readonly prevTip = input(this.texts.prevTip);
  readonly nextTip = input(this.texts.nextTip);
  readonly lastTip = input(this.texts.lastTip);
  readonly pageTip = input(this.texts.pageTip);
  readonly gotoTip = input(this.texts.gotoTip);

  readonly pageChange = output<FmcPageChange>();

  /** Il salto a una pagina compare solo oltre queste pagine: prima bastano i numeri. */
  protected readonly gotoFrom = FMC_PAGINATOR_GOTO_FROM;
  private readonly uid = nextId++;
  protected readonly sizeId = `fmc-paginator-size-${this.uid}`;
  protected readonly gotoId = `fmc-paginator-goto-${this.uid}`;
  protected readonly gotoErrorId = `fmc-paginator-goto-error-${this.uid}`;
  protected readonly gotoInvalid = signal(false);
  protected readonly last = computed(() => pageCount(this.total(), this.pageSize()));
  protected readonly pages = computed(() => pageWindow(this.page(), this.last()));
  protected readonly reportText = computed(() => this.label(this.report(), this.page()));

  protected label(text: string, page: number): string {
    return text
      .replace('{page}', String(page))
      .replace('{pages}', String(this.last()))
      .replace('{total}', String(this.total()));
  }

  protected goTo(page: number): void {
    const target = Math.min(Math.max(1, page), this.last());
    if (target !== this.page()) this.pageChange.emit({ page: target, pageSize: this.pageSize() });
  }

  /** Va alla pagina scritta; fuori da 1…ultima lo dice e resta dov'è. */
  protected jump(field: HTMLInputElement): void {
    const target = Number(field.value);
    if (!field.value || !Number.isInteger(target) || target < 1 || target > this.last()) {
      this.gotoInvalid.set(true);
      return;
    }
    this.gotoInvalid.set(false);
    field.value = '';
    if (target !== this.page()) this.pageChange.emit({ page: target, pageSize: this.pageSize() });
  }

  protected changeSize(event: Event): void {
    const size = Number((event.target as HTMLSelectElement).value);
    if (size !== this.pageSize()) this.pageChange.emit({ page: 1, pageSize: size });
  }
}
