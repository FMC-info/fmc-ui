import { InjectionToken } from '@angular/core';
import type { FmcLoginField } from './auth-api';

/** A project that already knows the login field provides it here: no request to `config/`. */
export const FMC_LOGIN_FIELD = new InjectionToken<FmcLoginField | null>('FMC_LOGIN_FIELD', {
  factory: () => null,
});
