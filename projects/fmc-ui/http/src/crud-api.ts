import { HttpClient, HttpContext, HttpParams, type HttpResponse } from '@angular/common/http';
import {
  inject,
  Injectable,
  InjectionToken,
  makeEnvironmentProviders,
  type EnvironmentProviders,
  type Provider,
  type Type,
} from '@angular/core';
import { fileNameFromDisposition } from '@fmc/ui/files';
import { map, throwError, type Observable } from 'rxjs';
import { FMC_API_BASE, fmcApiUrl } from './api-base';

/*
 * Accesso alle API di elenco, dettaglio e azioni di un backend con fmc-django, per gli scheletri
 * della tabella e della pagina di gestione. Il pacchetto non conosce gli endpoint (K06): ogni
 * chiamata riceve il `path` della risorsa (`clients/`, senza barra iniziale e con quella finale) e
 * il progetto sceglie con `FMC_CRUD_PREFIX` dove stanno (`api/manage/`). Un progetto con un
 * accesso diverso (lingua nel percorso, intestazioni proprie) sostituisce `FmcCrudApi` con un suo
 * provider. L'ultimo parametro `context` è facoltativo: chi mostra da sé l'errore di una
 * richiesta lo passa all'interceptor degli errori.
 */

/** Una pagina dell'elenco: paginazione di fmc-django (`page`, `page_size`). */
export interface FmcPage<T> {
  count: number;
  results: T[];
}

/** Identificativo di un record. */
export type FmcId = number | string;

/** Un valore `null`, `undefined` o `''` non va in query; un elenco si ripete (`a=1&a=2`). */
export type FmcQueryValue = string | number | boolean | null | undefined;
export type FmcQueryParams = Record<string, FmcQueryValue | readonly FmcQueryValue[]>;

/** File ricevuto dall'API: `filename` è `null` se il backend non lo dà (D50). */
export interface FmcDownload {
  blob: Blob;
  filename: string | null;
}

/** Prefisso comune delle risorse, dopo `FMC_API_BASE` (il progetto con `api/manage/` lo imposta). */
export const FMC_CRUD_PREFIX = new InjectionToken<string>('FMC_CRUD_PREFIX', {
  providedIn: 'root',
  factory: () => 'api/',
});

@Injectable({ providedIn: 'root', useFactory: () => inject(FmcHttpCrudApi) })
export abstract class FmcCrudApi {
  /** Pagina di record. Un endpoint senza paginazione (array semplice) diventa un'unica pagina. */
  abstract list<T>(
    path: string,
    params?: FmcQueryParams,
    context?: HttpContext,
  ): Observable<FmcPage<T>>;

  /**
   * Metadati `OPTIONS` di DRF. In modifica serve il dettaglio (`id`): solo lì DRF espone
   * `actions.PUT`, che può differire da `POST`.
   */
  abstract options<T = unknown>(path: string, id?: FmcId, context?: HttpContext): Observable<T>;

  abstract get<T>(path: string, id: FmcId, context?: HttpContext): Observable<T>;

  /** POST: un `FormData` parte com'è (file), ogni altro corpo come JSON. */
  abstract create<T>(path: string, body: unknown, context?: HttpContext): Observable<T>;

  /** PATCH: solo i campi inviati. */
  abstract update<T>(path: string, id: FmcId, body: unknown, context?: HttpContext): Observable<T>;

  /** DELETE; `body` (JSON) when the server asks something to confirm, e.g. the password of who acts. */
  abstract remove(path: string, id: FmcId, context?: HttpContext, body?: unknown): Observable<void>;

  /** POST a `<path><id>/<name>/`, o a `<path><name>/` con `id` nullo (azione sull'insieme). */
  abstract action<T>(
    path: string,
    id: FmcId | null,
    name: string,
    body?: unknown,
    context?: HttpContext,
  ): Observable<T>;

  /**
   * GET di un file (PDF, report) con il nome dato dal backend. Passa da `HttpClient` e non da un
   * link: l'API vuole la sessione e l'intestazione XSRF. Su un'altra origine il backend deve
   * esporre `Content-Disposition` (CORS), senza il nome resta `null`.
   *
   * Con `responseType: 'blob'` anche il corpo di un errore arriva come `Blob`, non come oggetto
   * JSON: un interceptor che legge `error.error.detail` lo vede così e deve leggerlo come testo
   * (`await error.error.text()`) prima di interpretarlo.
   */
  abstract download(
    path: string,
    params?: FmcQueryParams,
    context?: HttpContext,
  ): Observable<FmcDownload>;
}

