import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FmcAuthPagesCatalog } from './auth-pages-catalog';

describe('FmcAuthPagesCatalog', () => {
  it('draws the pages with a router only, as the app of a catalogue has', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(FmcAuthPagesCatalog);
    await fixture.whenStable();
    // The rules of the checklist are a promise
    await new Promise<void>((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(Array.from(root.querySelectorAll('h1'), (h) => h.textContent)).toEqual([
      'Log in',
      'Password recovery',
      'New password',
    ]);
    // The new password is shown as with a good link, its rules included, with no HttpClient
    expect(root.querySelector('#fmc-reset-new')).not.toBeNull();
    expect(root.querySelectorAll('fmc-password-checklist li')).toHaveLength(2);
    // No id twice between the forms
    const ids = Array.from(root.querySelectorAll('[id]'), (e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
