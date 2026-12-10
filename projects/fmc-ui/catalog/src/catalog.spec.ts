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
    const host = await render();
    const counts: Record<string, number> = {
      'fmc-text-field': 3 * 6 + 1, // testo, email, telefono, più il campo nella finestra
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
    expect(host.textContent).toContain('Messaggio di errore del campo.');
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