/** Realizzazione su `HttpClient`, con indirizzi relativi e senza `withCredentials` (A14). */
@Injectable({ providedIn: 'root' })
export class FmcHttpCrudApi extends FmcCrudApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(FMC_API_BASE);
  private readonly prefix = inject(FMC_CRUD_PREFIX);

  // `id` e `name` entrano nel percorso come un solo tratto (`fmcPathSegment`). Il `path` della
  // risorsa lo scrive il progetto e ha le sue barre: non si codifica. Un tratto rifiutato dà un
  // Observable in errore (`throwError`): nessuna richiesta parte.
  private url(path: string, ...rest: (FmcId | null)[]): string {
    const tail = rest
      .filter((part) => part !== null)
      .map((part) => `${fmcPathSegment(part as FmcId)}/`);
    return fmcApiUrl(this.base, [this.prefix, path, ...tail].join(''));
  }

  /** Costruisce l'indirizzo e lancia la richiesta; se l'indirizzo è rifiutato, un errore e basta. */
  private send<T>(
    path: string,
    rest: (FmcId | null)[],
    request: (url: string) => Observable<T>,
  ): Observable<T> {
    let url: string;
    try {
      url = this.url(path, ...rest);
    } catch (error) {
      return throwError(() => error);
    }
    return request(url);
  }

  override list<T>(
    path: string,
    params: FmcQueryParams = {},
    context?: HttpContext,
  ): Observable<FmcPage<T>> {
    return this.send(path, [], (url) =>
      this.http.get<T[] | Partial<FmcPage<T>>>(url, { params: toHttpParams(params), context }).pipe(
        map((body) => {
          if (Array.isArray(body)) return { count: body.length, results: body };
          const results = body.results ?? [];
          return { count: body.count ?? results.length, results };
        }),
      ),
    );
  }

  override options<T = unknown>(path: string, id?: FmcId, context?: HttpContext): Observable<T> {
    return this.send(path, [id ?? null], (url) => this.http.options<T>(url, { context }));
  }

  override get<T>(path: string, id: FmcId, context?: HttpContext): Observable<T> {
    return this.send(path, [id], (url) => this.http.get<T>(url, { context }));
  }

  override create<T>(path: string, body: unknown, context?: HttpContext): Observable<T> {
    return this.send(path, [], (url) => this.http.post<T>(url, body, { context }));
  }

  override update<T>(path: string, id: FmcId, body: unknown, context?: HttpContext): Observable<T> {
    return this.send(path, [id], (url) => this.http.patch<T>(url, body, { context }));
  }

  override remove(
    path: string,
    id: FmcId,
    context?: HttpContext,
    body?: unknown,
  ): Observable<void> {
    return this.send(path, [id], (url) =>
      this.http.delete<void>(url, body === undefined ? { context } : { context, body }),
    );
  }

  override action<T>(
    path: string,
    id: FmcId | null,
    name: string,
    body: unknown = {},
    context?: HttpContext,
  ): Observable<T> {
    return this.send(path, [id, name], (url) => this.http.post<T>(url, body, { context }));
  }

  override download(
    path: string,
    params: FmcQueryParams = {},
    context?: HttpContext,
  ): Observable<FmcDownload> {
    return this.send(path, [], (url) =>
      this.http
        .get(url, {
          params: toHttpParams(params),
          context,
          observe: 'response',
          responseType: 'blob',
        })
        .pipe(
          map((response: HttpResponse<Blob>) => ({
            blob: response.body as Blob,
            filename: fileNameFromDisposition(response.headers.get('Content-Disposition')),
          })),
        ),
    );
  }
}

/**
 * Un valore (id, nome di un'azione) come un solo tratto del percorso: un `/`, un `?` o un `#`
 * dentro non cambiano l'indirizzo (`a/b` non è `a` poi `b`). `encodeURIComponent` lascia però `.` e
 * `..` come sono e il browser li normalizza (`api/clients/../` diventa `api/`: un `DELETE` finirebbe
 * sulla radice), quindi si rifiutano con un errore.
 */
export function fmcPathSegment(value: FmcId): string {
  const text = String(value);
  if (text === '.' || text === '..') {
    throw new Error(`Invalid path segment: "${text}".`);
  }
  return encodeURIComponent(text);
}

/** Parametri di query senza i valori vuoti (`null`, `undefined`, `''`); un elenco ripete la chiave. */
export function toHttpParams(params: FmcQueryParams): HttpParams {
  let result = new HttpParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== null && item !== undefined && item !== '') {
        result = result.append(key, String(item));
      }
    }
  }
  return result;
}

export interface FmcCrudApiOptions {
  /** Prefisso delle risorse, es. `'api/manage/'` (default `'api/'`). */
  prefix?: string;
  /** Realizzazione al posto di `FmcHttpCrudApi`. */
  api?: Type<FmcCrudApi>;
}

/** Imposta il prefisso delle risorse e, se serve, sostituisce `FmcCrudApi`. */
export function provideFmcCrudApi(options: FmcCrudApiOptions = {}): EnvironmentProviders {
  const providers: Provider[] = [];
  if (options.prefix !== undefined) {
    providers.push({ provide: FMC_CRUD_PREFIX, useValue: options.prefix });
  }
  if (options.api) providers.push({ provide: FmcCrudApi, useClass: options.api });
  return makeEnvironmentProviders(providers);
}
