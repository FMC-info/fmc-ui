import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FmcTab, FmcTabGroup, FmcTabLink, FmcTabs, FmcTabsPanel } from '@fmc/ui/tabs';
import type { Scenario } from '../scenario';
import { mustAll } from './helpers';

@Component({
  imports: [FmcTabGroup, FmcTab],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-tab-group label="‹Sections›">
      <fmc-tab label="‹Info›"><p>‹Info body›</p></fmc-tab>
      <fmc-tab label="‹Hours›"><p>‹Hours body›</p></fmc-tab>
    </fmc-tab-group>
  `,
})
class GroupHost {}

@Component({
  imports: [FmcTabs, FmcTabLink, FmcTabsPanel],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <nav fmcTabs label="‹Customer sections›">
      <a fmcTab href="#info" aria-current="page">‹Info›</a>
      <a fmcTab href="#hours">‹Hours›</a>
    </nav>
    <div fmcTabsPanel>‹Panel›</div>
  `,
})
class NavHost {}

const tabGroup: Scenario = {
  component: 'FmcTabGroup',
  async run(ctx) {
    const fixture = await ctx.mount(GroupHost);
    await ctx.check('first tab open');
    mustAll<HTMLButtonElement>(fixture.nativeElement, '[role="tab"]')[1].click();
    await ctx.check('second tab open');
  },
};

const tabs: Scenario = {
  component: 'FmcTabs',
  async run(ctx) {
    await ctx.mount(NavHost);
    await ctx.check('navigation tabs');
  },
};

export const tabsScenarios: readonly Scenario[] = [tabGroup, tabs];

/** Ogni scheda del gruppo è un `fmc-tab` dentro `fmc-tab-group`. */
export const tabsCoveredBy: Readonly<Record<string, string>> = { FmcTab: 'FmcTabGroup' };
