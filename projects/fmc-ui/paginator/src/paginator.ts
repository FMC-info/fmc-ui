import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/**
 * Paginatore delle liste, senza PrimeNG, con l'aspetto del `p-paginator` di prima: resoconto
 * («Pagina 1 di 2 · 86 elementi»), prima, precedente, i numeri vicini alla pagina corrente,
 * successiva, ultima e la scelta delle righe per pagina. Pagine numerate da 1.
 *
 * Emette `pageChange` con pagina e righe: cambiando le righe per pagina si riparte dalla prima.
 * Prima, precedente, successiva e ultima non si disabilitano davvero (`aria-disabled` e clic
 * ignorato): con `disabled` il focus, arrivati all'ultima pagina, cadrebbe sul body.
 * I testi sono input con il default in italiano, da tradurre nel progetto; in `report` e
 * `pageLabel` i segnaposto `{page}`, `{pages}`, `{total}` li sostituisce il componente.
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

let nextId = 0;

@Component({
  selector: 'fmc-paginator',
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
    .fmc-paginator-size {
      margin-left: 8px;
      height: 2.5rem;
      padding: 0 0.75rem;
      border: 1px solid var(--brand-field-border, var(--brand-border));
      border-radius: var(--brand-field-radius, 6px);
      background: var(--brand-field-bg, var(--brand-bg));
      color: var(--brand-field-text, var(--brand-text));
    }
    .fmc-paginator-sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
  template: `
    <nav class="fmc-paginator" [attr.aria-label]="navLabel()">
      <span class="fmc-paginator-report">{{ reportText() }}</span>
      <button
        type="button"
        class="fmc-paginator-page fmc-paginator-first"
        [attr.aria-label]="firstLabel()"
        [attr.aria-disabled]="page() <= 1 ? 'true' : null"
        (click)="goTo(1)"
      >
        <i class="bi bi-chevron-double-left" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="fmc-paginator-page fmc-paginator-prev"
        [attr.aria-label]="prevLabel()"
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
        [attr.aria-disabled]="page() >= last() ? 'true' : null"
        (click)="goTo(page() + 1)"
      >
        <i class="bi bi-chevron-right" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        class="fmc-paginator-page fmc-paginator-last"
        [attr.aria-label]="lastLabel()"
        [attr.aria-disabled]="page() >= last() ? 'true' : null"
        (click)="goTo(last())"
      >
        <i class="bi bi-chevron-double-right" aria-hidden="true"></i>
      </button>
      @if (pageSizeOptions().length > 1) {
        <label class="fmc-paginator-sr" [for]="sizeId">{{ sizeLabel() }}</label>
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
      }
    </nav>
  `,
})
export class FmcPaginator {
  readonly page = input(1);
  readonly pageSize = input(50);
  readonly total = input(0);
  readonly pageSizeOptions = input<number[]>([]);
  readonly report = input('Pagina {page} di {pages} · {total} elementi');
  readonly navLabel = input('Paginazione');
  readonly firstLabel = input('Prima pagina');
  readonly prevLabel = input('Pagina precedente');
  readonly nextLabel = input('Pagina successiva');
  readonly lastLabel = input('Ultima pagina');
  readonly pageLabel = input('Pagina {page}');
  readonly sizeLabel = input('Righe per pagina');

  readonly pageChange = output<FmcPageChange>();

  protected readonly sizeId = `fmc-paginator-size-${nextId++}`;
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

  protected changeSize(event: Event): void {
    const size = Number((event.target as HTMLSelectElement).value);
    if (size !== this.pageSize()) this.pageChange.emit({ page: 1, pageSize: size });
  }
}
