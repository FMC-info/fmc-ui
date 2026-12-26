import { FmcSegmented, type FmcSegmentedOption } from '@fmc/ui/segmented';
import type { Scenario } from '../scenario';

const OPTIONS: FmcSegmentedOption<string>[] = [
  { value: 'list', label: '‹List›', tip: '‹Shows the rows›', icon: 'list-ul' },
  { value: 'calendar', label: '‹Calendar›', tip: '‹Shows the days›' },
  { value: 'map', label: '‹Map›', tip: '‹Shows the places›', disabledReason: '‹No address yet›' },
];

const segmented: Scenario = {
  component: 'FmcSegmented',
  async run(ctx) {
    await ctx.mount(FmcSegmented, { label: '‹View›', options: OPTIONS, value: 'list' });
    await ctx.check('one option pressed and one disabled with its reason');
  },
};

export const segmentedScenarios: readonly Scenario[] = [segmented];
