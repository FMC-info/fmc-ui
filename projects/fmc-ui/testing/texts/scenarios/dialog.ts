import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FmcConfirmDialog,
  FmcDialog,
  FmcDrawer,
  FmcFormDialog,
  FmcUnsavedChanges,
  FmcUnsavedChangesDialog,
} from '@fmc/ui/dialog';
import type { Scenario } from '../scenario';
import { must } from './helpers';

// I testi dei pulsanti e della X non si passano: sono quelli del componente, cioè dei token.
// Si passano solo i dati (titolo, messaggio), marcati.

@Component({
  imports: [FmcDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-dialog header="‹Title›" [visible]="true" [closable]="closable()">
      <p>‹Body›</p>
      <div fmcDialogActions><button type="button">‹Action›</button></div>
    </fmc-dialog>
  `,
})
class DialogHost {
  readonly closable = signal(true);
}

@Component({
  imports: [FmcConfirmDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-confirm-dialog
      header="‹Title›"
      [message]="message()"
      [visible]="visible()"
      [danger]="danger()"
      [busy]="busy()"
      [error]="error()"
    >
      <p>‹Conflicts›</p>
    </fmc-confirm-dialog>
  `,
})
class ConfirmHost {
  readonly visible = signal(false);
  readonly message = signal('‹Message›');
  readonly danger = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
}

@Component({
  imports: [FmcFormDialog],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-form-dialog header="‹Title›" [visible]="visible()" [dirty]="dirty()">
      <input aria-label="‹Field›" />
    </fmc-form-dialog>
  `,
})
class FormDialogHost {
  readonly visible = signal(false);
  readonly dirty = signal(false);
  readonly dialog = viewChild.required(FmcFormDialog);
}

@Component({
  imports: [FmcDrawer],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: ` <fmc-drawer header="‹Menu›" [visible]="true"><nav>‹Link›</nav></fmc-drawer> `,
})
class DrawerHost {}

const dialog: Scenario = {
  component: 'FmcDialog',
  async run(ctx) {
    const fixture = await ctx.mount(DialogHost);
    must(fixture.nativeElement, 'dialog[open] .fmc-dialog-close');
    await ctx.check('open, with the X');
    fixture.componentInstance.closable.set(false);
    await ctx.check('busy, not closable');
  },
};

const confirmDialog: Scenario = {
  component: 'FmcConfirmDialog',
  async run(ctx) {
    const fixture = await ctx.mount(ConfirmHost);
    const host = fixture.componentInstance;
    await ctx.check('closed');
    host.visible.set(true);
    await ctx.settle();
    must(fixture.nativeElement, 'dialog[open] .fmc-confirm-dialog-confirm');
    await ctx.check('open');
    host.danger.set(true);
    await ctx.check('open, danger');
    host.error.set('‹Linked records›');
    await ctx.check('with an error');
    host.busy.set(true);
    await ctx.check('busy');
    host.busy.set(false);
    host.message.set('');
    host.error.set('');
    await ctx.check('without a message');
  },
};

const formDialog: Scenario = {
  component: 'FmcFormDialog',
  async run(ctx) {
    const fixture = await ctx.mount(FormDialogHost);
    const host = fixture.componentInstance;
    await ctx.check('closed');
    host.visible.set(true);
    await ctx.check('open');
    host.dirty.set(true);
    await ctx.settle();
    // Esc con modifiche non salvate: la domanda «chiudere senza salvare?»
    host.dialog().requestClose('escape');
    await ctx.settle();
    must(fixture.nativeElement, '.fmc-form-dialog-confirm dialog[open] .fmc-form-dialog-keep');
    await ctx.check('asking to close without saving');
  },
};

const drawer: Scenario = {
  component: 'FmcDrawer',
  async run(ctx) {
    const fixture = await ctx.mount(DrawerHost);
    must(fixture.nativeElement, 'dialog[open]');
    await ctx.check('open');
  },
};

const unsavedChanges: Scenario = {
  component: 'FmcUnsavedChangesDialog',
  async run(ctx) {
    const fixture = await ctx.mount(FmcUnsavedChangesDialog);
    const changes = TestBed.inject(FmcUnsavedChanges);
    changes.track(() => true);
    await ctx.check('closed');
    void changes.confirmLeave();
    await ctx.settle();
    must(fixture.nativeElement, 'dialog[open] .fmc-unsaved-stay');
    await ctx.check('asking to leave the page');
    changes.stay();
  },
};

export const dialogScenarios: readonly Scenario[] = [
  dialog,
  confirmDialog,
  formDialog,
  drawer,
  unsavedChanges,
];
