import { InjectionToken } from '@angular/core';
import { FmcWebAuthnCredential, FmcWebAuthnOptions } from './mfa-api';

/**
 * Passkey con le funzioni WebAuthn del browser, senza librerie: le opzioni del backend arrivano in
 * JSON (base64url) e si convertono con `PublicKeyCredential.parse*OptionsFromJSON`, la risposta
 * torna in JSON con `toJSON()`. Dietro un token, così i test mettono un browser finto.
 */
export interface FmcWebAuthn {
  /** Il browser sa creare e usare passkey. */
  supported(): boolean;
  /** Crea una passkey (registrazione) e restituisce la credenziale in JSON. */
  create(options: FmcWebAuthnOptions): Promise<FmcWebAuthnCredential>;
  /** Usa una passkey (secondo passo del login) e restituisce la risposta in JSON. */
  get(options: FmcWebAuthnOptions): Promise<FmcWebAuthnCredential>;
}

interface JsonPublicKeyCredential {
  parseCreationOptionsFromJSON?: (json: unknown) => PublicKeyCredentialCreationOptions;
  parseRequestOptionsFromJSON?: (json: unknown) => PublicKeyCredentialRequestOptions;
}

/** Il backend manda `{publicKey: {...}}` o direttamente le opzioni: si accettano tutte e due. */
function publicKeyPart(options: FmcWebAuthnOptions): unknown {
  return (options as { publicKey?: unknown }).publicKey ?? options;
}

function toJson(credential: Credential | null): FmcWebAuthnCredential {
  const json = (credential as (Credential & { toJSON?: () => unknown }) | null)?.toJSON?.();
  if (!json) throw new Error('webauthn: no credential');
  return json as FmcWebAuthnCredential;
}

export const browserWebAuthn: FmcWebAuthn = {
  supported() {
    const pkc = (globalThis as { PublicKeyCredential?: JsonPublicKeyCredential })
      .PublicKeyCredential;
    return (
      typeof pkc?.parseCreationOptionsFromJSON === 'function' &&
      typeof pkc?.parseRequestOptionsFromJSON === 'function' &&
      !!globalThis.navigator?.credentials
    );
  },
  async create(options) {
    const pkc = globalThis.PublicKeyCredential as unknown as JsonPublicKeyCredential;
    const publicKey = pkc.parseCreationOptionsFromJSON!(publicKeyPart(options));
    return toJson(await navigator.credentials.create({ publicKey }));
  },
  async get(options) {
    const pkc = globalThis.PublicKeyCredential as unknown as JsonPublicKeyCredential;
    const publicKey = pkc.parseRequestOptionsFromJSON!(publicKeyPart(options));
    return toJson(await navigator.credentials.get({ publicKey }));
  },
};

export const FMC_WEBAUTHN = new InjectionToken<FmcWebAuthn>('FMC_WEBAUTHN', {
  providedIn: 'root',
  factory: () => browserWebAuthn,
});

/** Moduli del QR: `size` per lato, `cells` riga per riga (vero = modulo scuro). */
export interface FmcQrMatrix {
  size: number;
  cells: ArrayLike<number | boolean>;
}

/**
 * Moduli del QR del codice da app, con `qrcode` (MIT) caricato con import() solo quando serve:
 * resta fuori dal pacchetto iniziale. L'SVG lo disegna il componente con un solo `<path>` legato
 * come attributo, senza innerHTML né HTML considerato fidato. Dietro un token, così i test non
 * caricano la libreria.
 */
export const FMC_QR_MATRIX = new InjectionToken<(text: string) => Promise<FmcQrMatrix>>(
  'FMC_QR_MATRIX',
  {
    providedIn: 'root',
    factory: () => async (text: string) => {
      const qrcode = await import('qrcode');
      const { modules } = qrcode.create(text, { errorCorrectionLevel: 'M' });
      return { size: modules.size, cells: modules.data };
    },
  },
);

/** Percorso SVG dei moduli scuri, un quadrato di lato 1 per modulo, con `margin` moduli intorno. */
export function fmcQrPath(matrix: FmcQrMatrix, margin = 1): string {
  const parts: string[] = [];
  for (let row = 0; row < matrix.size; row++) {
    for (let col = 0; col < matrix.size; col++) {
      if (matrix.cells[row * matrix.size + col]) {
        parts.push(`M${col + margin} ${row + margin}h1v1h-1z`);
      }
    }
  }
  return parts.join('');
}
