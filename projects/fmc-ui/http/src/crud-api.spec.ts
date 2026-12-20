import { HttpContext, HttpContextToken, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FMC_API_BASE } from './api-base';
import {
  FMC_CRUD_PREFIX,
  FmcCrudApi,
  FmcHttpCrudApi,
  provideFmcCrudApi,
  toHttpParams,
  type FmcPage,
} from './crud-api';

interface Client {
  id: number;
  name: string;
}

describe('FmcHttpCrudApi', () => {
  let api: FmcCrudApi;
  let http: HttpTestingController;

  const setup = (providers: unknown[] = []) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ...(providers as never[])],
    });
    api = TestBed.inject(FmcCrudApi);
    http = TestBed.inject(HttpTestingController);
  };

  afterEach(() => http.verify());

  describe('addresses', () => {
    it('is the default implementation and builds relative addresses under api/', () => {
      setup();
      expect(api).toBeInstanceOf(FmcHttpCrudApi);
      api.get<Client>('clients/', 5).subscribe();
      const req = http.expectOne('api/clients/5/');
      expect(req.request.method).toBe('GET');
      expect(req.request.withCredentials).toBe(false);
      req.flush({});
    });

    it('puts the base and the prefix in front of the path', () => {
      setup([
        { provide: FMC_API_BASE, useValue: '/it/' },
        { provide: FMC_CRUD_PREFIX, useValue: 'api/manage/' },
      ]);
      api.get('registry/clients/', 'a1').subscribe();
      http.expectOne('/it/api/manage/registry/clients/a1/').flush({});
    });

    it('replaces the prefix with provideFmcCrudApi', () => {
      setup([provideFmcCrudApi({ prefix: 'api/manage/' })]);
      api.remove('clients/', 7).subscribe();
      const req = http.expectOne('api/manage/clients/7/');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });

    it('keeps an id that holds a slash, a question mark or a hash as one segment', () => {
      setup();
      api.get('clients/', 'a/b?c#d').subscribe();
      http.expectOne('api/clients/a%2Fb%3Fc%23d/').flush({});
      api.update('clients/', 'x/y', {}).subscribe();
      http.expectOne('api/clients/x%2Fy/').flush({});
      api.remove('clients/', '../admin').subscribe();
      http.expectOne('api/clients/..%2Fadmin/').flush(null);
      api.options('clients/', 'p/q').subscribe();
      http.expectOne('api/clients/p%2Fq/').flush({});
    });

    it('keeps the name of an action as one segment too', () => {
      setup();
      api.action('invoices/', 'a/b', 'send/now').subscribe();
      http.expectOne('api/invoices/a%2Fb/send%2Fnow/').flush({});
    });

    it.each(['.', '..'])('refuses the id %s without sending any request', (id) => {
      setup();
      const errors: unknown[] = [];
      const calls = [
        api.get('clients/', id),
        api.update('clients/', id, {}),
        api.remove('clients/', id),
        api.options('clients/', id),
        api.action('clients/', id, 'send'),
      ];
      for (const call of calls) call.subscribe({ error: (e: unknown) => errors.push(e) });
      expect(errors).toHaveLength(calls.length);
      expect(String(errors[0])).toContain('Invalid path segment');
      http.expectNone(() => true);
    });

    it.each(['.', '..'])('refuses the action named %s without sending any request', (name) => {
      setup();
      const errors: unknown[] = [];
      api.action('clients/', 5, name).subscribe({ error: (e: unknown) => errors.push(e) });
      api.action('clients/', null, name).subscribe({ error: (e: unknown) => errors.push(e) });
      expect(errors).toHaveLength(2);
      http.expectNone(() => true);
    });

    it('leaves the slashes of the path of the resource as they are', () => {
      setup();
      api.get('registry/clients/', 7).subscribe();
      http.expectOne('api/registry/clients/7/').flush({});
    });

    it('lets the project replace the whole access', () => {
      @Injectable()
      class FakeApi extends FmcHttpCrudApi {}
      setup([provideFmcCrudApi({ api: FakeApi })]);
      expect(api).toBeInstanceOf(FakeApi);
    });
  });

  describe('list', () => {
    beforeEach(() => setup());

    it('sends page and filters and drops the empty ones', () => {
      api
        .list<Client>('clients/', {
          page: 2,
          page_size: 25,
          search: '',
          city: null,
          province: undefined,
          active: false,
          zero: 0,
        })
        .subscribe();
      const req = http.expectOne((r) => r.url === 'api/clients/');
      expect(req.request.params.keys().sort()).toEqual(['active', 'page', 'page_size', 'zero']);
      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('active')).toBe('false');
      expect(req.request.params.get('zero')).toBe('0');
      req.flush({ count: 0, results: [] });
    });

    it('repeats the key for a list and skips the empty items', () => {
      api.list('clients/', { status: ['open', '', 'paid'], tags: [] }).subscribe();
      const req = http.expectOne((r) => r.url === 'api/clients/');
      expect(req.request.params.getAll('status')).toEqual(['open', 'paid']);
      expect(req.request.params.has('tags')).toBe(false);
      req.flush({ count: 0, results: [] });
    });

    it('returns the page as it comes', () => {
      let page: FmcPage<Client> | undefined;
      api.list<Client>('clients/').subscribe((p) => (page = p));
      http.expectOne('api/clients/').flush({
        count: 51,
        next: 'x',
        previous: null,
        results: [{ id: 1, name: 'Rossi' }],
      });
      expect(page).toEqual({ count: 51, results: [{ id: 1, name: 'Rossi' }] });
    });

    it('turns a plain array into one page', () => {
      let page: FmcPage<Client> | undefined;
      api.list<Client>('clients/').subscribe((p) => (page = p));
      http.expectOne('api/clients/').flush([
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
      ]);
      expect(page).toEqual({
        count: 2,
        results: [
          { id: 1, name: 'A' },
          { id: 2, name: 'B' },
        ],
      });
    });
  });

  describe('options', () => {
    beforeEach(() => setup());

    it('asks the collection for the creation form', () => {
      api.options('clients/').subscribe();
      const req = http.expectOne('api/clients/');
      expect(req.request.method).toBe('OPTIONS');
      req.flush({});
    });

    it('asks the detail for the edit form', () => {
      api.options('clients/', 3).subscribe();
      const req = http.expectOne('api/clients/3/');
      expect(req.request.method).toBe('OPTIONS');
      req.flush({});
    });
  });

  describe('write', () => {
    beforeEach(() => setup());

    it('creates with a JSON body', () => {
      const body = { name: 'Rossi' };
      let created: Client | undefined;
      api.create<Client>('clients/', body).subscribe((c) => (created = c));
      const req = http.expectOne('api/clients/');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      expect(req.request.serializeBody()).toBe('{"name":"Rossi"}');
      expect(req.request.detectContentTypeHeader()).toBe('application/json');
      req.flush({ id: 9, name: 'Rossi' });
      expect(created).toEqual({ id: 9, name: 'Rossi' });
    });

    it('sends a FormData as it is, without turning it into JSON', () => {
      const form = new FormData();
      form.append('logo', new Blob(['x']), 'logo.png');
      api.create('clients/', form).subscribe();
      const req = http.expectOne('api/clients/');
      expect(req.request.body).toBe(form);
      expect(req.request.serializeBody()).toBe(form);
      // il tipo lo sceglie il browser, con il confine tra le parti
      expect(req.request.detectContentTypeHeader()).toBeNull();
      req.flush({});
    });

    it('updates with PATCH on the detail', () => {
      api.update('clients/', 4, { name: 'Bianchi' }).subscribe();
      const req = http.expectOne('api/clients/4/');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ name: 'Bianchi' });
      req.flush({});
    });

    it('removes with DELETE on the detail', () => {
      api.remove('clients/', 4).subscribe();
      const req = http.expectOne('api/clients/4/');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
    });

    it('removes with a JSON body when one is given, and with none otherwise', () => {
      api.remove('clients/', 4, undefined, { current_password: 'x' }).subscribe();
      const withBody = http.expectOne('api/clients/4/');
      expect(withBody.request.method).toBe('DELETE');
      expect(withBody.request.body).toEqual({ current_password: 'x' });
      withBody.flush(null, { status: 204, statusText: 'No Content' });
      api.remove('clients/', 5).subscribe();
      const without = http.expectOne('api/clients/5/');
      expect(without.request.body).toBeNull();
      without.flush(null, { status: 204, statusText: 'No Content' });
    });
  });

  describe('action', () => {
    beforeEach(() => setup());

    it('posts to the action of a record', () => {
      api.action('invoices/', 12, 'send', { copy: true }).subscribe();
      const req = http.expectOne('api/invoices/12/send/');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ copy: true });
      req.flush({});
    });

    it('posts to the action of the whole collection when there is no id', () => {
      api.action('invoices/', null, 'send-all').subscribe();
      const req = http.expectOne('api/invoices/send-all/');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({});
      req.flush({});
    });
  });

  describe('download', () => {
    beforeEach(() => setup());

    it('returns the blob with the name given by the backend', () => {
      let file: { blob: Blob; filename: string | null } | undefined;
      api.download('invoices/export/', { year: 2026, month: '' }).subscribe((f) => (file = f));
      const req = http.expectOne((r) => r.url === 'api/invoices/export/');
      expect(req.request.method).toBe('GET');
      expect(req.request.responseType).toBe('blob');
      expect(req.request.params.get('year')).toBe('2026');
      expect(req.request.params.has('month')).toBe(false);
      const blob = new Blob(['%PDF'], { type: 'application/pdf' });
      req.flush(blob, {
        headers: { 'Content-Disposition': `attachment; filename*=UTF-8''fattura%20%C3%A8.pdf` },
      });
      expect(file?.blob).toBe(blob);
      expect(file?.filename).toBe('fattura è.pdf');
    });

    it('gives a null name when the backend sends none', () => {
      let name: string | null | undefined;
      api.download('invoices/export/').subscribe((f) => (name = f.filename));
      http.expectOne('api/invoices/export/').flush(new Blob(['x']));
      expect(name).toBeNull();
    });
  });

  describe('context', () => {
    it('reaches the request', () => {
      setup();
      const OWN = new HttpContextToken<boolean>(() => false);
      const context = new HttpContext().set(OWN, true);
      api.get('clients/', 1, context).subscribe();
      const req = http.expectOne('api/clients/1/');
      expect(req.request.context.get(OWN)).toBe(true);
      req.flush({});
    });
  });
});

describe('toHttpParams', () => {
  it('writes booleans as true and false', () => {
    expect(toHttpParams({ a: true, b: false }).toString()).toBe('a=true&b=false');
  });
});
