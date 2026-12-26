import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, InjectionToken, PLATFORM_ID, signal } from '@angular/core';
import { FMC_TODAY } from '@fmc/ui/texts';
import {
  fmcNearestPeriod,
  fmcReadPeriod,
  type FmcPeriod,
  type FmcPeriodAddress,
  type FmcPeriodValue,
} from './period';
import type { FmcYearLimits } from './year-limits';

export interface FmcPeriodUse {
  /** The page has one mode only: year and month change, not the remembered mode. */
  keepMode?: boolean;
  /** The years the page takes. */
  years?: FmcYearLimits | null;
}

/** Key of `sessionStorage`: one for the whole site. */
export const FMC_PERIOD_KEY = new InjectionToken<string>('FMC_PERIOD_KEY', {
  providedIn: 'root',
  factory: () => 'fmc-period',
});

const same = (a: FmcPeriod | null, b: FmcPeriod | null) =>
  a === b || (!!a && !!b && a.mode === b.mode && a.year === b.year && a.month === b.month);

/**
 * The period chosen, kept from a page to the other: until the tab closes, or `clear()` at logout.
 * Precedence: the address of the page, then what is remembered, then the current month (which is
 * not written until someone chooses). `all` is never remembered.
 *
 * `use`, `set`, `resetTo` and `clear` write signals: not from a `computed` or a template.
 */
@Injectable({ providedIn: 'root' })
export class FmcPeriodMemory {
  private readonly key = inject(FMC_PERIOD_KEY);
  private readonly today = inject(FMC_TODAY);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  // Also the fallback when the storage refuses to be read or written
  private readonly chosen = signal<FmcPeriod | null>(this.read(), { equal: same });

  /** What was chosen or came from an address; null while nothing was. */
  remembered(): FmcPeriod | null {
    return this.chosen();
  }

  /** The remembered period, or the current month. */
  period(): FmcPeriod {
    return this.chosen() ?? this.currentMonth();
  }

  /**
   * The period a page opens with. One from its address becomes the remembered one and stays as it
   * is; a remembered one outside `years` gives the nearest allowed, and stays remembered.
   */
  use(address?: FmcPeriodAddress | null, options: FmcPeriodUse = {}): FmcPeriod {
    if (!address) return fmcNearestPeriod(this.period(), options.years, this.today());
    const period = { ...address, month: address.month ?? this.period().month };
    this.set(period, options);
    return options.keepMode ? { ...this.period(), mode: address.mode } : this.period();
  }

  /**
   * For a page that takes only a month: with a year remembered it gets the remembered month of that
   * year, and the remembered mode stays «year», also with an address.
   */
  month(address?: FmcPeriodAddress | null, options: Pick<FmcPeriodUse, 'years'> = {}): FmcPeriod {
    const period = this.use(address && { ...address, mode: 'month' }, {
      ...options,
      keepMode: true,
    });
    return { ...period, mode: 'month' };
  }

  /**
   * Remembers a choice; `all` and what is not a period are ignored. `keepMode`: the page has one mode
   * only, so it changes year and month but not the remembered mode.
   */
  set(period: FmcPeriodValue, options: { keepMode?: boolean } = {}): void {
    if (period.mode === 'all') return;
    const mode = options.keepMode ? (this.chosen()?.mode ?? period.mode) : period.mode;
    const next = fmcReadPeriod({ mode, year: period.year, month: period.month });
    if (!next) return;
    this.chosen.set(next);
    // A20: only the year and month chosen in the interface, no personal data
    this.storage((storage) => storage.setItem(this.key, JSON.stringify(next)));
  }

  /**
   * For the «Reset» of a page, which shows its `start` again: the year and month of it are
   * remembered, only over a choice already there, and never its mode, which the user chose for every
   * page. A start with `all` writes nothing, as `set`.
   */
  resetTo(start: FmcPeriodValue): void {
    if (this.chosen()) this.set(start, { keepMode: true });
  }

  /** Forgets the choice: the site calls it at logout. */
  clear(): void {
    this.chosen.set(null);
    this.storage((storage) => storage.removeItem(this.key));
  }

  private currentMonth(): FmcPeriod {
    const [year, month] = this.today().split('-').map(Number);
    return { mode: 'month', year, month };
  }

  private read(): FmcPeriod | null {
    let found: FmcPeriod | null = null;
    // A20: a preference of the interface; what is not a period is ignored
    this.storage((storage) => {
      found = fmcReadPeriod(JSON.parse(storage.getItem(this.key) ?? 'null'));
    });
    return found;
  }

  // Private mode, blocked or full storage: the choice stays in memory. Never outside the browser
  private storage(use: (storage: Storage) => void): void {
    if (!this.browser) return;
    try {
      // A20: the one access to sessionStorage, always guarded
      use(sessionStorage);
    } catch {
      // Nothing to do: the memory of the service is the fallback
    }
  }
}
