import { InjectionToken } from '@angular/core';
import type { FmcAuthSessionUser } from './session';

/** One datum of the signed-in user, shown read only, as the site calls it. */
export interface FmcProfileField {
  label: string;
  /** Empty shows a dash. */
  value: string | null | undefined;
}

/** What a site gives to `fmc-profile-page` (`@fmc/ui/profile`): its own fields of the user. */
export interface FmcProfileConfig<T extends object = FmcAuthSessionUser> {
  /** The data of the user of the session, in the order they are shown; `T` is the user of the site. */
  fields(user: T): readonly FmcProfileField[];
}

export const FMC_PROFILE = new InjectionToken<FmcProfileConfig>('FMC_PROFILE');
