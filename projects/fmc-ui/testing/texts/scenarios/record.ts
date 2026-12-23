import { FmcRecordStamp } from '@fmc/ui/record';
import type { Scenario } from '../scenario';

const AT = '2026-03-05T10:30:00';
const LATER = '2026-12-09T14:05:00';

const stamp: Scenario = {
  component: 'FmcRecordStamp',
  async run(ctx) {
    const fixture = await ctx.mount(FmcRecordStamp);
    await ctx.check('no record');
    const show = async (state: string, record: object) => {
      fixture.componentRef.setInput('record', record);
      await ctx.check(state);
    };
    await show('who and when', {
      created_by: '‹anna›',
      created_at: AT,
      updated_by: '‹bruno›',
      updated_at: LATER,
    });
    await show('who, without dates', { created_by: '‹anna›', updated_by: '‹bruno›' });
    await show('when, without names', { created_at: AT, updated_at: LATER });
  },
};

export const recordScenarios: readonly Scenario[] = [stamp];
