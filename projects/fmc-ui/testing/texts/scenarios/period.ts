import { FMC_PERIOD_DEBOUNCE_MS, FmcPeriodPicker } from '@fmc/ui/period';
import { FMC_TODAY } from '@fmc/ui/texts';
import type { Scenario } from '../scenario';
import { must } from './helpers';

const period: Scenario = {
  component: 'FmcPeriodPicker',
  providers: [{ provide: FMC_TODAY, useValue: () => '2026-12-26' }],
  async run(ctx) {
    const fixture = await ctx.mount(FmcPeriodPicker, {
      value: { mode: 'month', year: 2026, month: 12 },
      modes: ['month', 'year', 'all'],
    });
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('a month: modes, arrows, the period and «Today»');

    must<HTMLButtonElement>(root, '.fmc-period-current').click();
    await ctx.check('the months are open');
    must<HTMLButtonElement>(root, '.fmc-period-current').click();

    fixture.componentRef.setInput('value', { mode: 'year', year: 2026, month: 12 });
    await ctx.check('a year');
    must<HTMLButtonElement>(root, '.fmc-period-current').click();
    await ctx.check('the years are open');
    must<HTMLButtonElement>(root, '.fmc-period-current').click();

    // One month only that can be chosen, and no current year among the choices
    fixture.componentRef.setInput('years', { min: 2020, max: 2020 });
    fixture.componentRef.setInput('value', { mode: 'year', year: 2020, month: 1 });
    await ctx.check('both arrows at the limit and «Today» off, with the reasons');

    fixture.componentRef.setInput('value', { mode: 'all', year: 2020, month: 1 });
    await ctx.check('«All»: no period to move');
    await ctx.wait(FMC_PERIOD_DEBOUNCE_MS);
  },
};

export const periodScenarios: readonly Scenario[] = [period];

/** The panel and the grid of years have no screen of their own: the picker opens them. */
export const periodCoveredBy: Readonly<Record<string, string>> = {
  FmcPeriodPanel: 'FmcPeriodPicker',
  FmcYearGrid: 'FmcPeriodPicker',
};
