import { inject, signal, type Signal } from '@angular/core';
import { AuthConfigStore } from './auth-config';
import { serverPasswordRules, type FmcPasswordRule } from './password-rules';

/** The rules of the server, from the shared read of `config/`; not part of the public API. */
export async function readServerRules(store: AuthConfigStore): Promise<readonly FmcPasswordRule[]> {
  const config = await store.read();
  return serverPasswordRules(config?.password_rules);
}

/**
 * Call in an injection context: the password requirements of the backend, for the checklist.
 * Empty until they arrive, and when the backend does not say them: never a guess (D23).
 */
export function fmcPasswordRequirements(): Signal<readonly FmcPasswordRule[]> {
  const rules = signal<readonly FmcPasswordRule[]>([]);
  void readServerRules(inject(AuthConfigStore)).then((read) => rules.set(read));
  return rules.asReadonly();
}
