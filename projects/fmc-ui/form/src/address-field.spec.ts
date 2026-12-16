import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Observable, Subject, of, throwError } from 'rxjs';
import {
  FMC_ADDRESS_DEBOUNCE_MS,
  FMC_ADDRESS_MIN_LENGTH,
  FmcAddressField,
  type FmcAddressSuggestion,
} from './address-field';
import { FMC_SEARCH_FIELD_TEXTS, FMC_SEARCH_FIELD_TEXTS_EN } from './search-field-texts';

const ROMA: FmcAddressSuggestion = {
  label: 'Via Roma 10, 20100 Milano (Milano)',
  street: 'Via Roma',
  street_number: '10',
  city: 'Milano',
  postal_code: '20100',
  province_name: 'Milano',
};
const ROSA: FmcAddressSuggestion = {
  label: 'Via Rosa, 22100 Como (Como)',
  street: 'Via Rosa',
  street_number: '',
  city: 'Como',
  postal_code: '22100',
  province_name: 'Como',
};

type Suggest = (query: string) => Observable<readonly FmcAddressSuggestion[]>;

@Component({
  imports: [ReactiveFormsModule, FmcAddressField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div (keydown.escape)="outerEscape()">
      <form (submit)="$event.preventDefault(); submitted = submitted + 1">
        <fmc-address-field
          fieldId="street"
          label="Street"
          [suggest]="suggest()"
          [formControl]="street"
          (picked)="picks.push($event)"
        />
      </form>
    </div>
  `,
})
class Host {
  readonly street = new FormControl<string | null>(null);
  readonly suggest = signal<Suggest>(() => of([]));
  readonly picks: FmcAddressSuggestion[] = [];
  submitted = 0;
  outerEscapes = 0;
  outerEscape(): void {
    this.outerEscapes++;
  }
}

describe('fmc-address-field', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;
  let suggest: ReturnType<typeof vi.fn<Suggest>>;

  const input = () => el.querySelector<HTMLInputElement>('#street')!;
  const options = () => [...el.querySelectorAll<HTMLElement>('[role="option"]')];
  const rows = () => options().map((option) => option.textContent!.trim());
  const note = () => el.querySelector('#street-unavailable');
  // Con i timer finti whenStable non finisce: si aggiorna a mano
  const update = () => fixture.detectChanges();
  const typeText = (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    update();
  };
  const wait = (ms: number) => {
    vi.advanceTimersByTime(ms);
    update();
  };
  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    input().dispatchEvent(event);
    update();
    return event;
  };

  /** Scrive e lascia passare l'attesa: la richiesta parte. */
  const search = (text: string) => {
    typeText(text);
    wait(FMC_ADDRESS_DEBOUNCE_MS);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    suggest = vi.fn((_query: string) => of([ROMA, ROSA] as readonly FmcAddressSuggestion[]));
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    host.suggest.set(suggest);
    el = fixture.nativeElement as HTMLElement;
    update();
  });

  afterEach(() => vi.useRealTimers());

  it('is a combobox, closed at first, with the value equal to the written text', () => {
    expect(input().getAttribute('role')).toBe('combobox');
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().getAttribute('autocomplete')).toBe('off');
    typeText('via');
    expect(host.street.value).toBe('via');
    expect(suggest).not.toHaveBeenCalled();
  });

  it('does not call suggest below the minimum length, nor for spaces', () => {
    expect(FMC_ADDRESS_MIN_LENGTH).toBe(3);
    typeText('vi');
    wait(FMC_ADDRESS_DEBOUNCE_MS * 4);
    typeText('  v  ');
    wait(FMC_ADDRESS_DEBOUNCE_MS * 4);
    expect(suggest).not.toHaveBeenCalled();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(el.querySelector('.fmc-combobox-message')).toBeNull();
  });

  it('waits for a pause and calls suggest once, with the trimmed last text', () => {
    typeText('via');
    wait(FMC_ADDRESS_DEBOUNCE_MS - 1);
    typeText(' via r');
    wait(FMC_ADDRESS_DEBOUNCE_MS - 1);
    typeText(' via ro ');
    wait(FMC_ADDRESS_DEBOUNCE_MS - 1);
    expect(suggest).not.toHaveBeenCalled();
    // mentre aspetta, un messaggio dice che sta cercando
    expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain('Searching');
    wait(1);
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest).toHaveBeenCalledWith('via ro');
    // il valore resta il testo come scritto, spazi compresi
    expect(host.street.value).toBe(' via ro ');
  });

  it('shows the suggestions in an ARIA listbox with the first one active', () => {
    search('via');
    expect(rows()).toEqual([ROMA.label, ROSA.label]);
    const listbox = el.querySelector('[role="listbox"]')!;
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(input().getAttribute('aria-controls')).toBe(listbox.id);
    expect(input().getAttribute('aria-activedescendant')).toBe('street-opt-0');
    expect(options()[0].getAttribute('aria-selected')).toBe('true');
    expect(el.querySelector('[role="status"]')!.textContent).toContain('Results available: 2');
  });

  it('says so when there are no suggestions', () => {
    suggest.mockReturnValue(of([]));
    search('via');
    expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain('No results');
    expect(input().getAttribute('aria-expanded')).toBe('false');
  });

  it('does not say «No results» when the list is opened on a written address, with no search', () => {
    host.street.setValue('Via Roma 10');
    update();
    input().click();
    update();
    expect(suggest).not.toHaveBeenCalled();
    expect(el.querySelector('.fmc-combobox-message')).toBeNull();
    expect(el.querySelector('[role="status"]')!.textContent).not.toContain('No results');
    press('ArrowDown');
    expect(el.querySelector('.fmc-combobox-message')).toBeNull();
    expect(el.querySelector('[role="status"]')!.textContent).not.toContain('No results');
  });

  it('does not say «No results» when the list is opened again after a choice', () => {
    search('via');
    press('Enter');
    expect(host.picks).toEqual([ROMA]);
    input().click();
    update();
    expect(el.querySelector('.fmc-combobox-message')).toBeNull();
    expect(el.querySelector('[role="status"]')!.textContent).not.toContain('No results');
  });

  it('discards a slow answer that comes after a newer text', () => {
    const slow = new Subject<readonly FmcAddressSuggestion[]>();
    const fast = new Subject<readonly FmcAddressSuggestion[]>();
    suggest.mockReturnValueOnce(slow).mockReturnValueOnce(fast);
    search('via ro');
    search('via ros');
    expect(suggest).toHaveBeenCalledTimes(2);
    expect(slow.observed).toBe(false); // la richiesta superata è stata annullata
    fast.next([ROSA]);
    update();
    slow.next([ROMA]);
    update();
    expect(rows()).toEqual([ROSA.label]);
  });

  it('cancels the request in flight and the suggestions when the text gets too short', () => {
    const pending = new Subject<readonly FmcAddressSuggestion[]>();
    suggest.mockReturnValueOnce(pending);
    search('via ro');
    typeText('vi');
    pending.next([ROMA]);
    update();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(el.querySelector('.fmc-combobox-message')).toBeNull();
  });

  it('on a failure says the suggestions are unavailable, and the field keeps working', () => {
    suggest.mockReturnValueOnce(throwError(() => new Error('503')));
    search('via');
    const text = note()!;
    expect(text.textContent).toContain('Suggestions are not available');
    expect(input().getAttribute('aria-describedby')).toContain('street-unavailable');
    expect(input().disabled).toBe(false);
    expect(input().readOnly).toBe(false);
    expect(el.querySelector('.fmc-combobox-message')).toBeNull();
    // si continua a scrivere, e alla prossima risposta buona l'avviso sparisce
    typeText('via roma');
    expect(host.street.value).toBe('via roma');
    wait(FMC_ADDRESS_DEBOUNCE_MS);
    expect(note()).toBeNull();
    expect(rows()).toEqual([ROMA.label, ROSA.label]);
    expect(input().getAttribute('aria-describedby')).toBeNull();
  });

  it('survives a suggest that throws before returning an observable', () => {
    suggest.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    search('via');
    expect(note()).not.toBeNull();
    search('via r');
    expect(rows()).toHaveLength(2);
  });

  it('moves with the arrows, around', () => {
    search('via');
    press('ArrowDown');
    expect(input().getAttribute('aria-activedescendant')).toBe('street-opt-1');
    press('ArrowDown');
    expect(input().getAttribute('aria-activedescendant')).toBe('street-opt-0');
    press('ArrowUp');
    expect(input().getAttribute('aria-activedescendant')).toBe('street-opt-1');
  });

  it('chooses with Enter: emits picked, does not submit, keeps the written text', () => {
    search('via');
    press('ArrowDown');
    const enter = press('Enter');
    expect(enter.defaultPrevented).toBe(true);
    expect(host.submitted).toBe(0);
    expect(host.picks).toEqual([ROSA]);
    expect(host.street.value).toBe('via');
    expect(input().value).toBe('via');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('chooses with a click, keeping the focus on the field', () => {
    search('via');
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    options()[0].dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    options()[0].click();
    update();
    expect(host.picks).toEqual([ROMA]);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('lets the form write the chosen street in the field without a new search', () => {
    search('via');
    options()[0].click();
    host.street.setValue(ROMA.street);
    update();
    wait(FMC_ADDRESS_DEBOUNCE_MS * 2);
    expect(input().value).toBe('Via Roma');
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('a text typed after the results leaves nothing to choose until the new answer', () => {
    search('via');
    typeText('via ro');
    // le righe del testo vecchio non ci sono più: niente da scegliere mentre si aspetta
    expect(options()).toEqual([]);
    wait(FMC_ADDRESS_DEBOUNCE_MS * 2);
    expect(suggest).toHaveBeenCalledTimes(2);
    expect(rows()).toHaveLength(2);
    expect(host.picks).toEqual([]);
  });

  it('searches again for the same text after a choice', () => {
    search('via');
    options()[0].click();
    update();
    search('via');
    expect(suggest).toHaveBeenCalledTimes(2);
    expect(rows()).toHaveLength(2);
  });

  it('Esc closes the list and stops there; closed, Esc goes on to the dialog', () => {
    search('via');
    const esc = press('Escape');
    expect(esc.defaultPrevented).toBe(true);
    expect(host.outerEscapes).toBe(0);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    const again = press('Escape');
    expect(again.defaultPrevented).toBe(false);
    expect(host.outerEscapes).toBe(1);
  });

  it('Esc is left to the dialog when there is nothing to see: short text, or service unavailable', () => {
    typeText('vi');
    input().click();
    update();
    const short = press('Escape');
    expect(short.defaultPrevented).toBe(false);
    expect(host.outerEscapes).toBe(1);

    suggest.mockReturnValueOnce(throwError(() => new Error('503')));
    search('via');
    expect(note()).not.toBeNull();
    const unavailable = press('Escape');
    expect(unavailable.defaultPrevented).toBe(false);
    expect(host.outerEscapes).toBe(2);
  });

  it('does not keep the rows of the previous text while a new search is running', () => {
    search('via');
    expect(rows()).toHaveLength(2);
    typeText('via r');
    // durante l'attesa: niente righe da vedere, da scegliere con Invio o da annunciare
    expect(rows()).toEqual([]);
    expect(el.querySelector('.fmc-combobox-message')!.textContent).toContain('Searching');
    expect(input().getAttribute('aria-activedescendant')).toBeNull();
    expect(el.querySelector('[role="status"]')!.textContent).not.toContain('Results available');
    const enter = press('Enter');
    expect(enter.defaultPrevented).toBe(false);
    expect(host.picks).toEqual([]);
    // la risposta del testo nuovo porta le righe nuove
    wait(FMC_ADDRESS_DEBOUNCE_MS);
    expect(rows()).toHaveLength(2);
  });

  it('opens the list again with the arrow, and closes it on leaving', () => {
    search('via');
    press('Escape');
    press('ArrowDown');
    expect(rows()).toHaveLength(2);
    input().dispatchEvent(new Event('blur'));
    update();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('Enter without an open list does not stop the form', () => {
    typeText('via');
    const enter = press('Enter');
    expect(enter.defaultPrevented).toBe(false);
  });

  it('never validates the text: an address typed by hand is a value', () => {
    typeText('Via Nuova 1');
    input().dispatchEvent(new Event('blur'));
    update();
    expect(host.street.errors).toBeNull();
    expect(host.street.value).toBe('Via Nuova 1');
  });

  it('does not search when the form writes the value', () => {
    host.street.setValue('Via Roma');
    update();
    wait(FMC_ADDRESS_DEBOUNCE_MS * 2);
    expect(input().value).toBe('Via Roma');
    expect(suggest).not.toHaveBeenCalled();
  });

  it('shows no list when disabled by the form', () => {
    host.street.disable();
    update();
    const opened = press('ArrowDown');
    expect(opened.defaultPrevented).toBe(false);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('uses the texts of the project from FMC_SEARCH_FIELD_TEXTS', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FMC_SEARCH_FIELD_TEXTS,
          useValue: { ...FMC_SEARCH_FIELD_TEXTS_EN, unavailable: 'Suggerimenti non disponibili' },
        },
      ],
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    host.suggest.set(() => throwError(() => new Error('503')));
    el = fixture.nativeElement as HTMLElement;
    update();
    search('via');
    expect(note()!.textContent).toContain('Suggerimenti non disponibili');
  });
});
