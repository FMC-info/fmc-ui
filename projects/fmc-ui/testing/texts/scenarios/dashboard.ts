import {
  FMC_CHART_LOADER,
  FmcChart,
  FmcStatCard,
  type FmcChartConstructor,
} from '@fmc/ui/dashboard';
import type { Scenario } from '../scenario';

// jsdom has no canvas: Chart.js is a fake, the texts live in the data table for screen readers.
class FakeChart {
  update(): void {
    return;
  }
  destroy(): void {
    return;
  }
}

const loader = {
  provide: FMC_CHART_LOADER,
  useValue: () => Promise.resolve(FakeChart as unknown as FmcChartConstructor),
};

const chart: Scenario = {
  component: 'FmcChart',
  providers: [loader],
  async run(ctx) {
    const fixture = await ctx.mount(FmcChart, {
      label: '‹Hours per month›',
      labels: ['‹Jan›', '‹Feb›'],
      series: [
        { label: '‹Worked›', data: [1, 2] },
        { label: '‹Paid›', data: [3, 4] },
      ],
      valueTitle: '‹Hours›',
    });
    await ctx.check('bars, two series');
    fixture.componentRef.setInput('type', 'pie');
    fixture.componentRef.setInput('series', [{ label: '‹Worked›', data: [1, 2] }]);
    await ctx.check('pie');
  },
};

const statCard: Scenario = {
  component: 'FmcStatCard',
  async run(ctx) {
    const fixture = await ctx.mount(FmcStatCard, {
      label: '‹Hours›',
      value: '12',
      icon: 'bi bi-clock',
      hint: '‹Last month›',
    });
    await ctx.check('with an icon and a hint');
    fixture.componentRef.setInput('icon', null);
    fixture.componentRef.setInput('hint', null);
    await ctx.check('label and value only');
    fixture.componentRef.setInput('path', '/hours');
    fixture.componentRef.setInput('hint', '‹Last month›');
    fixture.componentRef.setInput('tip', '‹Opens the hours of the month.›');
    await ctx.check('a link, with a hint and a suggestion');
  },
};

export const dashboardScenarios: readonly Scenario[] = [chart, statCard];
