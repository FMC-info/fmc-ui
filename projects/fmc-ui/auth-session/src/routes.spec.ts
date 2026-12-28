import { TestBed } from '@angular/core/testing';
import type { CanActivateFn, CanDeactivateFn, ResolveFn, Route } from '@angular/router';
import { FMC_AUTH_PAGES_TEXTS, FMC_AUTH_PAGES_TEXTS_EN } from '@fmc/ui/texts';
import { FMC_AUTH_PAGES, FMC_AUTH_PATHS, fmcAuthPaths } from './pages-config';
import { fmcAuthRoutes, type FmcAuthPageComponents } from './routes';

class Login {}
class Recovery {}
class Forced {}
class Reset {}
const PAGES: FmcAuthPageComponents = {
  FmcLoginPage: Login,
  FmcRecoveryPage: Recovery,
  FmcResetPasswordPage: Reset,
  FmcForcedChangePage: Forced,
};

const guest: CanActivateFn = () => true;
const forced: CanActivateFn = () => true;
const titleOf = (route: Route): unknown =>
  TestBed.runInInjectionContext(() => (route.title as ResolveFn<string>)(null!, null!));

describe('fmcAuthRoutes', () => {
  const pages = vi.fn(() => Promise.resolve(PAGES));

  beforeEach(() => pages.mockClear());

  it('mounts the pages at the paths given by the site, lazily', async () => {
    const routes = fmcAuthRoutes({ pages });

    expect(routes.map((r) => r.path)).toEqual([
      'login',
      'forgot-password',
      'reset-password',
      'change-password',
    ]);
    expect(pages).not.toHaveBeenCalled();
    const loaded = await Promise.all(routes.map((r) => r.loadComponent!() as Promise<unknown>));
    expect(loaded).toEqual([Login, Recovery, Reset, Forced]);
  });

  it('asks the sign-in page before leaving it, and lets go a page with nothing to say', () => {
    const [login, ...others] = fmcAuthRoutes({ pages });
    const ask = (page: unknown) =>
      (login.canDeactivate![0] as CanDeactivateFn<unknown>)(page, null!, null!, null!);

    expect(ask({ canLeave: () => false })).toBe(false);
    expect(ask({ canLeave: () => true })).toBe(true);
    expect([ask({}), ask(null)]).toEqual([true, true]);
    expect(others.map((route) => route.canDeactivate)).toEqual([undefined, undefined, undefined]);
  });

  it('follows the paths of the site for the page of the link too', () => {
    const config = { paths: { reset: 'nuova-password' } };
    expect(fmcAuthRoutes({ pages, config })[2].path).toBe('nuova-password');
  });

  it('follows the paths of the site and drops the recovery it does not offer', () => {
    const config = { paths: { login: 'entra', forcedChange: 'cambio' }, recovery: false };
    expect(fmcAuthRoutes({ pages, config }).map((r) => r.path)).toEqual(['entra', 'cambio']);
  });

  it('puts the guards of the site on their pages', () => {
    const routes = fmcAuthRoutes({ pages, guestGuards: [guest], forcedChangeGuards: [forced] });
    expect(routes.map((r) => r.canActivate)).toEqual([[guest], [guest], [guest], [forced]]);
    expect(fmcAuthRoutes({ pages }).map((r) => r.canActivate)).toEqual([[], [], [], []]);
  });

  it('names the tabs from the texts, as the site writes its titles', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FMC_AUTH_PAGES_TEXTS,
          useValue: { ...FMC_AUTH_PAGES_TEXTS_EN, loginTitle: 'Accedi' },
        },
      ],
    });
    const routes = fmcAuthRoutes({ pages, pageTitle: (name) => `${name} - Acme` });
    expect(routes.map(titleOf)).toEqual([
      'Accedi - Acme',
      'Password recovery - Acme',
      'New password - Acme',
      'Password change - Acme',
    ]);
    expect(titleOf(fmcAuthRoutes({ pages })[0])).toBe('Accedi');
  });
});

describe('FMC_AUTH_PAGES', () => {
  it('has the default paths when the site gives nothing', () => {
    expect(fmcAuthPaths(TestBed.inject(FMC_AUTH_PAGES))).toEqual(FMC_AUTH_PATHS);
    expect(FMC_AUTH_PATHS).toEqual({
      login: 'login',
      recovery: 'forgot-password',
      reset: 'reset-password',
      forcedChange: 'change-password',
    });
  });
});
