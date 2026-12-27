import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FmcMessage, FmcToast, FmcToastService } from '@fmc/ui/feedback';
import type { Scenario } from '../scenario';
import { must } from './helpers';

@Component({
  imports: [FmcToast],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<fmc-toast />`,
})
class ToastHost {}

const toast: Scenario = {
  component: 'FmcToast',
  async run(ctx) {
    await ctx.mount(ToastHost);
    await ctx.check('empty');
    const service = TestBed.inject(FmcToastService);
    for (const severity of ['success', 'info', 'warn', 'error'] as const) {
      // `life: 0` keeps toasts open: no pending timer
      service.add({ severity, summary: `‹Summary ${severity}›`, detail: '‹Detail›', life: 0 });
    }
    await ctx.check('one toast of each severity, with a detail');
    service.add({ severity: 'success', summary: '‹Summary only›', life: 0 });
    await ctx.check('a toast without a detail');
    service.add({ severity: 'info', summary: '‹Silent›', life: 0, announce: false });
    await ctx.check('a toast that is only visual');
    const before = service.mark();
    service.clear();
    service.add({ severity: 'error', summary: '‹Dropped›' }, before);
    await ctx.check('a failure that arrives after clear()');
  },
};

const message: Scenario = {
  component: 'FmcMessage',
  async run(ctx) {
    const fixture = await ctx.mount(FmcMessage);
    await ctx.check('nothing to say');
    fixture.componentRef.setInput('summary', '‹Summary›');
    for (const severity of ['success', 'info', 'warn', 'error'] as const) {
      fixture.componentRef.setInput('severity', severity);
      await ctx.check(`${severity}, with its X`);
    }
    fixture.componentRef.setInput('detail', '‹Detail›');
    await ctx.check('with a detail');
    fixture.componentRef.setInput('closable', false);
    await ctx.check('not closable');
    must(fixture.nativeElement as HTMLElement, '.fmc-message-summary');
  },
};

export const feedbackScenarios: readonly Scenario[] = [toast, message];
