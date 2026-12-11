import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CloseTrigger } from './close-guard';
import { FmcDialog } from './dialog';
import { FmcDrawer } from './drawer';

@Component({
  imports: [FmcDialog, FmcDrawer],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <button id="opener" type="button">Apri</button>
    <fmc-dialog
      header="Conferma eliminazione"
      [visible]="open()"
      [closable]="!busy()"
      [inline]="inline()"
      (closed)="closedBy.push($event); open.set(false)"
      (hidden)="hidden = hidden + 1"
    >
      <p id="content">Testo</p>
      <div fmcDialogActions>
        <button id="delete" type="button">Elimina</button>
        <button id="cancel" type="button" fmcDialogInitialFocus>Annulla</button>
      </div>
    </fmc-dialog>
    <fmc-drawer id="drawer" header="Menu" [visible]="drawer()" (closed)="drawer.set(false)">
      <a id="link" href="#x">Voce</a>
    </fmc-drawer>
  `,
})
class Host {
  readonly open = signal(false);
  readonly busy = signal(false);
  readonly inline = signal(false);
  readonly drawer = signal(false);
  closedBy: CloseTrigger[] = [];
  hidden = 0;
}

// Finestra di sola conferma e pannello su <dialog> nativo (U05)
describe('FmcDialog', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const dialog = () => el.querySelector<HTMLDialogElement>('fmc-dialog dialog')!;
  const escape = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
  const openFrom = async (opener: HTMLElement) => {
    opener.focus();
    host.open.set(true);
    await render();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await render();
  });
  afterEach(() => el.remove());

  it('stays closed, without content, until visible', () => {
    expect(dialog().open).toBe(false);
    expect(el.querySelector('#content')).toBeNull();
  });

  it('opens with the content and the focus on the element marked fmcDialogInitialFocus', async () => {
    await openFrom(el.querySelector<HTMLElement>('#opener')!);
    expect(dialog().open).toBe(true);
    expect(el.querySelector('#content')).not.toBeNull();
    expect(document.activeElement).toBe(el.querySelector('#cancel'));
  });

  it('closes on Esc, the X and a click outside, saying which', async () => {
    const opener = el.querySelector<HTMLElement>('#opener')!;
    await openFrom(opener);
    escape(document.activeElement!);
    await render();
    await openFrom(opener);
    dialog().querySelector<HTMLButtonElement>('.fmc-dialog-close')!.click();
    await render();
    await openFrom(opener);
    dialog().querySelector<HTMLElement>('.modal-backdrop')!.click();
    await render();
    expect(host.closedBy).toEqual(['escape', 'close-button', 'backdrop']);
    expect(dialog().open).toBe(false);
    expect(host.hidden).toBe(3);
  });

  it('gives the focus back to the opener after closing', async () => {
    const opener = el.querySelector<HTMLElement>('#opener')!;
    await openFrom(opener);
    escape(document.activeElement!);
    await render();
    expect(document.activeElement).toBe(opener);
  });

  it('cannot be closed while busy: no X, Esc and click outside do nothing', async () => {
    host.busy.set(true);
    await openFrom(el.querySelector<HTMLElement>('#opener')!);
    expect(dialog().querySelector('.fmc-dialog-close')).toBeNull();
    escape(dialog());
    dialog().querySelector<HTMLElement>('.modal-backdrop')!.click();
    await render();
    expect(host.closedBy).toEqual([]);
    expect(dialog().open).toBe(true);
  });

  // Il browser può chiudere da sé (un `cancel` che non si ferma): si comporta come Esc
  it('treats a close by the browser like Esc, and hides once when the page agrees', async () => {
    await openFrom(el.querySelector<HTMLElement>('#opener')!);
    dialog().close();
    await render();
    expect(host.closedBy).toEqual(['escape']);
    expect(dialog().open).toBe(false);
    expect(host.hidden).toBe(1);
  });

  it('opens again when the browser closes it but the page keeps it visible', async () => {
    host.busy.set(true);
    await openFrom(el.querySelector<HTMLElement>('#opener')!);
    dialog().close();
    await render();
    expect(host.closedBy).toEqual([]);
    expect(dialog().open).toBe(true);
    expect(host.hidden).toBe(0);
    expect(document.activeElement).toBe(el.querySelector('#cancel'));
  });

  it('draws itself open inside the page with inline, without showModal', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    host.inline.set(true);
    host.open.set(true);
    await render();
    expect(dialog().hasAttribute('open')).toBe(true);
    expect(dialog().classList).toContain('fmc-dialog-inline');
    expect(showModal).not.toHaveBeenCalled();
    showModal.mockRestore();
  });
});

describe('FmcDrawer', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const panel = () => el.querySelector<HTMLDialogElement>('fmc-drawer dialog')!;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    await render();
  });
  afterEach(() => el.remove());

  it('keeps its host id while closed, for aria-controls', () => {
    expect(el.querySelector('#drawer')).not.toBeNull();
    expect(panel().open).toBe(false);
  });

  it('opens on the left side with the focus on the first link and closes on a click outside', async () => {
    host.drawer.set(true);
    await render();
    expect(panel().open).toBe(true);
    expect(panel().classList).toContain('fmc-dialog-start');
    expect(document.activeElement).toBe(el.querySelector('#link'));

    panel().querySelector<HTMLElement>('.modal-backdrop')!.click();
    await render();
    expect(host.drawer()).toBe(false);
    expect(panel().open).toBe(false);
  });
});
