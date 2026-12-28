import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FMC_MFA_TEXTS_EN } from '@fmc/ui/texts';
import { FmcUnsavedChanges } from '@fmc/ui/unsaved-changes';
import { fmcCodesRequest, fmcOutcomeUnknown } from './codes-request';

@Component({ selector: 'fmc-holder', template: '' })
class Holder {
  readonly run = fmcCodesRequest(() => FMC_MFA_TEXTS_EN);
}

describe('fmcCodesRequest', () => {
  it('holds nothing for a component already gone', async () => {
    const fixture = TestBed.createComponent(Holder);
    const run = fixture.componentInstance.run;
    fixture.destroy();
    let answer!: (value: { backup_codes: string[] }) => void;

    const done = run(() => new Promise<{ backup_codes: string[] }>((r) => (answer = r)));

    expect(TestBed.inject(FmcUnsavedChanges).confirmLeave()).toBe(true);
    answer({ backup_codes: [] });
    await done;
  });
});

describe('fmcOutcomeUnknown', () => {
  it.each([0, 500, 503])('cannot tell what a request answered with %i did', (status) => {
    expect(fmcOutcomeUnknown({ status })).toBe(true);
  });

  it.each([{ status: 400 }, { status: 429 }, new Error('x'), null])(
    'knows that nothing changed with %o',
    (error) => expect(fmcOutcomeUnknown(error)).toBe(false),
  );
});
