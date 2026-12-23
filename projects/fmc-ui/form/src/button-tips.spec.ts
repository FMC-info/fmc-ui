import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FMC_FORM_TEXTS_EN as T } from '@fmc/ui/texts';
import { FmcDateField } from './date-field';

@Component({
  imports: [ReactiveFormsModule, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<fmc-date-field fieldId="day" label="Day" [formControl]="day" />',
})
class Host {
  readonly day = new FormControl<string | null>('2026-03-05');
}

describe('suggestions of the buttons of the date field (U41)', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;

  const q = <E extends Element = HTMLElement>(selector: string) => el.querySelector<E>(selector)!;
  const settle = async () => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };
  // jsdom has no notion of a focus that is «visible»
  const keyboardFocus = (target: Element) => {
    const matches = target.matches.bind(target);
    vi.spyOn(target, 'matches').mockImplementation((selector: string) =>
      selector === ':focus-visible' ? true : matches(selector),
    );
    target.dispatchEvent(new Event('focusin', { bubbles: true }));
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  it('keeps the calendar open when the bubble of one of its buttons is pressed', async () => {
    q<HTMLButtonElement>('.fmc-date-button').click();
    await settle();
    keyboardFocus(q(`.fmc-calendar button[aria-label="${T.nextMonth}"]`));
    const bubble = document.querySelector<HTMLElement>('.fmc-tip')!;
    expect(bubble.textContent).toBe(T.nextMonthTip);
    // The bubble is outside the field in the page, yet it belongs to a button of the panel
    bubble.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await settle();
    expect(el.querySelector('.fmc-calendar')).not.toBeNull();
  });
});
