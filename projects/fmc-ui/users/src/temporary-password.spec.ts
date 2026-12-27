import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FMC_USERS_TEXTS } from '@fmc/ui/texts';
import { FmcTemporaryPassword } from './temporary-password';
import { browserTraces, holdsSecret, MARKED_USERS_TEXTS, textOutsideMarks } from './test-texts';

// Fake values built in pieces: not real secrets, but they must behave like them
const TEMP = ['Zq7m', 'Wk3x', 'Pd9v'].join('-');
const OTHER = ['Hn4c', 'Ry8t', 'Lb2s'].join('-');

@Component({
  imports: [FmcTemporaryPassword],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <button id="opener" type="button">‹opener›</button>
    @if (alive()) {
      <fmc-temporary-password
        [password]="password()"
        [user]="user()"
        (closed)="onClosed()"
        (hidden)="hidden = hidden + 1"
      />
    }
  `,
})
class Host {
  readonly alive = signal(true);
  readonly password = signal<string | null>(null);
  readonly user = signal('rossi');
  clearOnClose = true;
  closed = 0;
  hidden = 0;

  onClosed(): void {
    this.closed++;
    if (this.clearOnClose) this.password.set(null);
  }
}

function stubClipboard(writeText: (text: string) => Promise<void>): () => void {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return () => {
    Reflect.deleteProperty(navigator, 'clipboard');
  };
}

describe('FmcTemporaryPassword', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let root: HTMLElement;
  let restoreClipboard: () => void = () => undefined;
  let consoleSpies: { mockRestore(): void }[] = [];
  let consoleCalls: unknown[][] = [];

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
    }
    fixture.detectChanges();
  }

  async function create(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [{ provide: FMC_USERS_TEXTS, useValue: MARKED_USERS_TEXTS }],
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    root = fixture.nativeElement as HTMLElement;
    document.body.appendChild(root);
    await settle();
  }

  const destroy = async (): Promise<void> => {
    host.alive.set(false);
    await settle();
  };
  const open = async (password = TEMP): Promise<void> => {
    host.password.set(password);
    await settle();
  };
  const dialog = () => root.querySelector<HTMLDialogElement>('dialog')!;
  const isOpen = () => root.querySelector('dialog[open]') !== null;
  const buttons = () => Array.from(root.querySelectorAll<HTMLButtonElement>('dialog button'));
  const byText = (text: string) => buttons().find((b) => b.textContent!.trim() === text)!;
  const copyButton = () => byText('«copy»');
  const closeButton = () => byText('«close»');
  const crossButton = () => root.querySelector<HTMLButtonElement>('.fmc-dialog-close')!;
  const valueElement = () => root.querySelector<HTMLElement>('[translate="no"]');
  const status = () => root.querySelector('dialog [role="status"]');
  const statusText = () => (status()?.textContent ?? '').trim();
  const escape = () =>
    dialog().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
  const occurrences = (text: string) => document.documentElement.outerHTML.split(text).length - 1;
  const instance = () =>
    fixture.debugElement.query(By.directive(FmcTemporaryPassword))
      .componentInstance as FmcTemporaryPassword;

  const consoleText = () => JSON.stringify(consoleCalls.map((call) => call.map(String)));

  beforeEach(() => {
    consoleCalls = [];
    consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        consoleCalls.push(args);
      }),
    );
  });

  afterEach(() => {
    restoreClipboard();
    restoreClipboard = () => undefined;
    for (const spy of consoleSpies) spy.mockRestore();
    root.remove();
  });

  it('changes the words of a second copy in a row, so it is read again', async () => {
    await create();
    restoreClipboard = stubClipboard(() => Promise.resolve());
    await open();
    const words: string[] = [];
    for (let i = 0; i < 3; i++) {
      copyButton().click();
      await settle();
      words.push(status()!.textContent!);
    }
    expect(words).toEqual(['«copied»', '«copied»\u00a0', '«copied»']);
  });

  describe('closed', () => {
    beforeEach(() => create());

    it('draws nothing of the window, with a null password, an empty one or none', async () => {
      expect(isOpen()).toBe(false);
      expect(copyButton()).toBeUndefined();
      expect(valueElement()).toBeNull();
      expect(root.textContent).not.toContain('«passwordWarning»');
      host.password.set('');
      await settle();
      expect(isOpen()).toBe(false);
      expect(valueElement()).toBeNull();
    });

    it('does not tell the project anything until it is opened', () => {
      expect(host.closed).toBe(0);
      expect(host.hidden).toBe(0);
    });
  });

  describe('open', () => {
    beforeEach(async () => {
      await create();
      await open();
    });

    it('is a modal dialog named by its title, with the password in a fixed-width text', () => {
      expect(isOpen()).toBe(true);
      const title = dialog().querySelector('.fmc-dialog-title')!;
      expect(title.textContent!.trim()).toBe('«passwordTitle»');
      expect(dialog().getAttribute('aria-labelledby')).toBe(title.id);
      const value = valueElement()!;
      expect(value.textContent!.trim()).toBe(TEMP);
      expect(value.tagName === 'CODE' || value.classList.contains('font-mono')).toBe(true);
      expect(value.getAttribute('translate')).toBe('no');
      expect(getComputedStyle(value).userSelect).not.toBe('none');
    });

    it('keeps the password in a text and not in a field: it is read and selected, not typed', () => {
      expect(root.querySelectorAll('input, textarea')).toHaveLength(0);
    });

    it('shows the password once in the whole page, with nothing else that repeats it', () => {
      expect(occurrences(TEMP)).toBe(1);
      expect(root.textContent!.split(TEMP)).toHaveLength(2);
    });

    it('says who the password is for, and that it will not be shown again', () => {
      const text = dialog().textContent!;
      expect(text).toContain('«passwordIntro rossi»');
      expect(text).toContain('«passwordWarning»');
    });

    it('uses the text without the name when it has none', async () => {
      host.user.set('');
      await settle();
      const text = dialog().textContent!;
      expect(text).toContain('«passwordIntroNoName»');
      expect(text).not.toContain('«passwordIntro rossi»');
      expect(text).not.toContain('{name}');
    });

    it('has «Copy» and «Close» buttons and the cross, all with an explicit type', () => {
      expect(copyButton().getAttribute('type')).toBe('button');
      expect(closeButton().getAttribute('type')).toBe('button');
      expect(crossButton().getAttribute('type')).toBe('button');
      expect(crossButton().getAttribute('aria-label')).toBe('«close»');
      for (const button of buttons()) expect(button.getAttribute('type')).toBeTruthy();
    });

    it('has «Close» and then «Copy», the main action last, in the bar of the buttons', () => {
      const bar = dialog().querySelector('[fmcDialogActions]')!;
      expect([...bar.querySelectorAll('button')]).toEqual([closeButton(), copyButton()]);
    });

    it('puts the focus on «Copy»', () => {
      expect(document.activeElement).toBe(copyButton());
    });

    it('has a status region from the start, empty until something is said', () => {
      expect(status()).not.toBeNull();
      expect(statusText()).toBe('');
    });

    it('has no text of its own outside the tokens', async () => {
      host.password.set('‹Zq7m-Wk3x-Pd9v›');
      host.user.set('‹rossi›');
      await settle();
      expect(textOutsideMarks(root)).toEqual([]);
      restoreClipboard = stubClipboard(() => Promise.reject(new Error('denied')));
      copyButton().click();
      await settle();
      expect(statusText()).toBe('«copyFailed»');
      expect(textOutsideMarks(root)).toEqual([]);
    });
  });

  describe('copying', () => {
    beforeEach(async () => {
      await create();
      await open();
    });

    it('writes the password to the clipboard and says so in the status region', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      restoreClipboard = stubClipboard(writeText);
      copyButton().click();
      await settle();
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith(TEMP);
      expect(statusText()).toBe('«copied»');
      expect(status()!.getAttribute('role')).toBe('status');
      expect(valueElement()!.textContent!.trim()).toBe(TEMP);
      expect(document.activeElement).toBe(copyButton());
      expect(isOpen()).toBe(true);
    });

    it('says it when the clipboard refuses, and the password stays readable and selectable', async () => {
      restoreClipboard = stubClipboard(() => Promise.reject(new Error('denied')));
      copyButton().click();
      await settle();
      expect(statusText()).toBe('«copyFailed»');
      expect(valueElement()!.textContent!.trim()).toBe(TEMP);
      expect(valueElement()!.getAttribute('translate')).toBe('no');
      expect(isOpen()).toBe(true);
    });

    it('says it when there is no clipboard at all', async () => {
      Reflect.deleteProperty(navigator, 'clipboard');
      copyButton().click();
      await settle();
      expect(statusText()).toBe('«copyFailed»');
      expect(valueElement()!.textContent!.trim()).toBe(TEMP);
    });

    it('says it when writing to the clipboard throws at once', async () => {
      restoreClipboard = stubClipboard(() => {
        throw new Error('not allowed');
      });
      copyButton().click();
      await settle();
      expect(statusText()).toBe('«copyFailed»');
    });

    it('says only the last outcome: a failure then a success shows the success alone', async () => {
      restoreClipboard = stubClipboard(() => Promise.reject(new Error('denied')));
      copyButton().click();
      await settle();
      expect(statusText()).toBe('«copyFailed»');
      restoreClipboard();
      restoreClipboard = stubClipboard(() => Promise.resolve());
      copyButton().click();
      await settle();
      expect(statusText()).toBe('«copied»');
      expect(root.textContent).not.toContain('«copyFailed»');
    });

    it('does not write the password to the page, the console or the browser storage', async () => {
      restoreClipboard = stubClipboard(() => Promise.resolve());
      copyButton().click();
      await settle();
      expect(occurrences(TEMP)).toBe(1);
      expect(consoleText()).not.toContain(TEMP);
      expect(browserTraces()).not.toContain(TEMP);
    });
  });

  describe('closing', () => {
    beforeEach(async () => {
      await create();
      await open();
    });

    it('closes with «Close»: asks once, then is hidden once, with nothing left of the password', async () => {
      closeButton().click();
      await settle();
      expect(host.closed).toBe(1);
      expect(host.hidden).toBe(1);
      expect(isOpen()).toBe(false);
      expect(occurrences(TEMP)).toBe(0);
    });

    it('closes with the cross', async () => {
      crossButton().click();
      await settle();
      expect(host.closed).toBe(1);
      expect(isOpen()).toBe(false);
      expect(occurrences(TEMP)).toBe(0);
    });

    it('closes with Esc', async () => {
      escape();
      await settle();
      expect(host.closed).toBe(1);
      expect(isOpen()).toBe(false);
      expect(occurrences(TEMP)).toBe(0);
    });

    it('does not close with a click outside: the password would be lost with a stray click', async () => {
      dialog().querySelector<HTMLElement>('.modal-backdrop')!.click();
      await settle();
      expect(host.closed).toBe(0);
      expect(isOpen()).toBe(true);
      expect(valueElement()!.textContent!.trim()).toBe(TEMP);
    });

    it('asks once per closing even if the project keeps the password and the user insists', async () => {
      host.clearOnClose = false;
      closeButton().click();
      escape();
      crossButton()?.click();
      closeButton()?.click();
      await settle();
      escape();
      await settle();
      expect(host.closed).toBe(1);
    });

    it('takes the password off the page as soon as it asks to close, even if the project keeps it', async () => {
      host.clearOnClose = false;
      closeButton().click();
      await settle();
      expect(host.password()).toBe(TEMP);
      expect(isOpen()).toBe(false);
      expect(occurrences(TEMP)).toBe(0);
    });

    it('gives the focus back to what had it before the window opened', async () => {
      host.password.set(null);
      await settle();
      root.querySelector<HTMLElement>('#opener')!.focus();
      await open();
      expect(document.activeElement).toBe(copyButton());
      closeButton().click();
      await settle();
      expect(document.activeElement).toBe(root.querySelector('#opener'));
    });

    it('leaves nothing of the password in the component, the page, the console or the browser', async () => {
      expect(holdsSecret(instance(), [TEMP])).toBe(true);
      closeButton().click();
      await settle();
      expect(holdsSecret(instance(), [TEMP])).toBe(false);
      expect(root.innerHTML).not.toContain(TEMP);
      expect(occurrences(TEMP)).toBe(0);
      expect(browserTraces()).not.toContain(TEMP);
      expect(consoleText()).not.toContain(TEMP);
    });

    it('leaves nothing after a copy either: the outcome says nothing of the password', async () => {
      restoreClipboard = stubClipboard(() => Promise.resolve());
      copyButton().click();
      await settle();
      closeButton().click();
      await settle();
      expect(holdsSecret(instance(), [TEMP])).toBe(false);
      expect(occurrences(TEMP)).toBe(0);
    });
  });

  describe('opened again', () => {
    beforeEach(() => create());

    it('shows only the new password, and no trace of the first', async () => {
      await open(TEMP);
      closeButton().click();
      await settle();
      await open(OTHER);
      expect(isOpen()).toBe(true);
      expect(valueElement()!.textContent!.trim()).toBe(OTHER);
      expect(occurrences(TEMP)).toBe(0);
      expect(holdsSecret(instance(), [TEMP])).toBe(false);
      expect(occurrences(OTHER)).toBe(1);
    });

    it('starts the outcome of the copy from nothing, and copies the new password', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      restoreClipboard = stubClipboard(writeText);
      await open(TEMP);
      copyButton().click();
      await settle();
      expect(statusText()).toBe('«copied»');
      closeButton().click();
      await settle();
      await open(OTHER);
      expect(statusText()).toBe('');
      expect(root.textContent).not.toContain('«copied»');
      copyButton().click();
      await settle();
      expect(writeText).toHaveBeenLastCalledWith(OTHER);
    });

    it('does not say a password was copied when the project swaps it for another while open', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      restoreClipboard = stubClipboard(writeText);
      await open(TEMP);
      copyButton().click();
      await settle();
      expect(statusText()).toBe('«copied»');
      await open(OTHER);
      expect(valueElement()!.textContent!.trim()).toBe(OTHER);
      expect(statusText()).toBe('');
      expect(occurrences(TEMP)).toBe(0);
      copyButton().click();
      await settle();
      expect(writeText).toHaveBeenLastCalledWith(OTHER);
    });

    it('ignores the end of the copy of a password that is gone: it says nothing of the new one', async () => {
      let finish: () => void = () => undefined;
      restoreClipboard = stubClipboard(() => new Promise<void>((resolve) => (finish = resolve)));
      await open(TEMP);
      copyButton().click();
      await settle();
      await open(OTHER);
      finish();
      await settle();
      expect(statusText()).toBe('');
    });

    it('starts from nothing after a failed copy as well', async () => {
      restoreClipboard = stubClipboard(() => Promise.reject(new Error('denied')));
      await open(TEMP);
      copyButton().click();
      await settle();
      closeButton().click();
      await settle();
      await open(OTHER);
      expect(statusText()).toBe('');
    });

    it('opens again with the same password after the project took it away', async () => {
      await open(TEMP);
      closeButton().click();
      await settle();
      expect(host.password()).toBeNull();
      await open(TEMP);
      expect(isOpen()).toBe(true);
      expect(valueElement()!.textContent!.trim()).toBe(TEMP);
      closeButton().click();
      await settle();
      expect(host.closed).toBe(2);
    });

    it('puts the focus on «Copy» every time it opens', async () => {
      await open(TEMP);
      closeButton().click();
      await settle();
      await open(OTHER);
      expect(document.activeElement).toBe(copyButton());
    });

    it('takes the password off when the project takes it away without the user asking', async () => {
      await open(TEMP);
      host.password.set(null);
      await settle();
      expect(isOpen()).toBe(false);
      expect(occurrences(TEMP)).toBe(0);
      expect(holdsSecret(instance(), [TEMP])).toBe(false);
    });
  });

  describe('destroyed while open', () => {
    beforeEach(async () => {
      await create();
      await open();
    });

    it('leaves nothing of the password in the page, the console or the browser', async () => {
      await destroy();
      expect(document.body.textContent).not.toContain(TEMP);
      expect(document.documentElement.outerHTML).not.toContain(TEMP);
      expect(browserTraces()).not.toContain(TEMP);
      expect(consoleText()).not.toContain(TEMP);
      expect(document.querySelector('dialog[open]')).toBeNull();
    });

    it('keeps no copy of its own: only the input the project gave it', async () => {
      const component = instance();
      await destroy();
      // The `password` input belongs to the host; any other copy would be the component's
      expect(holdsSecret(component, [TEMP], { FmcTemporaryPassword: ['password'] })).toBe(false);
    });

    it('does not tell the project anything when it is destroyed', async () => {
      await destroy();
      expect(host.closed).toBe(0);
    });

    it('does not write errors to the console', async () => {
      restoreClipboard = stubClipboard(() => new Promise(() => undefined));
      copyButton().click();
      await destroy();
      expect(consoleCalls).toEqual([]);
    });

    it('ignores a copy that ends after it is destroyed', async () => {
      let finish: () => void = () => undefined;
      restoreClipboard = stubClipboard(() => new Promise<void>((resolve) => (finish = resolve)));
      copyButton().click();
      await settle();
      await destroy();
      finish();
      await new Promise((resolve) => setTimeout(resolve));
      expect(consoleCalls).toEqual([]);
    });
  });
});
