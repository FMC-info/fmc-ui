import { FmcCopyValue } from '@fmc/ui/clipboard';
import type { Scenario } from '../scenario';
import { must } from './helpers';

const copyValue: Scenario = {
  component: 'FmcCopyValue',
  async run(ctx) {
    let refused = false;
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          if (refused) throw new Error('denied');
        },
      },
      configurable: true,
    });
    try {
      const fixture = await ctx.mount(FmcCopyValue, { label: '‹Label›' });
      const root = fixture.nativeElement as HTMLElement;
      await ctx.check('no value');
      fixture.componentRef.setInput('value', '‹value›');
      await ctx.check('with a value');
      must<HTMLButtonElement>(root, 'button').click();
      await ctx.check('copied');
      refused = true;
      must<HTMLButtonElement>(root, 'button').click();
      await ctx.check('refused');
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  },
};

export const clipboardScenarios: readonly Scenario[] = [copyValue];
