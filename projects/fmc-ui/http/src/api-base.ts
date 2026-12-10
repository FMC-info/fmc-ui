import { InjectionToken } from '@angular/core';

/**
 * Prefisso delle API dei componenti di @fmc/ui che chiamano il backend (doppia chiave,
 * Impostazioni). Vuoto, gli indirizzi restano relativi (`api/...`) e il browser li risolve contro
 * il `<base href>` della pagina. Un progetto con la lingua nel percorso delle API (`/it/api/...`)
 * gli dà lo stesso prefisso che usano i suoi servizi, es. `/it`: in sviluppo il `<base href>` può
 * essere `/` anche se le API stanno sotto la lingua.
 */
export const FMC_API_BASE = new InjectionToken<string>('FMC_API_BASE', {
  providedIn: 'root',
  factory: () => '',
});

/** Indirizzo di un'API: `path` senza barra iniziale, es. `api/auth/mfa/`. */
export function fmcApiUrl(base: string, path: string): string {
  return base ? `${base.replace(/\/$/, '')}/${path}` : path;
}
