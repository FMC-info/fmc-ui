import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FmcProfileCatalog } from './profile-catalog';

describe('FmcProfileCatalog', () => {
  it('draws the page with a router only, without any request', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(FmcProfileCatalog);
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('dl dt')).toHaveLength(3);
    expect(root.querySelectorAll('fmc-password-checklist li')).toHaveLength(2);
    expect(root.querySelector<HTMLElement>('fmc-mfa-manage')!.hidden).toBe(false);
    expect(root.textContent).toContain('Laptop');
  });
});
