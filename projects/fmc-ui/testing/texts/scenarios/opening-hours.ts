import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  FmcOpeningHoursField,
  type FmcHoursServerErrors,
  type FmcWeeklyHours,
} from '@fmc/ui/opening-hours';
import type { Scenario } from '../scenario';
import { must, mustAll } from './helpers';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const CLOSED = { all_day: false, intervals: [] };

function week(overrides: Record<string, unknown>): FmcWeeklyHours {
  return {
    ...Object.fromEntries(DAYS.map((day) => [day, CLOSED])),
    ...overrides,
  } as unknown as FmcWeeklyHours;
}

const open = (...intervals: [string, string][]) => ({
  all_day: false,
  intervals: intervals.map(([opens, closes]) => ({ opens, closes })),
});

@Component({
  imports: [ReactiveFormsModule, FmcOpeningHoursField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-opening-hours-field
      fieldId="h"
      label="‹Opening hours›"
      help="‹Times of the shop›"
      tooltip="‹A longer explanation›"
      [serverErrors]="server()"
      [readonly]="locked()"
      [formControl]="hours"
    />
  `,
})
class HoursHost {
  readonly hours = new FormControl<FmcWeeklyHours | null>(null);
  readonly server = signal<FmcHoursServerErrors | null>(null);
  readonly locked = signal(false);
}

const openingHours: Scenario = {
  component: 'FmcOpeningHoursField',
  async run(ctx) {
    const fixture = await ctx.mount(HoursHost);
    const host = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('seven closed days');

    host.hours.setValue(
      week({
        monday: open(['', '10:00']),
        tuesday: open(['10:00', '10:00']),
        wednesday: open(['09:00', '12:00'], ['11:00', '14:00']),
        thursday: open(['22:00', '02:00']),
        friday: open(['01:00', '05:00']),
        saturday: { all_day: true, intervals: [] },
      }),
    );
    await ctx.check('open, 24 hours, next day, and every kind of error of the times');

    host.server.set({ monday: ['‹Closed by law›'], tuesday: { 0: ['‹Not a valid time›'] } });
    await ctx.check('errors of the server on a day and on an interval');
    host.server.set(null);

    // Copia di un giorno su altri: il riquadro, poi l'annuncio a copia fatta
    mustAll<HTMLButtonElement>(root, '.fmc-hours-copy-trigger')[0].click();
    await ctx.check('the copy panel');
    mustAll<HTMLButtonElement>(root, '.fmc-hours-link')[0].click();
    // «Copia» si accende dopo la scelta dei giorni
    await ctx.settle();
    must<HTMLButtonElement>(root, '.fmc-hours-action-primary').click();
    await ctx.settle();
    await ctx.check('copied: announced');

    // Un intervallo tolto
    mustAll<HTMLButtonElement>(root, '.fmc-hours-remove')[0].click();
    await ctx.settle();
    await ctx.check('an interval removed: announced');

    host.locked.set(true);
    await ctx.check('read only: a list of the days');
  },
};

export const openingHoursScenarios: readonly Scenario[] = [openingHours];
