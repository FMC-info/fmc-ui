import { Location, NgTemplateOutlet } from '@angular/common';
import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  isDevMode,
} from '@angular/core';
import { FmcTip } from '@fmc/ui/tooltip';
import { FMC_STAT_ROUTER, fmcStatUrl, type FmcStatFilters, type FmcStatPath } from './stat-link';

let nextId = 0;
// One warning for each app, not one for each card
const warned = new WeakSet<ApplicationRef>();

/**
 * Scheda numerica delle dashboard (C08) su `card` di DaisyUI: etichetta, valore già scritto
 * dal progetto (numero, ore, importo) e, se servono, icona Bootstrap Icons e nota sotto.
 * L'icona è decorativa: il significato sta nell'etichetta.
 *
 * With `path` (U42) the whole card is a link to the page with the counted records, `filters` in
 * its query: a real `<a href>`, so it opens in another tab and is in the prerendered HTML. A plain
 * click goes through the router of the app, given with `provideFmcStatLinks(Router)`; without it
 * the browser follows the address.
 */
@Component({
  selector: 'fmc-stat-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FmcTip, NgTemplateOutlet],
  template: `
    @if (address(); as address) {
      <a
        class="card fmc-stat-panel fmc-stat-link"
        [href]="address.href"
        [attr.aria-labelledby]="labelId + ' ' + valueId"
        [attr.aria-describedby]="describedBy()"
        [fmcTip]="tip()"
        (click)="follow($event, address.url)"
      >
        <ng-container [ngTemplateOutlet]="body" [ngTemplateOutletContext]="{ linked: true }" />
        @if (hint() && tip()) {
          <span hidden [id]="tipId">{{ tip() }}</span>
        }
      </a>
    } @else {
      <div class="card fmc-stat-panel">
        <ng-container [ngTemplateOutlet]="body" />
      </div>
    }

    <ng-template #body let-linked="linked">
      <div class="card-body">
        <div class="fmc-stat">
          @if (icon(); as icon) {
            <i class="fmc-stat-icon" [class]="icon" aria-hidden="true"></i>
          }
          <div class="fmc-stat-body">
            <p class="fmc-stat-label" [attr.id]="linked ? labelId : null">{{ label() }}</p>
            <p class="fmc-stat-value" [attr.id]="linked ? valueId : null">{{ value() }}</p>
            @if (hint(); as hint) {
              <p class="fmc-stat-hint" [attr.id]="linked ? hintId : null">{{ hint }}</p>
            }
          </div>
          <!-- A link is not told by its colour alone -->
          @if (linked) {
            <span class="fmc-stat-go" aria-hidden="true"></span>
          }
        </div>
      </div>
    </ng-template>
  `,
})
export class FmcStatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  /** Classi dell'icona, es. `bi bi-clock`. */
  readonly icon = input<string | null | undefined>(null);
  readonly hint = input<string | null | undefined>(null);
  /** The page with the counted records: with it the card is a link (U42). */
  readonly path = input<FmcStatPath | null | undefined>(null);
  /** The query of the link: the filters that give the same records; empty values are left out. */
  readonly filters = input<FmcStatFilters | null | undefined>(null);
  /** Suggestion of the link; without `path` there is none. */
  readonly tip = input<string | null | undefined>(null);

  private readonly location = inject(Location);
  private readonly router = inject(FMC_STAT_ROUTER, { optional: true });

  private readonly uid = `fmc-stat-${nextId++}`;
  protected readonly labelId = `${this.uid}-label`;
  protected readonly valueId = `${this.uid}-value`;
  protected readonly hintId = `${this.uid}-hint`;
  protected readonly tipId = `${this.uid}-tip`;

  protected readonly address = computed(() => {
    const url = fmcStatUrl(this.path(), this.filters());
    return url === null ? null : { url, href: this.location.prepareExternalUrl(url) };
  });

  // aria-describedby wins over the aria-description of fmcTip: with a hint it must say both
  protected readonly describedBy = computed(() => {
    if (!this.hint()) return null;
    return this.tip() ? `${this.hintId} ${this.tipId}` : this.hintId;
  });

  constructor() {
    if (this.router || !isDevMode()) return;
    const app = inject(ApplicationRef);
    effect(() => {
      if (!this.address() || warned.has(app)) return;
      warned.add(app);
      console.warn(
        'fmc-stat-card: a click on a card with `path` loads the page anew. With @angular/router, ' +
          'add provideFmcStatLinks(Router) to the providers of the app.',
      );
    });
  }

  protected follow(event: MouseEvent, url: string): void {
    // With no router, or with a modifier or another button, the browser follows the href by itself
    const { button, ctrlKey, metaKey, shiftKey, altKey } = event;
    if (!this.router || button !== 0 || ctrlKey || metaKey || shiftKey || altKey) return;
    event.preventDefault();
    void this.router.navigateByUrl(url);
  }
}
