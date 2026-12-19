import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FmcToast, FmcToastService } from '@fmc/ui/feedback';
import type { Scenario } from '../scenario';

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
      // `life: 0` li lascia finché non si chiudono: nessun timer in sospeso
      service.add({ severity, summary: `‹Summary ${severity}›`, detail: '‹Detail›', life: 0 });
    }
    await ctx.check('one toast of each severity, with a detail');
    service.add({ severity: 'success', summary: '‹Summary only›', life: 0 });
    await ctx.check('a toast without a detail');
  },
};

export const feedbackScenarios: readonly Scenario[] = [toast];
