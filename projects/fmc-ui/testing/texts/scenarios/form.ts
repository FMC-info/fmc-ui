import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DeferBlockState } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  FmcAddressField,
  FmcAmountField,
  FmcAutocompleteField,
  FmcCheckboxField,
  FmcCheckboxGroupField,
  FmcDateField,
  FmcDateRangeField,
  type FmcDateRange,
  FmcFieldGroup,
  FmcFileField,
  FmcNumberField,
  FmcPasswordField,
  FmcSelectField,
  FmcTextareaField,
  FmcTextField,
  FmcTimeField,
  type FmcAddressSuggestion,
  type FmcGroupOption,
  type FmcOption,
} from '@fmc/ui/form';
import { NEVER, of, throwError, type Observable } from 'rxjs';
import type { Scenario } from '../scenario';
import { chooseFiles, halfWritten, must, typeInto } from './helpers';

// Field texts (errors, «Select…», buttons) are not passed: they come from FMC_FORM_TEXTS (G03).

@Component({
  imports: [ReactiveFormsModule, FmcTextField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-text-field
        fieldId="text-plain"
        label="‹Name›"
        help="‹Short help›"
        tooltip="‹A longer explanation, in the bubble›"
        placeholder="‹Example›"
        required
        formControlName="plain"
      />
      <fmc-text-field
        fieldId="text-hidden"
        label="‹Hidden label›"
        labelHidden
        formControlName="hidden"
      />
      <fmc-text-field fieldId="text-email" label="‹Email›" type="email" formControlName="email" />
      <fmc-text-field fieldId="text-min" label="‹Short text›" formControlName="min" />
      <fmc-text-field fieldId="text-max" label="‹Long text›" formControlName="max" />
      <fmc-text-field
        fieldId="text-server"
        label="‹Server›"
        error="‹Already used›"
        formControlName="server"
      />
      <fmc-text-field fieldId="text-read" label="‹Read only›" readonly formControlName="read" />
      <fmc-text-field fieldId="text-off" label="‹Disabled›" formControlName="off" />
    </form>
  `,
})
class TextHost {
  readonly form = new FormGroup({
    plain: new FormControl('', Validators.required),
    hidden: new FormControl(''),
    email: new FormControl('nope', Validators.email),
    min: new FormControl('a', Validators.minLength(3)),
    max: new FormControl('abcdef', Validators.maxLength(3)),
    server: new FormControl(''),
    read: new FormControl('‹saved›'),
    off: new FormControl({ value: '‹off›', disabled: true }),
  });
}

@Component({
  imports: [ReactiveFormsModule, FmcTextareaField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-textarea-field
        fieldId="area-plain"
        label="‹Notes›"
        help="‹Short help›"
        tooltip="‹A longer explanation›"
        placeholder="‹Example›"
        [maxlength]="200"
        required
        formControlName="plain"
      />
      <fmc-textarea-field fieldId="area-read" label="‹Read only›" readonly formControlName="read" />
    </form>
  `,
})
class TextareaHost {
  readonly form = new FormGroup({
    plain: new FormControl('', Validators.required),
    read: new FormControl('‹saved›'),
  });
}

@Component({
  imports: [ReactiveFormsModule, FmcNumberField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-number-field
        fieldId="n-req"
        label="‹Quantity›"
        placeholder="‹0›"
        required
        formControlName="req"
      />
      <fmc-number-field fieldId="n-min" label="‹Minimum›" [min]="1" formControlName="min" />
      <fmc-number-field fieldId="n-max" label="‹Maximum›" [max]="9" formControlName="max" />
      <fmc-number-field fieldId="n-half" label="‹Half written›" formControlName="half" />
    </form>
  `,
})
class NumberHost {
  readonly form = new FormGroup({
    req: new FormControl<number | null>(null, Validators.required),
    min: new FormControl<number | null>(0, Validators.min(1)),
    max: new FormControl<number | null>(12, Validators.max(9)),
    half: new FormControl<number | null>(null),
  });
}

@Component({
  imports: [ReactiveFormsModule, FmcAmountField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-amount-field
        fieldId="a-req"
        label="‹Price›"
        placeholder="‹0.00›"
        help="‹Short help›"
        suffix="‹€›"
        required
        formControlName="req"
      />
      <fmc-amount-field fieldId="a-min" label="‹Minimum›" [min]="1" formControlName="min" />
      <fmc-amount-field fieldId="a-max" label="‹Maximum›" [max]="9" formControlName="max" />
      <fmc-amount-field fieldId="a-bad" label="‹Amount›" formControlName="bad" />
    </form>
  `,
})
class AmountHost {
  readonly form = new FormGroup({
    req: new FormControl<number | null>(null, Validators.required),
    min: new FormControl<number | null>(0),
    max: new FormControl<number | null>(12),
    bad: new FormControl<number | null>(null),
  });
}

@Component({
  imports: [ReactiveFormsModule, FmcDateField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-date-field fieldId="d-req" label="‹Day›" required formControlName="req" />
      <fmc-date-field
        fieldId="d-min"
        label="‹Too early›"
        min="2026-01-01"
        max="2026-12-31"
        formControlName="early"
      />
      <fmc-date-field
        fieldId="d-max"
        label="‹Too late›"
        min="2026-01-01"
        max="2026-12-31"
        formControlName="late"
      />
      <fmc-date-field fieldId="d-half" label="‹Half written›" formControlName="half" />
      <fmc-date-field fieldId="d-time" label="‹At›" withTime formControlName="time" />
      <fmc-date-field
        fieldId="d-year"
        label="‹Year›"
        mode="year"
        [min]="2020"
        [max]="2030"
        formControlName="year"
      />
      <fmc-date-field fieldId="d-month" label="‹Month›" mode="month" formControlName="month" />
      <fmc-date-field fieldId="d-ym" label="‹Period›" mode="year-month" formControlName="ym" />
      <fmc-date-field
        fieldId="d-ymreq"
        label="‹Required period›"
        mode="year-month"
        required
        formControlName="ymreq"
      />
      <fmc-date-field
        fieldId="d-ymval"
        label="‹Chosen period›"
        mode="year-month"
        formControlName="ymval"
      />
    </form>
  `,
})
class DateHost {
  readonly form = new FormGroup({
    req: new FormControl<string | null>(null, Validators.required),
    early: new FormControl<string | null>('2025-12-31'),
    late: new FormControl<string | null>('2027-01-01'),
    half: new FormControl<string | null>(null),
    time: new FormControl<string | null>(null),
    year: new FormControl<number | null>(null),
    month: new FormControl<number | null>(null),
    ym: new FormControl<string | null>(null),
    ymreq: new FormControl<string | null>(null, Validators.required),
    ymval: new FormControl<string | null>('2026-03'),
  });
}

@Component({
  imports: [ReactiveFormsModule, FmcDateRangeField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-date-range-field
        fieldId="r-req"
        label="‹Stay›"
        help="‹Short help›"
        tooltip="‹A longer explanation›"
        required
        formControlName="req"
      />
      <fmc-date-range-field fieldId="r-wrong" label="‹Backwards›" formControlName="wrong" />
    </form>
  `,
})
class DateRangeHost {
  readonly form = new FormGroup({
    req: new FormControl<FmcDateRange | null>(null),
    wrong: new FormControl<FmcDateRange | null>({ from: '2026-03-20', to: '2026-03-05' }),
  });
}

@Component({
  imports: [ReactiveFormsModule, FmcTimeField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-time-field fieldId="t-req" label="‹Opens›" required formControlName="req" />
      <fmc-time-field fieldId="t-half" label="‹Half written›" formControlName="half" />
    </form>
  `,
})
class TimeHost {
  readonly form = new FormGroup({
    req: new FormControl<string | null>(null, Validators.required),
    half: new FormControl<string | null>(null),
  });
}

const ONE_TWO: FmcOption<number>[] = [
  { value: 1, label: '‹One›' },
  { value: 2, label: '‹Two›' },
];

@Component({
  imports: [ReactiveFormsModule, FmcSelectField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-select-field
        fieldId="s-plain"
        label="‹Kind›"
        [options]="options"
        required
        formControlName="plain"
      />
      <fmc-select-field
        fieldId="s-default"
        label="‹Default, not chosen›"
        [options]="options"
        [defaultValue]="1"
        formControlName="notChosen"
      />
      <fmc-select-field
        fieldId="s-chosen"
        label="‹Default, chosen›"
        [options]="options"
        [defaultValue]="1"
        formControlName="chosen"
      />
      <fmc-select-field
        fieldId="s-nonempty"
        label="‹Always a value›"
        [options]="options"
        [allowEmpty]="false"
        formControlName="always"
      />
      <fmc-select-field
        fieldId="s-label"
        label="‹Own empty label›"
        [options]="options"
        emptyLabel="‹Pick one›"
        formControlName="own"
      />
      <fmc-select-field
        fieldId="s-read"
        label="‹Read only›"
        [options]="options"
        readonly
        formControlName="read"
      />
    </form>
  `,
})
class SelectHost {
  protected readonly options = ONE_TWO;
  readonly form = new FormGroup({
    plain: new FormControl<number | null>(null, Validators.required),
    notChosen: new FormControl<number | null>(null),
    chosen: new FormControl<number | null>(1),
    always: new FormControl<number | null>(2),
    own: new FormControl<number | null>(null),
    read: new FormControl<number | null>(2),
  });
}

@Component({
  imports: [ReactiveFormsModule, FmcCheckboxField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-checkbox-field
        fieldId="c-req"
        label="‹I agree›"
        help="‹Short help›"
        tooltip="‹A longer explanation›"
        required
        formControlName="req"
      />
      <fmc-checkbox-field fieldId="c-read" label="‹Read only›" readonly formControlName="read" />
    </form>
  `,
})
class CheckboxHost {
  readonly form = new FormGroup({
    req: new FormControl(false, Validators.requiredTrue),
    read: new FormControl(true),
  });
}

const GROUPED: FmcGroupOption<number>[] = [
  { value: 1, label: '‹A›', group: '‹Group one›' },
  { value: 2, label: '‹B›', group: '‹Group one›' },
  { value: 3, label: '‹C›', group: '‹Group two›' },
  { value: 4, label: '‹D›' },
];

@Component({
  imports: [ReactiveFormsModule, FmcCheckboxGroupField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-checkbox-group-field
        fieldId="g-groups"
        label="‹Tags›"
        tooltip="‹A longer explanation›"
        [options]="grouped"
        formControlName="groups"
      />
      <fmc-checkbox-group-field
        fieldId="g-empty"
        label="‹No options›"
        [options]="[]"
        formControlName="empty"
      />
      <fmc-checkbox-group-field
        fieldId="g-req"
        label="‹At least one›"
        [options]="grouped"
        required
        formControlName="req"
      />
    </form>
  `,
})
class CheckboxGroupHost {
  protected readonly grouped = GROUPED;
  readonly form = new FormGroup({
    groups: new FormControl<number[]>([1, 2]),
    empty: new FormControl<number[]>([]),
    req: new FormControl<number[]>([], Validators.required),
  });
}

@Component({
  imports: [ReactiveFormsModule, FmcPasswordField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-password-field
        fieldId="p-plain"
        label="‹Password›"
        placeholder="‹Secret›"
        formControlName="plain"
      />
    </form>
  `,
})
class PasswordHost {
  readonly form = new FormGroup({ plain: new FormControl('') });
}

@Component({
  imports: [FmcFieldGroup],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<fmc-field-group label="‹Group›"><p>‹Inside›</p></fmc-field-group>`,
})
class GroupHost {}

@Component({
  imports: [ReactiveFormsModule, FmcFileField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-file-field
        fieldId="f-doc"
        label="‹Document›"
        help="‹PDF only›"
        tooltip="‹A longer explanation›"
        accept="application/pdf"
        [maxSize]="1024"
        limitText="‹At most 1 KB›"
        formControlName="doc"
      />
      <fmc-file-field
        fieldId="f-photo"
        label="‹Photo›"
        image
        accept="image/*"
        currentUrl="/media/me.jpg"
        clearable
        formControlName="photo"
      />
      <fmc-file-field fieldId="f-scan" label="‹Scan›" image readonly formControlName="scan" />
      <fmc-file-field fieldId="f-req" label="‹Required file›" required formControlName="req" />
    </form>
  `,
})
class FileHost {
  readonly form = new FormGroup({
    doc: new FormControl<File | null>(null),
    photo: new FormControl<File | '' | null>(null),
    scan: new FormControl<File | null>(null),
    req: new FormControl<File | null>(null, Validators.required),
  });
}

const CITIES: FmcOption<number>[] = [
  { value: 1, label: '‹Roma›' },
  { value: 2, label: '‹Rovigo›' },
  { value: 3, label: '‹Torino›' },
  { value: 4, label: '‹Trieste›' },
  { value: 5, label: '‹Parma›' },
];

const ROMA: FmcAddressSuggestion = {
  label: '‹Via Roma 10, 20100 Milano›',
  street: '‹Via Roma›',
  street_number: '10',
  city: '‹Milano›',
  postal_code: '20100',
  province_name: '‹Milano›',
};

type Suggest = (query: string) => Observable<readonly FmcAddressSuggestion[]>;

@Component({
  imports: [ReactiveFormsModule, FmcAutocompleteField, FmcAddressField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-autocomplete-field
        fieldId="ac"
        label="‹City›"
        placeholder="‹Search›"
        [options]="cities"
        [maxRows]="2"
        formControlName="city"
      />
      <fmc-autocomplete-field
        fieldId="ac-req"
        label="‹Required city›"
        [options]="cities"
        required
        formControlName="req"
      />
      <fmc-address-field
        fieldId="ad-hit"
        label="‹With results›"
        [suggest]="hit"
        formControlName="hit"
      />
      <fmc-address-field
        fieldId="ad-none"
        label="‹Without results›"
        [suggest]="none"
        formControlName="none"
      />
      <fmc-address-field
        fieldId="ad-down"
        label="‹Not available›"
        [suggest]="down"
        formControlName="down"
      />
      <fmc-address-field
        fieldId="ad-wait"
        label="‹Searching›"
        [suggest]="wait"
        formControlName="wait"
      />
    </form>
  `,
})
class SearchHost {
  protected readonly cities = CITIES;
  protected readonly hit: Suggest = () => of([ROMA]);
  protected readonly none: Suggest = () => of([]);
  protected readonly down: Suggest = () => throwError(() => new Error('down'));
  protected readonly wait: Suggest = () => NEVER;
  readonly form = new FormGroup({
    city: new FormControl<number | null>(null),
    req: new FormControl<number | null>(null, Validators.required),
    hit: new FormControl<string | null>(null),
    none: new FormControl<string | null>(null),
    down: new FormControl<string | null>(null),
    wait: new FormControl<string | null>(null),
  });
}

const textField: Scenario = {
  component: 'FmcTextField',
  async run(ctx) {
    const fixture = await ctx.mount(TextHost);
    await ctx.check('untouched: help, tooltip, placeholder, hidden label, read only, disabled');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: required, email, minimum and maximum length, error of the server');
  },
};

const textareaField: Scenario = {
  component: 'FmcTextareaField',
  async run(ctx) {
    const fixture = await ctx.mount(TextareaHost);
    await ctx.check('untouched: help, tooltip, placeholder, counter, read only');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: required');
  },
};

const numberField: Scenario = {
  component: 'FmcNumberField',
  async run(ctx) {
    const fixture = await ctx.mount(NumberHost);
    await ctx.check('untouched');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: required, minimum, maximum');
    halfWritten(must<HTMLInputElement>(fixture.nativeElement, '#n-half'));
    await ctx.check('a number written by halves');
  },
};

const amountField: Scenario = {
  component: 'FmcAmountField',
  async run(ctx) {
    const fixture = await ctx.mount(AmountHost);
    await ctx.check('untouched: placeholder, help, suffix');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: required, minimum, maximum');
    const bad = must<HTMLInputElement>(fixture.nativeElement, '#a-bad');
    typeInto(bad, '12a');
    await ctx.check('a text that is not a number');
    // The locale of the scenarios is Italian: three digits after the comma
    typeInto(bad, '1,234');
    await ctx.check('too many decimals');
    typeInto(bad, '1234567890123456');
    await ctx.check('too many digits');
  },
};

const dateField: Scenario = {
  component: 'FmcDateField',
  manualDeferBlocks: true,
  async run(ctx) {
    const fixture = await ctx.mount(DateHost);
    const root = fixture.nativeElement as HTMLElement;
    await ctx.check('untouched: date, date and time, year, month, year and month');
    const half = must<HTMLInputElement>(root, '#d-half');
    const time = must<HTMLInputElement>(root, '#d-time');
    typeInto(half, '12/');
    // No locale in the tests: the American order
    typeInto(time, '3/5/2026');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check(
      'touched: required, before the minimum, after the maximum, incomplete, no time yet',
    );
    typeInto(half, '1/2/26');
    typeInto(time, '3/5/2026 25:00');
    await ctx.check('a year with two digits, a time that does not exist');
    typeInto(half, '31/02/2026');
    await ctx.check('a date that does not exist');

    // The panels are loaded the first time they open
    const open = async (id: string) => {
      must<HTMLButtonElement>(root, `#${id} + .fmc-date-button`).click();
      await ctx.settle();
      const [panel] = await fixture.getDeferBlocks();
      await panel.render(DeferBlockState.Complete);
      return panel;
    };
    const calendar = await open('d-min');
    await ctx.check('the open calendar: title, buttons, names of the days');
    await calendar.render(DeferBlockState.Error);
    await ctx.check('the calendar could not be loaded');
    must<HTMLButtonElement>(root, '#d-min + .fmc-date-button').click();
    await ctx.settle();

    await open('d-ymval');
    await ctx.check('the months: year, names of the months, buttons');
    must<HTMLButtonElement>(root, '#d-ymval + .fmc-date-button').click();
    await ctx.settle();

    await open('d-time');
    await ctx.check('the calendar with hours, minutes and «Done»');
  },
};

const dateRangeField: Scenario = {
  component: 'FmcDateRangeField',
  async run(ctx) {
    const fixture = await ctx.mount(DateRangeHost);
    await ctx.check('untouched: names of the group and of the two ends, help and tooltip');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: both ends required; the start after the end');
  },
};

const timeField: Scenario = {
  component: 'FmcTimeField',
  async run(ctx) {
    const fixture = await ctx.mount(TimeHost);
    await ctx.check('untouched');
    halfWritten(must<HTMLInputElement>(fixture.nativeElement, '#t-half'));
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: required, incomplete');
  },
};

const selectField: Scenario = {
  component: 'FmcSelectField',
  async run(ctx) {
    const fixture = await ctx.mount(SelectHost);
    await ctx.check('untouched: placeholder, default, clear option, own empty label, read only');
    const root = fixture.nativeElement as HTMLElement;
    must<HTMLButtonElement>(root, '#s-chosen').click();
    await ctx.check('open list: chosen default, with the clear option');
    must<HTMLButtonElement>(root, '#s-label').click();
    await ctx.check('open list: own empty label');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: required');
  },
};

const checkboxField: Scenario = {
  component: 'FmcCheckboxField',
  async run(ctx) {
    const fixture = await ctx.mount(CheckboxHost);
    await ctx.check('untouched');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: must be checked');
  },
};

const checkboxGroupField: Scenario = {
  component: 'FmcCheckboxGroupField',
  async run(ctx) {
    const fixture = await ctx.mount(CheckboxGroupHost);
    await ctx.check('untouched: sections, select all, deselect all, no options');
    fixture.componentInstance.form.markAllAsTouched();
    await ctx.check('touched: at least one');
  },
};

const passwordField: Scenario = {
  component: 'FmcPasswordField',
  async run(ctx) {
    const fixture = await ctx.mount(PasswordHost);
    await ctx.check('hidden password');
    must<HTMLButtonElement>(fixture.nativeElement, '.fmc-input-addon').click();
    await ctx.check('shown password');
  },
};

const fieldGroup: Scenario = {
  component: 'FmcFieldGroup',
  async run(ctx) {
    await ctx.mount(GroupHost);
    await ctx.check('group with a title');
  },
};

const fileField: Scenario = {
  component: 'FmcFileField',
  async run(ctx) {
    // jsdom creates no object URLs for previews
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    URL.createObjectURL = (blob: Blob | MediaSource) => `blob:${(blob as File).name}`;
    URL.revokeObjectURL = () => undefined;
    try {
      const fixture = await ctx.mount(FileHost);
      const root = fixture.nativeElement as HTMLElement;
      const input = (id: string) => must<HTMLInputElement>(root, `#${id}`);
      await ctx.check('untouched: choose file, saved image, remove, limit, read only');

      chooseFiles(input('f-doc'), new File(['x'], '‹photo.png›', { type: 'image/png' }));
      await ctx.check('a file of the wrong type');
      chooseFiles(
        input('f-doc'),
        new File(['x'.repeat(2048)], '‹big.pdf›', { type: 'application/pdf' }),
      );
      await ctx.check('a file that is too large');
      chooseFiles(input('f-doc'), new File(['%PDF'], '‹offer.pdf›', { type: 'application/pdf' }));
      await ctx.check('a document chosen: its name and size');

      chooseFiles(input('f-photo'), new File(['a'], '‹new.heic›', { type: 'image/heic' }));
      await ctx.check('an image chosen, with its preview');
      must(root, '#f-photo')
        .closest('fmc-file-field')
        ?.querySelector('img')
        ?.dispatchEvent(new Event('error'));
      await ctx.check('an image the browser cannot draw');

      fixture.componentInstance.form.controls.photo.reset(null);
      await ctx.settle();
      must<HTMLButtonElement>(root, '.fmc-file-remove').click();
      await ctx.check('the saved file is marked to be removed');
      must<HTMLButtonElement>(root, '.fmc-file-remove').click();
      await ctx.check('the removal is cancelled');

      fixture.componentInstance.form.markAllAsTouched();
      await ctx.check('touched: a file is required');
    } finally {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
    }
  },
};

const autocompleteField: Scenario = {
  component: 'FmcAutocompleteField',
  async run(ctx) {
    const fixture = await ctx.mount(SearchHost);
    const root = fixture.nativeElement as HTMLElement;
    const city = must<HTMLInputElement>(root, '#ac');
    await ctx.check('closed');
    typeInto(city, 'r');
    await ctx.check('open, with more results than rows');
    typeInto(city, 'zzz');
    await ctx.check('open, no results');
    city.dispatchEvent(new Event('blur'));
    fixture.componentInstance.form.controls.req.markAsTouched();
    await ctx.check('left with a text that is not an option; a required field');
  },
};

const addressField: Scenario = {
  component: 'FmcAddressField',
  async run(ctx) {
    const fixture = await ctx.mount(SearchHost);
    const root = fixture.nativeElement as HTMLElement;
    for (const id of ['ad-hit', 'ad-none', 'ad-down', 'ad-wait']) {
      typeInto(must<HTMLInputElement>(root, `#${id}`), '‹via›');
    }
    // The field waits for a pause after the last key before asking for suggestions
    await ctx.check('searching');
    await ctx.wait(300);
    await ctx.check('results, no results, service not available, still searching');
  },
};

export const formScenarios: readonly Scenario[] = [
  textField,
  textareaField,
  numberField,
  amountField,
  dateField,
  dateRangeField,
  timeField,
  selectField,
  checkboxField,
  checkboxGroupField,
  passwordField,
  fieldGroup,
  fileField,
  autocompleteField,
  addressField,
];

/** Components the fields mount by themselves: class name to the scenario that shows it. */
export const formCoveredBy: Readonly<Record<string, string>> = {
  FmcFieldFrame: 'FmcTextField',
  FmcFieldMessages: 'FmcTextField',
  FmcFieldTip: 'FmcTextField',
  FmcCalendar: 'FmcDateField',
  FmcMonthGrid: 'FmcDateField',
  FmcTimeSpinners: 'FmcDateField',
  FmcComboboxPopup: 'FmcAutocompleteField',
};
