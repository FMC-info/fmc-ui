import { TestBed } from '@angular/core/testing';
import { FMC_CHART_LOADER } from '@fmc/ui/dashboard';
import { FmcCatalog } from './catalog';

// Chart.js finto: jsdom non disegna su canvas
class NoChart {
  update(): void {
    /* niente da disegnare */
  }
  destroy(): void {
    /* niente da togliere */
  }
}
const providers = [{ provide: FMC_CHART_LOADER, useValue: () => Promise.resolve(NoChart) }];

// Il catalogo deve mostrare ogni tipo di campo in ogni stato (S11): se un componente nuovo o uno
// stato manca, chi guarda design/preview/ non lo vede.
describe('@fmc/ui/catalog', () => {
  const render = async () => {
    TestBed.configureTestingModule({ providers });
    const fixture = TestBed.createComponent(FmcCatalog);
    // ngModel applica valore e disabilitato in un microtask: un secondo giro li disegna
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  afterEach(() => vi.restoreAllMocks());

  // Il prerender aspetta che la pagina sia stabile: un valore nuovo a ogni controllo (un array
  // creato di nuovo) fa ripartire ngModel all'infinito e la build del progetto non finisce mai.
  // Nel TestBed il ciclo non si vede, quindi si controlla che ogni valore resti lo stesso oggetto.
  it('gives ngModel the same value object on every check', () => {
    TestBed.configureTestingModule({ providers });
    const catalog = TestBed.createComponent(FmcCatalog).componentInstance;
    for (const { kind } of catalog['kinds']) {
      for (const state of catalog['states']) {
        expect(catalog['value'](kind, state), `${kind} ${state.name}`).toBe(
          catalog['value'](kind, state),
        );
      }
    }
  });

  it('shows each field type in the six states', async () => {
    const page = await render();
    // Solo la sezione dei sei stati: i casi nuovi hanno la loro sezione e il loro test
    const host = page.querySelector('[aria-labelledby="fmc-catalog-fields"]')!;
    expect(page.querySelector('fmc-form-dialog fmc-text-field')).not.toBeNull();
    const counts: Record<string, number> = {
      'fmc-text-field': 3 * 6, // testo, email, telefono
      'fmc-password-field': 6,
      'fmc-number-field': 6,
      'fmc-textarea-field': 6,
      'fmc-date-field': 2 * 6,
      'fmc-time-field': 6,
      'fmc-select-field': 6,
      'fmc-checkbox-field': 6,
      'fmc-checkbox-group-field': 6,
      'fmc-file-field': 2 * 6,
    };
    for (const [selector, count] of Object.entries(counts)) {
      expect(host.querySelectorAll(selector).length, selector).toBe(count);
    }
  });

  it('renders the states for real: error, disabled and read-only controls', async () => {
    const host = await render();
    const text = [...host.querySelectorAll<HTMLInputElement>('fmc-text-field input')];
    const seen = {
      error: text.some((i) => i.getAttribute('aria-invalid') === 'true'),
      disabled: text.some((i) => i.disabled),
      readOnly: text.some((i) => i.readOnly),
      value: text.some((i) => i.value === 'Mario Rossi'),
    };
    expect(seen).toEqual({ error: true, disabled: true, readOnly: true, value: true });
    expect(host.textContent).toContain('Field error message.');
  });

  it('shows the new field cases: tooltip, errors of the field, select, date modes, go to page', async () => {
    const page = await render();
    const host = page.querySelector('[aria-labelledby="fmc-catalog-cases"]')!;
    const text = host.textContent!;
    expect(host.querySelector('.fmc-catalog-tip-open .fmc-field-tip-bubble')).not.toBeNull();
    expect(host.querySelector('fmc-checkbox-field .fmc-field-tip-button')).not.toBeNull();
    for (const message of [
      'This field is required.',
      'Enter a valid email address, like name@example.com.',
      'Enter at least 20 characters.',
      'Enter a value of at most 9.',
      'Enter a date from',
      'Choose an option.',
      'Check this box to continue.',
      'Choose a file.',
      'This type of file is not accepted.',
      'This address is already registered.',
    ]) {
      expect(text, message).toContain(message);
    }
    const selects = [...host.querySelectorAll('fmc-select-field select')].map((s) =>
      [...(s as HTMLSelectElement).options].map((o) => o.textContent!.trim()),
    );
    expect(selects.at(-3)![0]).toBe('Select…');
    expect(selects.at(-2)).toEqual(['Second choice', 'First choice', 'Third choice', '—']);
    expect(selects.at(-1)).toEqual(['Second choice', 'First choice', 'Third choice']);
    expect(host.querySelectorAll('.fmc-date-parts select').length).toBe(2);
    expect(page.querySelector('.fmc-paginator-goto-input')).not.toBeNull();
  });

  it('shows the opening hours field in its eight cases', async () => {
    const page = await render();
    const host = page.querySelector('[aria-labelledby="fmc-catalog-cases"]')!;
    const fields = host.querySelectorAll('fmc-opening-hours-field');
    expect(fields).toHaveLength(8);
    const text = (i: number) => fields[i].textContent!;
    expect(fields[0].querySelectorAll('[aria-checked="true"]')).toHaveLength(0);
    expect(fields[1].querySelectorAll('input[type=time]')).toHaveLength(6);
    expect(text(2)).toContain('Open 24 hours');
    expect(text(3)).toContain('(next day)');
    expect(text(4)).toContain('Opening and closing times must be different.');
    expect(text(4)).toContain('overlaps another interval');
    expect(text(5)).toContain('The second interval is not accepted.');
    expect(text(5)).toContain('This day cannot be saved.');
    expect(
      [...fields[6].querySelectorAll<HTMLButtonElement>('button')].every((b) => b.disabled),
    ).toBe(true);
    expect(fields[7].querySelector('.fmc-hours-list')).not.toBeNull();
  });

  it('shows the help text cases: short, 40, 41, long, tooltip with help, no copy', async () => {
    const page = await render();
    const host = page.querySelector('[aria-labelledby="fmc-catalog-help"]')!;
    const fields = [...host.querySelectorAll('.fmc-catalog-grid fmc-text-field')];
    const under = (i: number) => fields[i].querySelector('.fmc-field-help')?.textContent;
    const dot = (i: number) => fields[i].querySelector('.fmc-field-tip-button');
    expect(under(0)).toBe('At least 20 characters');
    // Il testo di 40 caratteri sta sotto, quello di 41 nel fumetto
    expect(under(1)).toHaveLength(40);
    expect(dot(1)).toBeNull();
    expect(under(2)).toBeUndefined();
    expect(fields[2].querySelector('.fmc-field-tip-bubble')!.textContent).toHaveLength(41);
    expect(dot(3)).not.toBeNull();
    expect(fields[4].querySelector('.fmc-field-tip-bubble')!.textContent).toContain(
      'Only the staff reads this message.\n',
    );
    expect(host.querySelectorAll('fmc-checkbox-field .fmc-field-tip-button')).toHaveLength(1);
    const hours = host.querySelector('fmc-opening-hours-field')!;
    expect(hours.querySelectorAll('input[type=time]').length).toBeGreaterThan(0);
    expect(hours.querySelector('.fmc-hours-copy-trigger')).toBeNull();
  });

  it('shows both tab variants, as navigation and as local tabs, and a narrow example', async () => {
    const page = await render();
    const host = page.querySelector('[aria-labelledby="fmc-catalog-tabs"]')!;
    expect(host.querySelectorAll('nav.tabs-lift').length).toBe(2);
    expect(host.querySelectorAll('nav.tabs-border').length).toBe(2);
    expect(host.querySelectorAll('[role="tablist"].tabs-lift').length).toBe(1);
    expect(host.querySelectorAll('[role="tablist"].tabs-border').length).toBe(1);
    expect(host.querySelectorAll('nav [aria-current="page"]').length).toBe(4);
    expect(host.querySelector('.fmc-catalog-phone nav')).not.toBeNull();
  });

  it('shows buttons, tags, messages, table, dialog, stat cards, chart and log detail', async () => {
    const host = await render();
    for (const selector of [
      '.btn.btn-primary',
      '.badge.badge-success',
      '.alert.alert-error',
      '.fmc-catalog-table table',
      'fmc-form-dialog',
      'fmc-toast .fmc-toast-item',
      'fmc-paginator nav',
      'fmc-stat-card',
      'fmc-chart',
      'fmc-log-detail',
    ]) {
      expect(host.querySelector(selector), selector).not.toBeNull();
    }
  });
});
