import { formatCurrency, registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import localeIt from '@angular/common/locales/it';
import { ChangeDetectionStrategy, Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { fmcFormatAmount } from '@fmc/ui/format';
import { FmcAmountField } from './amount-field';
import { FmcTextField } from './text-field';

registerLocaleData(localeIt);
registerLocaleData(localeEs);

// `updateOn` of the control of the next host: it cannot be changed on a control already there
let updateOn: 'change' | 'blur' = 'change';

@Component({
  imports: [ReactiveFormsModule, FmcAmountField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-amount-field
        fieldId="amount"
        label="Importo"
        name="amount"
        [decimals]="decimals()"
        [suffix]="suffix()"
        [min]="min()"
        [max]="max()"
        [readonly]="readonly()"
        [error]="error()"
        formControlName="amount"
      />
    </form>
  `,
})
class Host {
  readonly decimals = signal(2);
  readonly suffix = signal<string | null>(null);
  readonly min = signal<number | null>(null);
  readonly max = signal<number | null>(null);
  readonly readonly = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    amount: new FormControl<number | string | null>(null, { updateOn }),
  });
}

describe('FmcAmountField', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const control = () => host.form.controls.amount;
  const input = () => el.querySelector<HTMLInputElement>('input#amount')!;
  const hidden = () => el.querySelector<HTMLInputElement>('input[type="hidden"]')!;
  const error = () => el.querySelector('.fmc-field-error')?.textContent?.trim() ?? null;
  const type = async (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    await settle();
  };
  const leave = async () => {
    input().dispatchEvent(new Event('change'));
    input().dispatchEvent(new Event('blur'));
    await settle();
  };
  const write = async (value: number | string | null) => {
    control().setValue(value);
    await settle();
  };

  const mount = async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await settle();
  };

  beforeEach(async () => {
    updateOn = 'change';
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'it' }] });
    await mount();
  });

  it('is a text input for decimals, with no name of its own', () => {
    expect(input().type).toBe('text');
    expect(input().getAttribute('inputmode')).toBe('decimal');
    expect(input().classList).toContain('fmc-input');
    expect(input().classList).toContain('fmc-amount-input');
    expect(input().hasAttribute('name')).toBe(false);
  });

  it('leaves the text alone while typing and writes it in full on leaving', async () => {
    await type('1234,5');
    expect(input().value).toBe('1234,5');
    expect(control().value).toBe(1234.5);
    expect(control().dirty).toBe(true);
    await leave();
    expect(input().value).toBe('1.234,50');
    expect(control().value).toBe(1234.5);
    expect(control().touched).toBe(true);
    expect(hidden().name).toBe('amount');
    expect(hidden().value).toBe('1234.5');
    // Back into the field: the same text, to be changed
    input().dispatchEvent(new Event('focus'));
    await settle();
    expect(input().value).toBe('1.234,50');
  });

  it('reads «1.234» as one thousand two hundred and thirty-four', async () => {
    await type('1.234');
    await leave();
    expect(control().value).toBe(1234);
    expect(input().value).toBe('1.234,00');
  });

  it('does not round «1,234»: too many decimals', async () => {
    await type('1,234');
    expect(control().value).toBeNull();
    expect(control().errors).toEqual({ tooManyDecimals: { max: 2 }, unreadable: true });
    await leave();
    expect(input().value).toBe('1,234');
    expect(error()).toBe('Use at most 2 decimal places.');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(input().getAttribute('aria-describedby')).toContain('amount-error');
  });

  it('says that a text that is not a number is not one', async () => {
    await type('12,34,5');
    await leave();
    expect(control().value).toBeNull();
    expect(control().errors).toEqual({ incomplete: true, unreadable: true });
    expect(error()).toBe('Enter a valid number.');
    expect(input().value).toBe('12,34,5');
    await type('12,5');
    expect(error()).toBeNull();
    expect(control().value).toBe(12.5);
  });

  describe('empty and unreadable', () => {
    it.each(['abc', '1,234', '1234567890123456'])(
      'tells «%s» from an empty field, and the form hears of it',
      async (text) => {
        const heard: unknown[] = [];
        control().valueChanges.subscribe((value) => heard.push(value));
        expect(control().errors).toBeNull();
        await type(text);
        expect(control().value).toBeNull();
        expect(control().hasError('unreadable')).toBe(true);
        expect(control().dirty).toBe(true);
        expect(heard).toContain(null);
        // Back to empty: no value and nothing wrong with it
        await type('');
        expect(control().errors).toBeNull();
      },
    );

    it('keeps «required» for an empty field and adds «unreadable» to a text', async () => {
      control().addValidators(Validators.required);
      await type('');
      control().updateValueAndValidity();
      expect(control().hasError('required')).toBe(true);
      expect(control().hasError('unreadable')).toBe(false);
      await type('abc');
      expect(control().hasError('unreadable')).toBe(true);
    });

    it('gives the page the text written, also while it is no amount', async () => {
      const field = fixture.debugElement.query(By.directive(FmcAmountField))
        .componentInstance as FmcAmountField;
      const heard: string[] = [];
      control().valueChanges.subscribe(() => heard.push(field.typedText()));
      await type('abc');
      expect(field.typedText()).toBe('abc');
      expect(heard).toContain('abc');
      // Still unreadable: the value does not change, the text does
      await type('abcd');
      expect(field.typedText()).toBe('abcd');
      await write(5);
      expect(field.typedText()).toBe('5,00');
      await type('');
      expect(field.typedText()).toBe('');
    });

    it('does not call unreadable a written number with too many decimals', async () => {
      await write(14.884);
      expect(control().errors).toEqual({ tooManyDecimals: { max: 2 } });
      // A written text that is no number has no value: it is unreadable
      await write('abc');
      expect(control().errors).toEqual({ incomplete: true, unreadable: true });
    });

    it('keeps the text while a form writes back the null of an unreadable one', async () => {
      control().valueChanges.subscribe((value) => control().setValue(value, { emitEvent: false }));
      await write(5);
      await type('5a');
      expect(input().value).toBe('5a');
      await type('5ab');
      expect(input().value).toBe('5ab');
      expect(control().hasError('unreadable')).toBe(true);
      // Leaving revalidates, which tells the form again
      await leave();
      expect(input().value).toBe('5ab');
      expect(control().hasError('unreadable')).toBe(true);
      // Out of the typing, null empties the field as before
      control().reset();
      await settle();
      expect(input().value).toBe('');
    });

    it('keeps the text of a control updated on leaving, every value written back', async () => {
      updateOn = 'blur';
      await mount();
      await write(5);
      control().valueChanges.subscribe((value) => control().setValue(value, { emitEvent: false }));
      await type('5a');
      await leave();
      expect(control().value).toBeNull();
      expect(input().value).toBe('5a');
      expect(error()).toBe('Enter a valid number.');
      // A good number gets to the form too, not the value it had before
      await type('7');
      await leave();
      expect(control().value).toBe(7);
      expect(input().value).toBe('7,00');
      expect(error()).toBeNull();
    });

    it('lets a form empty on leaving a written number with too many decimals', async () => {
      await write(14.884);
      control().valueChanges.subscribe(() => control().setValue(null, { emitEvent: false }));
      await leave();
      expect(control().value).toBeNull();
      expect(input().value).toBe('');
    });

    it('lets a form empty a good text it was just told', async () => {
      control().valueChanges.subscribe(() => control().setValue(null, { emitEvent: false }));
      await type('5');
      expect(input().value).toBe('');
    });

    it('does not turn the control dirty when only the decimals asked change', async () => {
      host.decimals.set(3);
      await settle();
      await write('abc');
      host.decimals.set(2);
      await settle();
      expect(control().dirty).toBe(false);
    });
  });

  it('refuses a number with more digits than it can hold', async () => {
    await type('1234567890123456');
    await leave();
    expect(control().value).toBeNull();
    expect(error()).toBe('This number has too many digits.');
  });

  it('keeps the error that arrives when the text changes reason without a new value', async () => {
    await type('abc');
    await leave();
    await type('1,234');
    expect(error()).toBe('Use at most 2 decimal places.');
  });

  it('takes the decimal string of DRF, and an equal value marks no change', async () => {
    await write('1234.50');
    expect(input().value).toBe('1.234,50');
    expect(hidden().value).toBe('1234.5');
    await type('1234,5');
    await leave();
    expect(control().dirty).toBe(false);
    expect(control().value).toBe('1234.50');
    await type('1234,6');
    expect(control().dirty).toBe(true);
    expect(control().value).toBe(1234.6);
  });

  it('has zero as a value, and nothing as none', async () => {
    control().addValidators(Validators.required);
    await write(0);
    expect(input().value).toBe('0,00');
    expect(control().valid).toBe(true);
    expect(hidden().value).toBe('0');
    await type('');
    await leave();
    expect(control().value).toBeNull();
    expect(error()).toBe('This field is required.');
    await type('0');
    expect(control().value).toBe(0);
    expect(error()).toBeNull();
  });

  it('empties also a half written text on reset', async () => {
    await type('12,34,5');
    expect(control().value).toBeNull();
    control().reset();
    await settle();
    expect(input().value).toBe('');
    expect(control().errors).toBeNull();
  });

  it('is not rewritten by a form that writes back the value typed', async () => {
    control().valueChanges.subscribe((value) => control().setValue(value, { emitEvent: false }));
    await type('1234,5');
    expect(input().value).toBe('1234,5');
  });

  it('checks min and max, written as amounts', async () => {
    host.min.set(1000);
    host.max.set(2000);
    await settle();
    await type('5');
    await leave();
    expect(error()).toBe('Enter a value of at least 1.000,00.');
    await type('2500');
    expect(error()).toBe('Enter a value of at most 2.000,00.');
    host.max.set(3000);
    await settle();
    expect(error()).toBeNull();
  });

  it('writes the limit of a validator of the form as an amount too', async () => {
    control().addValidators(Validators.max(1000));
    await write(1234.5);
    control().markAsTouched();
    await settle();
    expect(error()).toBe('Enter a value of at most 1.000,00.');
  });

  it('lets the error of the project win', async () => {
    host.error.set('Over the budget.');
    await settle();
    expect(error()).toBe('Over the budget.');
    expect(input().getAttribute('aria-invalid')).toBe('true');
  });

  it('shows the unit inside the field, as a label of the input', async () => {
    expect(el.querySelector('.fmc-amount-suffix')).toBeNull();
    host.suffix.set('€');
    await settle();
    const suffix = el.querySelector('label.input.fmc-amount > span.label.fmc-amount-suffix')!;
    expect(suffix.textContent).toBe('€');
    expect(suffix.getAttribute('aria-hidden')).toBeNull();
    // On the right of the input, and part of its name: the field label first, then the unit
    expect(input().nextElementSibling).toBe(suffix);
    expect([...input().labels!].map((l) => l.textContent!.trim())).toEqual(['Importo', '€']);
    // Said outright too: the field label then the unit, each id once
    expect(input().getAttribute('aria-labelledby')).toBe('amount-label amount-suffix');
    const named = ['amount-label', 'amount-suffix'].map((id) => el.querySelectorAll(`#${id}`));
    expect(named.map((found) => found.length)).toEqual([1, 1]);
    expect(named.map((found) => found[0].textContent!.trim())).toEqual(['Importo', '€']);
    // The euro sign written in the field is taken as part of the amount
    await type('€ 5');
    await leave();
    expect(input().value).toBe('5,00');
  });

  it('has no `aria-labelledby` without a unit, its label being enough', async () => {
    expect(input().hasAttribute('aria-labelledby')).toBe(false);
    host.suffix.set('€');
    await settle();
    host.suffix.set(' ');
    await settle();
    expect(input().hasAttribute('aria-labelledby')).toBe(false);
  });

  it('gives no id to the label of the other fields', async () => {
    const other = TestBed.createComponent(FmcTextField);
    other.componentRef.setInput('label', 'Note');
    await other.whenStable();
    const label = (other.nativeElement as HTMLElement).querySelector('label')!;
    expect(label.textContent!.trim()).toBe('Note');
    expect(label.hasAttribute('id')).toBe(false);
  });

  it('follows the decimals asked', async () => {
    await write(5);
    host.decimals.set(3);
    await settle();
    expect(input().value).toBe('5,000');
    await type('1,234');
    expect(control().value).toBe(1.234);
    host.decimals.set(0);
    await settle();
    await type('1,5');
    await leave();
    expect(error()).toBe('Use at most 0 decimal places.');
  });

  it('shows whole a written value with more decimals, and says so', async () => {
    await write(14.884);
    control().markAsTouched();
    await settle();
    expect(input().value).toBe('14,884');
    expect(error()).toBe('Use at most 2 decimal places.');
    // The noise of a float sum is not a decimal
    await write(0.1 + 0.2);
    expect(input().value).toBe('0,30');
    expect(error()).toBeNull();
  });

  it('is read-only or disabled as the others', async () => {
    host.readonly.set(true);
    await write(5);
    expect(input().readOnly).toBe(true);
    control().disable();
    await settle();
    expect(input().disabled).toBe(true);
    expect(hidden().disabled).toBe(true);
    expect(input().value).toBe('5,00');
  });

  // The `money` columns of the table use formatCurrency of Angular
  it.each(['it', 'es'])('writes amounts as the money columns of the table do (%s)', (locale) => {
    for (const value of [0, 5.5, 1234.5, -1234567.89]) {
      const money = formatCurrency(value, locale, '€', 'EUR').replace(/\s*€/, '');
      expect(fmcFormatAmount(value, { locale })).toBe(money);
    }
  });
});
