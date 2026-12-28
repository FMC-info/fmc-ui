import { ChangeDetectionStrategy, Component, inject, PLATFORM_ID, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, type CanDeactivateFn } from '@angular/router';
import {
  FmcUnsavedChanges,
  fmcTrackUnsavedChanges,
  fmcUnsavedChangesGuard,
} from '@fmc/ui/unsaved-changes';
import * as dialogEntry from './public-api';
import { FmcUnsavedChangesDialog } from './unsaved-changes-dialog';

// The dirty state lives outside the components, so the tests can flip it without an instance
const dirty = signal(false);
const parentDirty = signal(false);

@Component({ changeDetection: ChangeDetectionStrategy.Eager, template: '<p>Home</p>' })
class Home {}

@Component({ changeDetection: ChangeDetectionStrategy.Eager, template: '<p>Sign in</p>' })
class Login {}

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<input class="field" />',
})
class Edit {
  constructor() {
    fmcTrackUnsavedChanges(() => dirty());
  }
}

@Component({
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<router-outlet />',
})
class Parent {
  constructor() {
    fmcTrackUnsavedChanges(() => parentDirty());
  }
}

@Component({
  imports: [RouterOutlet, FmcUnsavedChangesDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <router-outlet />
    @if (withDialog()) {
      <fmc-unsaved-changes-dialog />
    }
  `,
})
class Layout {
  readonly withDialog = signal(true);
  readonly router = inject(Router);
}

describe('unsaved changes when leaving a page (U29)', () => {
  let fixture: ComponentFixture<Layout>;
  let router: Router;

  const root = () => fixture.nativeElement as HTMLElement;
  const q = <E extends Element = HTMLElement>(selector: string) =>
    root().querySelector(selector) as E;
  const dialog = () => q<HTMLDialogElement>('fmc-unsaved-changes-dialog dialog');
  const isOpen = () => !!dialog()?.hasAttribute('open');

  async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      // Not `whenStable()`: with the question open the navigation never ends
      await new Promise((resolve) => setTimeout(resolve));
    }
    fixture.detectChanges();
  }

  /** Goes to `url` without waiting for the end: with the question open the navigation stays pending. */
  async function go(url: string): Promise<{ done: Promise<boolean> }> {
    const done = router.navigateByUrl(url);
    await settle();
    return { done };
  }
  const click = async (selector: string) => {
    q(selector).click();
    await settle();
  };

  const unload = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  beforeEach(async () => {
    dirty.set(false);
    parentDirty.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'edit', component: Edit, canDeactivate: [fmcUnsavedChangesGuard] },
          {
            path: 'parent',
            component: Parent,
            canDeactivate: [fmcUnsavedChangesGuard],
            children: [{ path: 'child', component: Edit, canDeactivate: [fmcUnsavedChangesGuard] }],
          },
          { path: 'login', component: Login },
          { path: '', component: Home },
        ]),
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Layout);
    document.body.appendChild(root());
    await go('/edit');
  });

  afterEach(() => {
    fixture.destroy();
    root().remove();
    vi.restoreAllMocks();
  });

  it('is a CanDeactivateFn, though the package does not import the router', () => {
    const guard: CanDeactivateFn<unknown> = fmcUnsavedChangesGuard;
    expect(guard).toBe(fmcUnsavedChangesGuard);
  });

  it('is still exported by @fmc/ui/dialog, the same guard, function and service', () => {
    expect(dialogEntry.fmcUnsavedChangesGuard).toBe(fmcUnsavedChangesGuard);
    expect(dialogEntry.fmcTrackUnsavedChanges).toBe(fmcTrackUnsavedChanges);
    expect(dialogEntry.FmcUnsavedChanges).toBe(FmcUnsavedChanges);
  });

  it('leaves at once when there is nothing to lose', async () => {
    const { done } = await go('/');
    expect(await done).toBe(true);
    expect(router.url).toBe('/');
    expect(isOpen()).toBe(false);
  });

  it('asks with the window of the app, never with the one of the browser, and starts on «stay»', async () => {
    const native = vi.spyOn(window, 'confirm');
    dirty.set(true);
    await go('/');
    expect(isOpen()).toBe(true);
    expect(dialog().textContent).toContain('Leave without saving?');
    expect(document.activeElement).toBe(q('.fmc-unsaved-stay'));
    expect(Array.from(dialog().querySelectorAll('button')).every((b) => b.type === 'button')).toBe(
      true,
    );
    expect(router.url).toBe('/edit');
    expect(native).not.toHaveBeenCalled();
  });

  it('stays on the page, as it was, with «stay», Esc and the X', async () => {
    dirty.set(true);
    q<HTMLInputElement>('.field').value = 'written';
    const ways = [
      () => q('.fmc-unsaved-stay').click(),
      () => q('fmc-unsaved-changes-dialog .fmc-dialog-close').click(),
      () =>
        dialog().dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        ),
    ];
    for (const stay of ways) {
      const { done } = await go('/');
      stay();
      await settle();
      expect(await done).toBe(false);
      expect(isOpen()).toBe(false);
      expect(router.url).toBe('/edit');
      expect(q<HTMLInputElement>('.field').value).toBe('written');
    }
  });

  it('leaves with «leave»', async () => {
    dirty.set(true);
    const { done } = await go('/');
    await click('.fmc-unsaved-leave');
    expect(await done).toBe(true);
    expect(router.url).toBe('/');
    expect(isOpen()).toBe(false);
  });

  it('asks only once when a second navigation starts, and goes where the last one wanted', async () => {
    dirty.set(true);
    const first = await go('/');
    const second = await go('/login');
    expect(root().querySelectorAll('dialog[open]')).toHaveLength(1);
    await click('.fmc-unsaved-leave');
    expect(await first.done).toBe(false);
    expect(await second.done).toBe(true);
    expect(router.url).toBe('/login');
  });

  it('asks only once when a page and the one that contains it both have changes', async () => {
    await go('/parent/child');
    dirty.set(true);
    parentDirty.set(true);
    const { done } = await go('/');
    expect(isOpen()).toBe(true);
    await click('.fmc-unsaved-leave');
    expect(isOpen()).toBe(false);
    expect(await done).toBe(true);
    expect(router.url).toBe('/');
  });

  it('asks again the next time, after «stay»', async () => {
    dirty.set(true);
    await go('/');
    await click('.fmc-unsaved-stay');
    await go('/');
    expect(isOpen()).toBe(true);
  });

  describe('leaving on purpose (session expired, sign out)', () => {
    it('goes without asking, only for that navigation', async () => {
      const changes = TestBed.inject(FmcUnsavedChanges);
      dirty.set(true);
      const done = changes.leaveWithoutAsking(() => router.navigateByUrl('/login'));
      await settle();
      expect(await done).toBe(true);
      expect(router.url).toBe('/login');
      expect(isOpen()).toBe(false);

      dirty.set(false);
      await go('/edit');
      dirty.set(true);
      await go('/');
      expect(isOpen()).toBe(true);
    });

    it('closes a question already open: the user is not left behind it', async () => {
      const changes = TestBed.inject(FmcUnsavedChanges);
      dirty.set(true);
      const first = await go('/');
      expect(isOpen()).toBe(true);
      const done = changes.leaveWithoutAsking(() => router.navigateByUrl('/login'));
      await settle();
      expect(await done).toBe(true);
      expect(await first.done).toBe(false);
      expect(isOpen()).toBe(false);
      expect(router.url).toBe('/login');
    });

    it('protects the page again when the navigation fails', async () => {
      const changes = TestBed.inject(FmcUnsavedChanges);
      dirty.set(true);
      await expect(
        changes.leaveWithoutAsking(() => Promise.reject(new Error('no chunk'))),
      ).rejects.toThrow('no chunk');
      await expect(
        (async () =>
          changes.leaveWithoutAsking(() => {
            throw new Error('at once');
          }))(),
      ).rejects.toThrow('at once');
      expect(unload()).toBe(true);
      await go('/');
      expect(isOpen()).toBe(true);
    });
  });

  describe('while an answer shown once is on its way (holdPage)', () => {
    it('refuses to leave without a question, and lets go once it has arrived', async () => {
      const release = TestBed.inject(FmcUnsavedChanges).holdPage();

      const refused = await go('/');
      expect(await refused.done).toBe(false);
      expect(isOpen()).toBe(false);
      expect(router.url).toBe('/edit');
      expect(unload()).toBe(true);

      release();
      expect(unload()).toBe(false);
      const gone = await go('/');
      expect(await gone.done).toBe(true);
      expect(router.url).toBe('/');
    });

    it('lets a wanted exit go', async () => {
      const changes = TestBed.inject(FmcUnsavedChanges);
      changes.holdPage();

      const done = changes.leaveWithoutAsking(() => router.navigateByUrl('/login'));
      await settle();

      expect(await done).toBe(true);
      expect(router.url).toBe('/login');
    });
  });

  describe('without the window in the layout', () => {
    it('stays on the page and says why in the console', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      fixture.componentInstance.withDialog.set(false);
      await settle();
      dirty.set(true);
      const { done } = await go('/');
      expect(await done).toBe(false);
      expect(router.url).toBe('/edit');
      expect(error).toHaveBeenCalledTimes(1);
      expect(String(error.mock.calls[0][0])).toContain('<fmc-unsaved-changes-dialog />');
    });

    it('does not leave a navigation waiting when the window goes away while it asks', async () => {
      dirty.set(true);
      const { done } = await go('/');
      fixture.componentInstance.withDialog.set(false);
      await settle();
      expect(await done).toBe(false);
      expect(router.url).toBe('/edit');
    });
  });

  describe('closing the tab or reloading', () => {
    it('lets the browser ask only while there are changes', () => {
      expect(unload()).toBe(false);
      dirty.set(true);
      expect(unload()).toBe(true);
      dirty.set(false);
      expect(unload()).toBe(false);
    });

    it('no longer listens once the page is gone', async () => {
      const remove = vi.spyOn(window, 'removeEventListener');
      dirty.set(true);
      await go('/');
      await click('.fmc-unsaved-leave');
      expect(remove.mock.calls.map((c) => c[0])).toContain('beforeunload');
      expect(unload()).toBe(false);
    });

    it('lets a wanted exit from the site go', async () => {
      const changes = TestBed.inject(FmcUnsavedChanges);
      dirty.set(true);
      expect(unload()).toBe(true);
      // A full-address exit never ends: the page dies first
      void changes.leaveWithoutAsking(() => new Promise<void>(() => undefined));
      expect(unload()).toBe(false);
    });
  });
});

describe('the listener of the window and the life of the application', () => {
  const unload = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  afterEach(() => vi.restoreAllMocks());

  it('keeps the page until every hold is released, and then stops listening', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    TestBed.configureTestingModule({});
    const service = TestBed.inject(FmcUnsavedChanges);
    const first = service.holdPage();
    const second = service.holdPage();

    first();
    // Released twice, it does not take the other one with it
    first();
    expect(service.confirmLeave()).toBe(false);
    expect(unload()).toBe(true);
    expect(remove).not.toHaveBeenCalledWith('beforeunload', expect.any(Function));

    second();
    expect(service.confirmLeave()).toBe(true);
    expect(remove).toHaveBeenCalledWith('beforeunload', expect.any(Function));
    expect(unload()).toBe(false);
  });

  it('is removed with the application, also with changes and a write still held', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    TestBed.configureTestingModule({});
    const service = TestBed.inject(FmcUnsavedChanges);
    const forget = service.track(() => true);
    const ended = service.holdUnload();
    const listener = add.mock.calls.find(([type]) => type === 'beforeunload')?.[1];
    expect(listener).toBeDefined();
    expect(unload()).toBe(true);
    // Destroys the injector of the application
    TestBed.resetTestingModule();
    expect(remove).toHaveBeenCalledWith('beforeunload', listener);
    expect(unload()).toBe(false);
    // What ends later has nothing left to undo
    ended();
    forget();
    expect(unload()).toBe(false);
  });
});

describe('unsaved changes on the server', () => {
  it('never touches the window', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const add = vi.spyOn(window, 'addEventListener');
    const stop = TestBed.inject(FmcUnsavedChanges).track(() => true);
    stop();
    expect(add.mock.calls.map((c) => c[0])).not.toContain('beforeunload');
    vi.restoreAllMocks();
  });
});
