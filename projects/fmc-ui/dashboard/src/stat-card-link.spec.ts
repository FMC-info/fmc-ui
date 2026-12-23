/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { APP_BASE_HREF } from '@angular/common';
import { Component, PLATFORM_ID } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { FmcStatCard } from './stat-card';
import { provideFmcStatLinks } from './stat-link';

@Component({ template: '' })
class Page {}

describe('@fmc/ui/dashboard, the link of fmc-stat-card (U42)', () => {
  let fixture: ComponentFixture<FmcStatCard>;

  const host = () => fixture.nativeElement as HTMLElement;
  const link = () => host().querySelector('a')!;

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function card(inputs: Record<string, unknown> = {}): Promise<void> {
    fixture = TestBed.createComponent(FmcStatCard);
    const all = { label: 'Open jobs', value: 12, ...inputs };
    for (const [key, value] of Object.entries(all)) fixture.componentRef.setInput(key, value);
    document.body.appendChild(host());
    await settle();
  }

  // Was the click taken by the card? Then the browser is stopped anyway: jsdom cannot navigate
  async function click(init: MouseEventInit = {}): Promise<boolean> {
    let taken = false;
    const stop = (event: Event) => {
      taken = event.defaultPrevented;
      event.preventDefault();
    };
    document.addEventListener('click', stop);
    link().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
    document.removeEventListener('click', stop);
    await settle();
    return taken;
  }

  const routes = () => provideRouter([{ path: '**', component: Page }]);
  // A site with the router: its routes and the one line for the cards
  const site = () =>
    TestBed.configureTestingModule({ providers: [routes(), provideFmcStatLinks(Router)] });

  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    host()?.remove();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('is a real link whose address carries the filters, without the empty ones', async () => {
    await card({
      path: '/jobs',
      filters: {
        status: 'open',
        page: 0,
        late: false,
        empty: '',
        none: null,
        gone: undefined,
        'a b': 'x&y=z+#',
      },
    });
    expect(link()).not.toBeNull();
    expect(link().getAttribute('href')).toBe(
      '/jobs?status=open&page=0&late=false&a%20b=x%26y%3Dz%2B%23',
    );
    // The whole card is the link, and the only thing to reach with Tab
    expect(host().firstElementChild).toBe(link());
    expect(link().classList).toContain('card');
    expect(host().querySelectorAll('a, button, [tabindex]')).toHaveLength(1);
  });

  it('takes the commands of the router, and writes what the router reads back', async () => {
    site();
    await card({ path: ['/clients', 7, 'jobs (old);x'], filters: { q: '(a);b' } });
    const href = link().getAttribute('href')!;
    expect(href).toBe('/clients/7/jobs%20%28old%29%3Bx?q=(a)%3Bb');
    const router = TestBed.inject(Router);
    const tree = router.parseUrl(href);
    expect(tree.queryParams).toEqual({ q: '(a);b' });
    expect(tree.root.children['primary'].segments.map((s) => s.path)).toEqual([
      'clients',
      '7',
      'jobs (old);x',
    ]);
  });

  it('keeps the base href and the prefix of the language, also before any script', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: APP_BASE_HREF, useValue: '/it/' },
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
    await card({ path: 'jobs', filters: { status: 'open' } });
    expect(link().getAttribute('href')).toBe('/it/jobs?status=open');
    fixture.componentRef.setInput('path', '/');
    await settle();
    expect(link().getAttribute('href')).toBe('/it/?status=open');
  });

  it('is named by label and value; the hint and the suggestion describe it', async () => {
    await card({ path: '/jobs', icon: 'bi bi-clock' });
    const named = () =>
      link()
        .getAttribute('aria-labelledby')!
        .split(' ')
        .map((id) => host().querySelector(`#${id}`)!.textContent);
    expect(named()).toEqual(['Open jobs', '12']);
    expect(link().hasAttribute('aria-describedby')).toBe(false);
    expect(link().hasAttribute('aria-description')).toBe(false);
    // Not told by the colour alone: a mark of its own, silent
    expect(host().querySelector('.fmc-stat-go')?.getAttribute('aria-hidden')).toBe('true');

    const described = () =>
      (link().getAttribute('aria-describedby') ?? '')
        .split(' ')
        .filter(Boolean)
        .map((id) => host().querySelector(`#${id}`)!.textContent?.trim());
    fixture.componentRef.setInput('tip', 'Opens the list of the open jobs.');
    await settle();
    expect(link().getAttribute('aria-description')).toBe('Opens the list of the open jobs.');

    fixture.componentRef.setInput('hint', 'of 20');
    await settle();
    // aria-describedby wins over aria-description: it says both
    expect(described()).toEqual(['of 20', 'Opens the list of the open jobs.']);

    fixture.componentRef.setInput('tip', null);
    await settle();
    expect(described()).toEqual(['of 20']);
  });

  it('navigates with the router on a plain click', async () => {
    site();
    await card({ path: '/jobs', filters: { status: 'open' } });
    expect(await click()).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/jobs?status=open');
    expect(warn).not.toHaveBeenCalled();
  });

  it('leaves to the browser a click for another tab or window', async () => {
    site();
    await card({ path: '/jobs' });
    for (const init of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      expect(await click(init), JSON.stringify(init)).toBe(false);
    }
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('without provideFmcStatLinks leaves the click to the browser, and says so once', async () => {
    TestBed.configureTestingModule({ providers: [routes()] });
    await card({ path: '/jobs' });
    const first = host();
    await card({ path: '/clients' });
    first.remove();
    expect(await click()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('provideFmcStatLinks(Router)');
  });

  it('says nothing about the router without a path', async () => {
    await card();
    expect(warn).not.toHaveBeenCalled();
  });

  // The DOM of the card without a link, written from the component of 0.7.2
  const elements = () => host().innerHTML.replace(/<!--[\s\S]*?-->|\s*_ng\w+="[^"]*"/g, '');
  const PLAIN =
    '<div class="card fmc-stat-panel"><div class="card-body"><div class="fmc-stat">' +
    '<i aria-hidden="true" class="fmc-stat-icon bi bi-clock"></i><div class="fmc-stat-body">' +
    '<p class="fmc-stat-label">Open jobs</p><p class="fmc-stat-value">12</p>' +
    '<p class="fmc-stat-hint">of 20</p></div></div></div></div>';

  it('without a path keeps the elements it had', async () => {
    await card({ icon: 'bi bi-clock', hint: 'of 20' });
    expect(elements()).toBe(PLAIN);
  });

  it('has no link without a path, whatever else is given', async () => {
    await card({ icon: 'bi bi-clock', hint: 'of 20', filters: { status: 'open' }, tip: 'A tip.' });
    expect(elements()).toBe(PLAIN);
    for (const path of [null, undefined, '', []]) {
      fixture.componentRef.setInput('path', '/jobs');
      await settle();
      expect(host().querySelector('a')).not.toBeNull();
      fixture.componentRef.setInput('path', path);
      await settle();
      expect(elements()).toBe(PLAIN);
    }
  });

  it('never imports the router, an optional peer, not even on the fly', () => {
    const folder = 'projects/fmc-ui/dashboard/src';
    const code = readdirSync(folder)
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
      .map((name) => readFileSync(`${folder}/${name}`, 'utf8'))
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/['"]@angular\/router['"]/);
  });
});
