import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FmcAuthApi, type FmcAuthConfig } from '@fmc/ui/auth-session';

/** One read of `config/` per app, shared by all its readers; a failure is not remembered. */
@Injectable({ providedIn: 'root' })
export class AuthConfigStore {
  private readonly api = inject(FmcAuthApi);
  private confirmed: FmcAuthConfig | null = null;
  private pending: Promise<FmcAuthConfig | null> | null = null;

  /** `null` when the read fails or the answer is not the configuration. */
  read(): Promise<FmcAuthConfig | null> {
    if (this.confirmed) return Promise.resolve(this.confirmed);
    this.pending ??= this.fetch();
    return this.pending;
  }

  private async fetch(): Promise<FmcAuthConfig | null> {
    try {
      const config: Partial<FmcAuthConfig> | null = await firstValueFrom(this.api.config());
      // A 200 that is not the configuration (old backend, index.html) counts as a failure
      if (typeof config?.login_field !== 'string' || !config.login_field) return null;
      this.confirmed = config as FmcAuthConfig;
      return this.confirmed;
    } catch {
      return null;
    } finally {
      this.pending = null;
    }
  }
}
