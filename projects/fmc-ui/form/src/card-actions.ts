import { InjectionToken } from '@angular/core';

/**
 * `true` inside a card of one column (`fmc-auth-card`): the actions of a component are stacked, the
 * primary first also in the DOM, in no bar. Not public API.
 */
export const FMC_CARD_ACTIONS = new InjectionToken<boolean>('FMC_CARD_ACTIONS', {
  factory: () => false,
});
