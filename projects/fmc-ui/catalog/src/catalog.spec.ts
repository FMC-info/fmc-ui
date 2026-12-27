import { TestBed } from '@angular/core/testing';
import { FMC_CHART_LOADER } from '@fmc/ui/dashboard';
import { FMC_ADDRESS_DEBOUNCE_MS } from '@fmc/ui/form';
import { FmcCrudApi } from '@fmc/ui/http';
import { optionLabels } from '@fmc/ui/testing';
import { FmcCatalog } from './catalog';
import { FmcCatalogCrudApi } from './catalog-data';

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
// A render of the whole catalog: 1 s alone, up to 8 s while the full suite loads the CPU
const HEAVY_MS = 20_000;

// Il catalogo deve mostrare ogni tipo di campo in ogni stato (S11): se un componente nuovo o uno
// stato manca, chi guarda design/preview/ non lo vede.
describe('@fmc/ui/catalog', () => {
  const mount = async () => {
    TestBed.configureTestingModule({ providers });
    const fixture = TestBed.createComponent(FmcCatalog);
    // ngModel applica valore e disabilitato in un microtask: un secondo giro li disegna
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };
  const render = async () => (await mount()).nativeElement as HTMLElement;
  // Dopo un gesto (clic, tasto) la pagina si ridisegna e le richieste finte rispondono
  const settle = async (fixture: Awaited<ReturnType<typeof mount>>) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  afterEach(() => vi.restoreAllMocks());

  it(
    'shows the joined buttons and the period picker in its states, with no panel open',
    async () => {
      const page = await render();
      const host = page.querySelector('[aria-labelledby="fmc-catalog-period"]')!;
      expect(host.querySelectorAll('fmc-period-picker')).toHaveLength(4);
      expect(host.querySelector('.fmc-segmented-item.fmc-disabled-reason')).not.toBeNull();
      expect(host.querySelectorAll('.fmc-period-move')).toHaveLength(3);
      expect(host.querySelector('[role="dialog"]')).toBeNull();
    },
    HEAVY_MS,
  );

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

  it(
    'shows each field type in the six states',
    async () => {
      const page = await render();
      // Solo la sezione dei sei stati: i casi nuovi hanno la loro sezione e il loro test
      const host = page.querySelector('[aria-labelledby="fmc-catalog-fields"]')!;
      expect(page.querySelector('fmc-form-dialog fmc-text-field')).not.toBeNull();
      const counts: Record<string, number> = {
        'fmc-text-field': 3 * 6, // testo, email, telefono
        'fmc-password-field': 6,
        'fmc-number-field': 6,
        'fmc-amount-field': 6,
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
    },
    HEAVY_MS,
  );

  it(
    'renders the states for real: error, disabled and read-only controls',
    async () => {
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
    },
    HEAVY_MS,
  );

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
      // Amounts
      'Enter a value of at most 1,000.00.',
      'Use at most 2 decimal places.',
      'Enter a valid number.',
    ]) {
      expect(text, message).toContain(message);
    }
    const amounts = [...host.querySelectorAll<HTMLInputElement>('input.fmc-amount-input')];
    expect(amounts.map((input) => input.value)).toEqual([
      '1,234,567.50',
      '0.00',
      '12.50',
      '1,500',
      '1,234.50',
      '14.884',
      '12,34,5',
    ]);
    // The date modes `year` and `month` draw a select of their own inside the date field
    const selects = [...host.querySelectorAll('fmc-select-field')].filter(
      (select) => !select.closest('fmc-date-field'),
    );
    // The last one is the long option, checked on its own
    const [noDefault, optional, required] = selects.slice(-4, -1).map(optionLabels);
    expect(noDefault[0]).toBe('Select…');
    expect(optional).toEqual(['Second choice', 'First choice', 'Third choice', '—']);
    expect(required).toEqual(['Second choice', 'First choice', 'Third choice']);
    expect(optionLabels(selects.at(-1)!).at(-1)).toContain('with the air handling units');
    // Year and month in one field, with its value written
    const month = host.querySelector<HTMLInputElement>(
      'fmc-date-field[mode="year-month"] input.fmc-date-input',
    )!;
    expect(month.value).toContain('2026');
    expect(host.querySelectorAll('fmc-date-field select')).toHaveLength(0);
    // The ranges, with the errors of the group
    expect(host.querySelectorAll('fmc-date-range-field')).toHaveLength(8);
    for (const message of [
      'The start is after the end.',
      'Enter both dates.',
      'Add the time, as hh:mm.',
    ]) {
      expect(host.textContent, message).toContain(message);
    }
    // A select and a date field inside a window
    expect(page.querySelector('fmc-form-dialog fmc-select-field')).not.toBeNull();
    expect(page.querySelector('fmc-form-dialog fmc-date-field')).not.toBeNull();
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

  describe('data table', () => {
    const section = async () =>
      (await render()).querySelector<HTMLElement>('[aria-labelledby="fmc-catalog-data-table"]')!;
    const heading = (host: HTMLElement, text: string) =>
      [...host.querySelectorAll('h3')].find((h) => h.textContent!.trim().startsWith(text))!;
    // La prima tabella dopo il titolo (anche dentro un contenitore): quella di quel caso
    const tableAfter = (host: HTMLElement, text: string): HTMLElement => {
      let node = heading(host, text).nextElementSibling;
      while (node) {
        const table = node.matches('fmc-data-table') ? node : node.querySelector('fmc-data-table');
        if (table) return table as HTMLElement;
        node = node.nextElementSibling;
      }
      throw new Error(`No table after "${text}"`);
    };

    it('shows the cell of every column type', async () => {
      const host = await section();
      const text = host.textContent!;
      // Testo, sub, mono, a capo, valore vuoto, aiuto dell'intestazione e numero con suffisso
      expect(host.querySelectorAll('.fmc-cell-mono').length).toBeGreaterThan(0);
      expect(text).toContain('No notes');
      // «Hours» e «Amount» hanno l'aiuto nell'intestazione (la tabella si ripete nel contenitore stretto)
      expect(tableAfter(host, 'Text, numbers').querySelectorAll('.fmc-table-help')).toHaveLength(2);
      expect(text).toContain('12.5 h');
      // Importo, data, data e ora, mese: nella lingua della pagina, con i formati del pacchetto
      expect(text).toContain('€1,250.00');
      expect(text).toContain('14/03/2026');
      expect(text).toContain('14/03/2026 09:30');
      expect(text).toContain('Mar 2026');
      // Vero/falso, stato, pallino (con il testo per i lettori di schermo) e icona
      expect(host.querySelectorAll('.fmc-badge-success').length).toBeGreaterThan(0);
      expect(host.querySelectorAll('.fmc-badge-warning').length).toBeGreaterThan(0);
      expect(host.querySelector('.fmc-badge-note')!.textContent).toContain('Letter outdated');
      expect(host.querySelectorAll('.fmc-dot-error + .sr-only')[0].textContent).toBe('Blocked');
      expect(host.querySelector('i.fmc-cell-icon.bi-check-circle')).not.toBeNull();
      // Immagine (e il segnaposto senza immagine), link, scaricamento, più documenti e elenco
      expect(host.querySelectorAll('img.fmc-thumb').length).toBe(3);
      expect(host.querySelectorAll('.fmc-thumb-empty').length).toBe(2);
      expect(host.querySelector('a.link[href="https://www.example.com/alpha"]')).not.toBeNull();
      expect(host.querySelectorAll('.fmc-cell-download').length).toBeGreaterThanOrEqual(6);
      expect(text).toContain('Quote 2026');
      expect(text).toContain('Key holder');
    });

    it('shows the row actions: disabled with the reason, reason as text, hidden', async () => {
      const host = await section();
      const table = tableAfter(host, 'Row actions');
      expect(table.querySelectorAll('button[aria-label="Edit"]')).toHaveLength(5);
      expect(table.querySelectorAll('button[aria-label="Delete"]')).toHaveLength(5);
      // Motivo nel suggerimento (UI65): contenitore raggiungibile con il Tab, pulsante spento
      const tip = table.querySelector<HTMLElement>('.tooltip.fmc-disabled-reason')!;
      expect(tip.getAttribute('data-tip')).toBe('Already suspended.');
      expect(tip.getAttribute('tabindex')).toBe('0');
      expect(tip.querySelector('button')!.disabled).toBe(true);
      // Motivo come testo visibile, collegato al pulsante
      const visible = table.querySelector<HTMLElement>('span:not(.tooltip).fmc-disabled-reason')!;
      expect(visible.textContent).toBe('Nothing to invoice.');
      expect(
        table.querySelector(`[aria-describedby="${visible.id}"]`)?.getAttribute('aria-label'),
      ).toBe('Create the invoice');
      // Azione nascosta per i clienti attivi: solo 3 dei 5 hanno «Archive»
      expect(table.querySelectorAll('button[aria-label="Archive"]')).toHaveLength(3);
      expect(table.querySelectorAll('button[aria-label="Send a reminder"]')).toHaveLength(5);
    });

    it('opens one row at a time, or several, and only where there is a detail', async () => {
      const fixture = await mount();
      const host = fixture.nativeElement.querySelector(
        '[aria-labelledby="fmc-catalog-data-table"]',
      ) as HTMLElement;
      for (const [title, multiple] of [
        ['Expandable rows, one open', false],
        ['Expandable rows, several', true],
      ] as const) {
        const table = tableAfter(host, title);
        // Nessun dettaglio per chi non ha note (Gamma, Epsilon)
        const buttons = table.querySelectorAll<HTMLButtonElement>('button.fmc-expander');
        expect(buttons).toHaveLength(3);
        buttons[0].click();
        await settle(fixture);
        buttons[1].click();
        await settle(fixture);
        const open = [...table.querySelectorAll('button.fmc-expander')].filter(
          (b) => b.getAttribute('aria-expanded') === 'true',
        );
        expect(open.length).toBe(multiple ? 2 : 1);
        expect(table.querySelectorAll('tr.fmc-detail-row')).toHaveLength(open.length);
      }
    });

    it('chooses rows, leaving out the closed customer', async () => {
      const fixture = await mount();
      const host = fixture.nativeElement.querySelector(
        '[aria-labelledby="fmc-catalog-data-table"]',
      ) as HTMLElement;
      const table = tableAfter(host, 'Selection');
      expect(table.querySelectorAll('tbody input[type="checkbox"]')).toHaveLength(4);
      table.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!.click();
      await settle(fixture);
      expect(host.textContent).toContain('Chosen rows: 4');
    });

    it('shows loading, empty, own cells, struck row and the three sort states', async () => {
      const host = await section();
      const loading = tableAfter(host, 'Loading');
      expect(loading.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(loading.textContent).toContain('Loading');
      expect(tableAfter(host, 'Empty table').textContent).toContain('No customers match');
      const custom = tableAfter(host, 'Own cell');
      expect(custom.querySelectorAll('td.fmc-table-leading')).toHaveLength(5);
      expect(custom.textContent).toContain('code: suspended');
      expect(custom.querySelectorAll('tr.fmc-catalog-struck')).toHaveLength(1);
      const sorts = [...host.querySelectorAll('th[aria-sort]')].map((th) =>
        th.getAttribute('aria-sort'),
      );
      expect(sorts).toEqual(['ascending', 'descending', 'none']);
    });

    it('shows the table in a narrow container and as cards', async () => {
      const host = await section();
      expect(host.querySelector('.fmc-catalog-phone fmc-data-table')).not.toBeNull();
      expect(host.querySelector('.fmc-catalog-phone table.fmc-table-cards')).toBeNull();
      expect(host.querySelectorAll('table.fmc-table-cards')).toHaveLength(1);
    });
  });

  it('shows the grid with a checkbox and repeated amounts, and the fields in error', async () => {
    const page = await render();
    const host = page.querySelector('[aria-labelledby="fmc-catalog-grid"]')!;
    const grids = [...host.querySelectorAll('.fmc-grid')];
    // Fields with a checkbox, two repeated rows aligned to them, and the fields in error
    expect(grids).toHaveLength(4);
    expect(grids[0].querySelector('.fmc-col-check fmc-checkbox-field')).not.toBeNull();
    for (const row of [grids[1], grids[2]]) {
      expect(row.querySelector('.fmc-col-amount fmc-amount-field')).not.toBeNull();
      expect(row.querySelector('.fmc-col.fmc-col-action > button[aria-label]')).not.toBeNull();
    }
    const frames = grids[3].querySelectorAll('.fmc-field-invalid');
    expect(frames).toHaveLength(6);
  });

  it('shows the autocomplete and address fields in their states', async () => {
    const page = await render();
    const host = page.querySelector('[aria-labelledby="fmc-catalog-search"]')!;
    const autocomplete = [...host.querySelectorAll('fmc-autocomplete-field')];
    // Nove stati, più il campo nel contenitore stretto
    expect(autocomplete).toHaveLength(10);
    const input = (i: number) => autocomplete[i].querySelector<HTMLInputElement>('input')!;
    expect(input(0).value).toBe('');
    expect(input(1).value).toBe('Studio Verdi');
    expect(input(2).required).toBe(true);
    expect(autocomplete[3].textContent).toContain('Choose an option.');
    expect(autocomplete[4].textContent).toContain('This administrator has no contract.');
    expect(input(5).disabled).toBe(true);
    expect(input(6).readOnly).toBe(true);
    expect(input(0).getAttribute('role')).toBe('combobox');
    const address = [...host.querySelectorAll('fmc-address-field')];
    expect(address).toHaveLength(5);
    expect(address[4].querySelector<HTMLInputElement>('input')!.disabled).toBe(false);
    expect(address[3].querySelector<HTMLInputElement>('input')!.disabled).toBe(true);
    expect(host.querySelector('.fmc-catalog-phone fmc-address-field')).not.toBeNull();
  });

  it('shows the autocomplete list with at most the rows of maxRows, and the fake address service', async () => {
    const fixture = await mount();
    const host = fixture.nativeElement.querySelector(
      '[aria-labelledby="fmc-catalog-search"]',
    ) as HTMLElement;
    const many = host.querySelectorAll('fmc-autocomplete-field')[8];
    const text = many.querySelector<HTMLInputElement>('input')!;
    text.value = 'studio';
    text.dispatchEvent(new Event('input'));
    await settle(fixture);
    // Otto studi corrispondono, la lista ne mostra 3 e invita a restringere
    expect(many.querySelectorAll('[role="option"]')).toHaveLength(3);
    expect(many.querySelector('.fmc-combobox-message')!.textContent).toContain('3');
    // L'indirizzo: dopo la pausa dell'ultimo tasto il servizio finto risponde subito
    const address = host.querySelectorAll('fmc-address-field')[0];
    const street = address.querySelector<HTMLInputElement>('input')!;
    street.value = 'Via Rom';
    street.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, FMC_ADDRESS_DEBOUNCE_MS + 50));
    await settle(fixture);
    const options = address.querySelectorAll<HTMLElement>('[role="option"]');
    expect(options).toHaveLength(2);
  });

  it('shows the confirm dialog in its four cases', async () => {
    const page = await render();
    const host = page.querySelector('[aria-labelledby="fmc-catalog-confirm"]')!;
    const dialogs = [...host.querySelectorAll('fmc-confirm-dialog')];
    expect(dialogs).toHaveLength(4);
    // Eliminazione: pulsante rosso e contenuto della pagina sotto il messaggio
    expect(dialogs[0].querySelector('.btn-error')).not.toBeNull();
    expect(dialogs[0].querySelector('dl')!.textContent).toContain('AL-0001');
    // Conferma 409: pulsante primario e l'elenco dei conflitti
    expect(dialogs[1].querySelector('.fmc-confirm-dialog-confirm.btn-primary')).not.toBeNull();
    expect(dialogs[1].querySelectorAll('li')).toHaveLength(2);
    // Attesa: pulsanti spenti e indicatore
    const busy = dialogs[2].querySelectorAll<HTMLButtonElement>('.fmc-confirm-dialog button');
    expect([...busy].filter((b) => b.classList.contains('btn')).every((b) => b.disabled)).toBe(
      true,
    );
    expect(dialogs[2].querySelector('.loading')).not.toBeNull();
    // Errore del server, annunciato
    expect(dialogs[3].querySelector('[role="alert"]')!.textContent).toContain('3 invoices');
  });

  it('shows a record with its rows, and the error of the server on the third one (U33)', async () => {
    const fixture = await mount();
    const host = fixture.nativeElement.querySelector(
      '[aria-labelledby="fmc-catalog-rows"]',
    ) as HTMLElement;
    const rows = () => [...host.querySelectorAll<HTMLElement>('[data-fmc-row]')];
    expect(rows()).toHaveLength(3);
    for (const selector of ['fmc-text-field', 'fmc-amount-field', 'fmc-date-field']) {
      expect(rows()[0].querySelector(selector), selector).not.toBeNull();
    }
    expect(rows()[0].querySelector('fmc-checkbox-field')).not.toBeNull();
    host.querySelector<HTMLButtonElement>('.fmc-meta-submit')!.click();
    await settle(fixture);
    const invalid = [...host.querySelectorAll('[aria-invalid="true"]')];
    expect(invalid).toHaveLength(1);
    expect(rows()[2].contains(invalid[0])).toBe(true);
  });

  it('shows rows drawn by the page, that move and hold their own list (U33)', async () => {
    const fixture = await mount();
    const host = fixture.nativeElement.querySelector(
      '[aria-labelledby="fmc-catalog-own-rows"]',
    ) as HTMLElement;
    const names = () => [...host.querySelectorAll('strong')].map((e) => e.textContent);
    expect(names()).toEqual(['Spring visit', 'Autumn visit']);
    expect(host.querySelectorAll('.fmc-meta-rows .fmc-meta-rows')).toHaveLength(2);
    host.querySelector<HTMLButtonElement>('[aria-label="Move visit 1 down"]')!.click();
    await settle(fixture);
    expect(names()).toEqual(['Autumn visit', 'Spring visit']);
  });

  it('shows the form from metadata with its sections, widths, enableWhen, secret and locked field', async () => {
    const fixture = await mount();
    const host = fixture.nativeElement.querySelector(
      '[aria-labelledby="fmc-catalog-meta-form"]',
    ) as HTMLElement;
    const form = host.querySelector('fmc-meta-form')!;
    // Tre sezioni da form_groups, la nota di sezione e il contenuto proprio della pagina
    const legends = [...form.querySelectorAll('.fmc-field-group-legend')].map((l) =>
      l.textContent!.trim(),
    );
    expect(legends).toEqual(['Identity', 'Address', 'Contacts and billing']);
    expect(form.querySelector('.fmc-meta-note')!.textContent).toContain(
      'also used on the invoices',
    );
    expect(form.querySelector('.fmc-meta-extra')!.textContent).toContain('fmcFormSection');
    // Campi di tipi diversi
    for (const selector of [
      'fmc-text-field',
      'fmc-select-field',
      'fmc-autocomplete-field',
      'fmc-checkbox-group-field',
      'fmc-file-field',
      'fmc-address-field',
      'fmc-checkbox-field',
      'fmc-date-field',
      'fmc-time-field',
      'fmc-number-field',
      'fmc-amount-field',
      'fmc-textarea-field',
      'fmc-password-field',
    ]) {
      expect(form.querySelector(selector), selector).not.toBeNull();
    }
    // Larghezze diverse (colonne su 12)
    const spans = new Set(
      [...form.querySelectorAll<HTMLElement>('.fmc-meta-cell')].map((c) =>
        c.style.getPropertyValue('--fmc-span'),
      ),
    );
    expect(spans).toContain('8');
    expect(spans).toContain('4');
    expect(spans).toContain('12');
    // `enableWhen`: spenta finché l'altra casella non è spuntata; segreto salvato; campo bloccato
    const byLabel = (label: string) =>
      [...form.querySelectorAll<HTMLElement>('label')].find((l) =>
        l.textContent!.trim().startsWith(label),
      )!;
    const control = (label: string) =>
      form.querySelector<HTMLInputElement>(`#${byLabel(label).getAttribute('for')}`)!;
    expect(control('Invoice email').disabled).toBe(true);
    expect(control('Mailbox password').value).toBe('');
    expect(form.textContent).toContain('Saved. Leave empty to keep it.');
    expect(control('Internal code').disabled).toBe(true);
    // Senza `path` il form non fa richieste: «Save» emette il corpo che sarebbe partito
    form.querySelector<HTMLButtonElement>('.fmc-meta-submit')!.click();
    await settle(fixture);
    const body = host.querySelector('.fmc-catalog-body')!.textContent!;
    expect(body).toContain('"name": "Alpha S.r.l."');
    expect(body).toContain('"kind": "company"');
    // Il segreto lasciato vuoto e il campo bloccato non partono
    expect(body).not.toContain('mail_password');
    expect(body).not.toContain('internal_code');
  });

  it('shows the management page four times, from the fake API', async () => {
    const page = await render();
    const host = page.querySelector('[aria-labelledby="fmc-catalog-crud"]')!;
    const pages = [...host.querySelectorAll('fmc-crud-page')];
    expect(pages).toHaveLength(4);
    const names = (i: number) =>
      [...pages[i].querySelectorAll('tbody tr:not(.fmc-table-empty) td strong')].map((e) =>
        e.textContent!.trim(),
      );
    // Con filtri e pagine da 2: due righe, ordinate per nome, e il paginatore
    expect(names(0)).toEqual(['Alpha S.r.l.', 'Beta S.p.A.']);
    expect(pages[0].querySelector('fmc-paginator nav')).not.toBeNull();
    // «Reset» spento, con il motivo (UI65)
    const reset = pages[0].querySelector<HTMLButtonElement>('.fmc-crud-reset-button')!;
    expect(reset.disabled).toBe(true);
    expect(pages[0].querySelector('.fmc-crud-reset')!.getAttribute('data-tip')).toBeTruthy();
    // Filtro di partenza: solo i clienti attivi, e il filtro lo mostra
    expect(names(1)).toEqual(['Alpha S.r.l.', 'Delta & Figli']);
    const status = pages[1].querySelector('.fmc-crud-filters [role="combobox"]');
    expect(status).not.toBeNull();
    expect(status!.textContent!.trim()).toBe('Active');
    // Vuota
    expect(pages[2].querySelector('.fmc-table-empty')!.textContent).toContain(
      'There are no archived customers.',
    );
    // Incorporata: niente titolo né filtri, il filtro lo dà la pagina; resta «New»
    expect(pages[3].querySelector('.fmc-crud-title')).toBeNull();
    expect(pages[3].querySelector('.fmc-crud-filters')).toBeNull();
    expect(pages[3].querySelector('.fmc-crud-new')).not.toBeNull();
    expect(names(3)).toEqual(['Alpha S.r.l.', 'Delta & Figli']);
  });

  it('shows the free search of a list with the placeholder only (U27)', async () => {
    const page = await render();
    const input = page.querySelector<HTMLInputElement>(
      '[aria-labelledby="fmc-catalog-crud"] input[type="search"]',
    )!;
    expect(input.placeholder).toBe('Search by name, city or code');
    expect(input.labels![0].classList).toContain('fmc-field-label-hidden');
  });

  it('shows the users panel with the reasons, and the temporary password once', async () => {
    const fixture = await mount();
    const host = fixture.nativeElement.querySelector(
      '[aria-labelledby="fmc-catalog-users"]',
    ) as HTMLElement;
    const rows = [...host.querySelectorAll<HTMLElement>('tbody tr.fmc-table-row')];
    expect(rows).toHaveLength(4);
    const button = (row: number, label: string) =>
      rows[row].querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    // Own row and the superuser: disabled, with the reason
    expect(button(0, 'Delete').disabled).toBe(true);
    expect(button(1, 'Edit').disabled).toBe(true);
    expect(button(1, 'Edit').closest('.tooltip')!.getAttribute('data-tip')).toContain('superuser');
    button(2, 'Reset password').click();
    await settle(fixture);
    // The reset asks the password of who acts (fmc-django 0.7.2)
    const own = host.querySelector<HTMLInputElement>('.fmc-users-own-password input')!;
    own.value = 'demo';
    own.dispatchEvent(new Event('input', { bubbles: true }));
    await settle(fixture);
    host
      .querySelector<HTMLButtonElement>('fmc-users-page > fmc-confirm-dialog .btn-error')!
      .click();
    await settle(fixture);
    const shown = host.querySelector('fmc-temporary-password [translate="no"]')!.textContent!;
    expect(shown).toContain('Demo');
    host.querySelector<HTMLButtonElement>('fmc-temporary-password .fmc-dialog-close')!.click();
    await settle(fixture);
    expect(host.textContent).not.toContain(shown);
  });

  it('shows the forced password change and the question of the unsaved changes', async () => {
    const fixture = await mount();
    const page = fixture.nativeElement as HTMLElement;
    const auth = page.querySelector('[aria-labelledby="fmc-catalog-auth"]')!;
    expect(auth.querySelectorAll('fmc-forced-password-change fmc-password-field')).toHaveLength(3);
    expect(auth.querySelectorAll('.fmc-checklist-met').length).toBeGreaterThan(0);
    const unsaved = page.querySelector('[aria-labelledby="fmc-catalog-unsaved"]')!;
    const dialog = unsaved.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(false);
    unsaved.querySelector<HTMLButtonElement>('button.btn-outline')!.click();
    await settle(fixture);
    expect(dialog.hasAttribute('open')).toBe(true);
    unsaved.querySelector<HTMLButtonElement>('.fmc-unsaved-stay')!.click();
    await settle(fixture);
    expect(dialog.hasAttribute('open')).toBe(false);
  });

  // Il catalogo monta il form e la pagina di gestione in un'app di sola build, senza `provideHttpClient`:
  // l'accesso alle API è quello finto del catalogo (nel suo `providers`), mai una richiesta vera
  it('gives the form and the page its own fake API, never a request', async () => {
    const fixture = await mount();
    const api = fixture.debugElement.injector.get(FmcCrudApi);
    expect(api).toBeInstanceOf(FmcCatalogCrudApi);
    expect(TestBed.inject(FmcCrudApi)).not.toBeInstanceOf(FmcCatalogCrudApi);
    // Con l'accesso vero ogni richiesta resterebbe in attesa: qui le righe ci sono già
    expect(fixture.nativeElement.querySelector('fmc-crud-page tbody tr')).not.toBeNull();
  });

  it('shows the horizontal chart and the durations', async () => {
    const page = await render();
    const charts = [...page.querySelectorAll('fmc-chart')];
    expect(charts).toHaveLength(3);
    expect(charts[2].querySelector('tbody th')!.textContent).toContain('12 cubic metres');
    // La tabella per i lettori di schermo ha i valori nel formato ore e minuti
    expect(charts[1].textContent).toContain('Hours per customer');
    expect(charts[1].textContent).toContain('12:30');
    const durations = page.querySelector('[aria-labelledby="fmc-catalog-durations"]')!;
    const cells = [...durations.querySelectorAll('td code')].map((c) => c.textContent);
    expect(cells).toContain('formatDuration(90)');
    expect(cells).toContain('01:30');
    expect(cells).toContain('120:30');
    expect(cells).toContain('-03:00');
    expect(cells).toContain('01:45');
    // Da testo a minuti: 90 e un giorno, due ore e tre minuti (il giorno vale 1440)
    expect(cells).toContain('90');
    expect(cells).toContain('1563');
    expect(cells).toContain('null');
  });

  it('shows a button with a tooltip, a floating box and a panel that opens', async () => {
    const fixture = await mount();
    const host = (fixture.nativeElement as HTMLElement).querySelector(
      '[aria-labelledby="fmc-catalog-tooltip"]',
    )!;
    const [save, toggle] = host.querySelectorAll('button');
    expect(save.getAttribute('aria-description')).toBe('Saves the changes and closes the card');
    // The look of the panel is there with no JavaScript too
    expect(host.querySelectorAll('.fmc-floating')).toHaveLength(1);
    expect(host.querySelector('[popover]')).toBeNull();
    toggle.click();
    await settle(fixture);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('.fmc-floating-panel')!.getAttribute('popover')).toBe('manual');
  });

  it('shows the message of each severity and who and when (U10, U40)', async () => {
    const host = await render();
    for (const tone of ['success', 'info', 'warning', 'error']) {
      expect(host.querySelector(`fmc-message .alert-${tone}`), tone).not.toBeNull();
    }
    const stamps = host.querySelectorAll('[aria-labelledby="fmc-catalog-record"] fmc-record-stamp');
    expect(stamps[0].querySelectorAll('p')).toHaveLength(2);
    expect(stamps[1].querySelectorAll('p')).toHaveLength(1);
    // And at the end of the edit of the form from metadata
    expect(
      host.querySelector('[aria-labelledby="fmc-catalog-meta-form"] fmc-record-stamp p'),
    ).not.toBeNull();
  });

  it('shows stat cards with a link beside those without (U42)', async () => {
    const host = await render();
    const cards = Array.from(
      host.querySelectorAll('[aria-labelledby="fmc-catalog-dashboard"] fmc-stat-card'),
    );
    const links = cards.map((card) => card.querySelector('a')?.getAttribute('href') ?? null);
    expect(links.filter((href) => href === null).length).toBeGreaterThan(0);
    expect(links.filter((href) => href?.includes('?')).length).toBe(2);
  });

  it('shows the log page with a row of every kind, and the detail of a deletion and a refusal', async () => {
    const host = (await render()).querySelector<HTMLElement>(
      '[aria-labelledby="fmc-catalog-log"]',
    )!;
    const page = host.querySelector('fmc-logs-page')!;
    const column = (label: string) =>
      [...page.querySelectorAll(`tbody td[data-label="${label}"]`)].map((cell) =>
        cell.textContent!.replace(/\s+/g, ' ').trim(),
      );
    expect(column('Record')).toContain('Delta & Figli (#14)');
    expect(column('Author')).toEqual(expect.arrayContaining(['Anonymous', 'Command: import']));
    // The last row is as fmc-django 0.7.x sends it
    expect(column('Code')).toContain('REGDB01I');
    expect(host.querySelector('.fmc-log-reason')).not.toBeNull();
    expect(host.querySelector('.fmc-log-data')).not.toBeNull();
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
