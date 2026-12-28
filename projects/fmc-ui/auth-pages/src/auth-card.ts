import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { FMC_AUTH_PAGES } from '@fmc/ui/auth-session';
import { ɵFMC_CARD_ACTIONS } from '@fmc/ui/form';

/** The frame of the pages of accounts: logo of the site, heading and content (`auth-pages.css`). */
@Component({
  selector: 'fmc-auth-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // What is projected here stacks its actions as the pages do, in no sticky bar
  providers: [{ provide: ɵFMC_CARD_ACTIONS, useValue: true }],
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
  `,
  template: `
    <main class="fmc-auth-screen">
      <div class="card fmc-auth-card bg-base-100 shadow-2xl">
        <div class="card-body fmc-auth-card-body">
          @if (logo; as logo) {
            <div class="fmc-auth-card-logo">
              <img
                [src]="logo.src"
                [alt]="logo.alt"
                [attr.width]="logo.width ?? null"
                [attr.height]="logo.height ?? null"
              />
            </div>
          } @else if (name) {
            <p class="fmc-auth-card-logo">{{ name }}</p>
          }

          @if (heading()) {
            <h1 class="fmc-auth-card-title">{{ heading() }}</h1>
          }
          @if (subtitle()) {
            <p class="fmc-auth-card-subtitle">{{ subtitle() }}</p>
          }

          <ng-content />
        </div>
      </div>
    </main>
  `,
})
export class FmcAuthCard {
  readonly heading = input<string>('');
  readonly subtitle = input<string>('');

  private readonly config = inject(FMC_AUTH_PAGES);
  protected readonly logo = this.config.logo;
  protected readonly name = this.config.title;
}
