/// <reference types="node" />
import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeIt from '@angular/common/locales/it';
import { LOCALE_ID, type EnvironmentProviders, type Provider, type Type } from '@angular/core';
import { DeferBlockBehavior, TestBed, type ComponentFixture } from '@angular/core/testing';
import { FmcToastService } from '@fmc/ui/feedback';
import {
  fixedTextIn,
  keysIn,
  localeNames,
  SCENARIO_LOCALE,
  shownTextsIn,
  textsProviders,
  type TextsToken,
} from './marked-texts';

registerLocaleData(localeIt);

/*
 * Uno scenario monta un componente con i token di prova e dati marcati `‹così›` e lo porta in ogni
 * stato che mostra dei testi, chiamando `ctx.check('nome dello stato')` in ognuno: il controllo
 * guarda tutto il DOM (anche le finestre aperte e ciò che il componente aggiunge al body) e i
 * messaggi dei toast. Un componente nuovo vuole il suo scenario nella cartella `scenarios/`.
 */

export interface ScenarioContext {
  /** Le richieste HTTP del componente, per rispondere come farebbe il server. */
  readonly http: HttpTestingController;
  /**
   * Crea il componente (con gli input dati) e lo disegna. `beforeRender` gira prima del primo
   * disegno: per ascoltare un'uscita che il componente emette subito.
   */
  mount<T>(
    type: Type<T>,
    inputs?: Record<string, unknown>,
    beforeRender?: (fixture: ComponentFixture<T>) => void,
  ): Promise<ComponentFixture<T>>;
  /** Fa girare il rilevamento delle modifiche di ciò che è montato e aspetta che sia stabile. */
  settle(): Promise<void>;
  /** Aspetta `ms` millisecondi veri (un ritardo del componente, un annuncio). */
  wait(ms: number): Promise<void>;
  /** Assesta e controlla tutti i testi dello stato appena raggiunto. */
  check(state: string): Promise<void>;
  /** Un testo che non sta nel DOM (il messaggio di un rifiuto, un annuncio) da controllare. */
  message(state: string, where: string, text: string): void;
}

export interface Scenario {
  /** Il componente che lo scenario mostra: la sua classe, come sta nel sorgente. */
  component: string;
  /** Provider in più (webauthn finto, ...), oltre a testi, lingua e HTTP di prova. */
  providers?: (Provider | EnvironmentProviders)[];
  /** Chiamato prima di creare il componente: `TestBed.overrideComponent`, ecc. */
  setup?: () => void;
  /** I blocchi `@defer` restano fermi finché lo scenario non li porta in uno stato (anche l'errore). */
  manualDeferBlocks?: boolean;
  run(ctx: ScenarioContext): Promise<void>;
}

/** Un testo scritto fisso in un componente, in uno stato di uno scenario. */
export interface Violation {
  component: string;
  state: string;
  where: string;
  text: string;
}

export interface ScenarioReport {
  component: string;
  violations: Violation[];
  /** Ciò che non ha funzionato nello scenario stesso (uno stato non raggiunto, un errore). */
  problems: string[];
  /** Gli stati controllati, nell'ordine. */
  states: string[];
  /** Le classi dei componenti trovati nel DOM in almeno uno stato. */
  mounted: Set<string>;
  /** Le chiavi dei token (`FMC_TABLE_TEXTS.sortBy`) che si sono viste in almeno uno stato. */
  shownKeys: Set<string>;
  /** Quanto è durato lo scenario, in millisecondi. */
  elapsedMs: number;
}

/** I componenti da cercare nel DOM: classe → selettore. */
export type ComponentSelectors = ReadonlyMap<string, string>;

const tick = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Un giro del ciclo degli eventi senza il minimo di un `setTimeout` (su Windows ~15 ms): i test
// fanno centinaia di assestamenti, e questo li tiene in pochi secondi
const turn = (): Promise<void> =>
  new Promise<void>((resolve) =>
    typeof setImmediate === 'function' ? setImmediate(resolve) : setTimeout(resolve, 0),
  );

export async function runScenario(
  scenario: Scenario,
  tokens: readonly TextsToken[],
  selectors: ComponentSelectors,
): Promise<ScenarioReport> {
  const report: ScenarioReport = {
    component: scenario.component,
    violations: [],
    problems: [],
    states: [],
    mounted: new Set(),
    shownKeys: new Set(),
    elapsedMs: 0,
  };
  const started = performance.now();
  const names = localeNames();
  const fixtures: ComponentFixture<unknown>[] = [];
  const seen = new Set<string>();
  let lastState = '(start)';

  const add = (state: string, where: string, text: string): void => {
    const key = `${state}|${where}|${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    report.violations.push({ component: scenario.component, state, where, text });
  };

  /** Un testo mostrato: scritto fisso (violazione) e chiavi dei token che si vedono. */
  const examine = (state: string, where: string, text: string): void => {
    const fixed = fixedTextIn(text, names);
    if (fixed !== null) add(state, where, fixed);
    for (const key of keysIn(text)) report.shownKeys.add(key);
  };

  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    deferBlockBehavior: scenario.manualDeferBlocks
      ? DeferBlockBehavior.Manual
      : DeferBlockBehavior.Playthrough,
    providers: [
      ...textsProviders(tokens),
      { provide: LOCALE_ID, useValue: SCENARIO_LOCALE },
      provideHttpClient(),
      provideHttpClientTesting(),
      ...(scenario.providers ?? []),
    ],
  });
  scenario.setup?.();

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      for (const fixture of fixtures) {
        if (!fixture.componentRef.hostView.destroyed) fixture.detectChanges();
      }
      await Promise.all(fixtures.map((fixture) => fixture.whenStable()));
      await turn();
    }
    for (const fixture of fixtures) {
      if (!fixture.componentRef.hostView.destroyed) fixture.detectChanges();
    }
  };

  const ctx: ScenarioContext = {
    http: TestBed.inject(HttpTestingController),
    async mount(type, inputs = {}, beforeRender) {
      const fixture = TestBed.createComponent(type);
      for (const [name, value] of Object.entries(inputs))
        fixture.componentRef.setInput(name, value);
      beforeRender?.(fixture);
      fixtures.push(fixture);
      // Il componente montato direttamente sta in un `div` di prova, senza il suo selettore. Il
      // nome è quello della classe senza il `_` e il numero che il compilatore può aggiungere
      report.mounted.add(type.name.replace(/^_+/, '').replace(/\d+$/, ''));
      await settle();
      return fixture;
    },
    settle,
    wait: tick,
    async check(state) {
      lastState = state;
      await settle();
      report.states.push(state);
      for (const { where, text } of shownTextsIn(document.body)) {
        examine(state, where, text);
      }
      for (const message of TestBed.inject(FmcToastService).messages()) {
        examine(state, 'toast summary', message.summary);
        if (message.detail) examine(state, 'toast detail', message.detail);
      }
      for (const [className, selector] of selectors) {
        if (document.body.querySelector(selector)) report.mounted.add(className);
      }
    },
    message(state, where, text) {
      lastState = state;
      examine(state, where, text);
    },
  };

  try {
    await scenario.run(ctx);
  } catch (error) {
    const reason =
      error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error);
    report.problems.push(
      `${scenario.component}: the scenario stopped after "${lastState}": ${reason}`,
    );
  } finally {
    for (const fixture of fixtures) {
      try {
        fixture.destroy();
      } catch {
        // già distrutto dallo scenario
      }
    }
    TestBed.resetTestingModule();
    document.body.replaceChildren();
  }
  report.elapsedMs = Math.round(performance.now() - started);
  return report;
}

/**
 * Il testo di un elenco di violazioni, una per riga. Lo stesso testo nello stesso punto, visto in
 * più stati (o con un altro numero: «Page 2», «Page 3»), è una riga sola: il primo stato in cui
 * compare e quanti altri ne hanno uno uguale.
 */
export function groupViolations(
  violations: readonly Violation[],
): { first: Violation; more: number }[] {
  const groups = new Map<string, { first: Violation; more: number }>();
  for (const violation of violations) {
    const key = `${violation.component}|${violation.where}|${violation.text.replace(/\d+/g, 'N')}`;
    const group = groups.get(key);
    if (group) group.more++;
    else groups.set(key, { first: violation, more: 0 });
  }
  return [...groups.values()];
}

export function formatViolations(violations: readonly Violation[]): string {
  return groupViolations(violations)
    .map(({ first, more }) => {
      const also = more ? ` (+${more} more)` : '';
      return `  ${first.component} > ${first.state} > ${first.where}: ${JSON.stringify(first.text)}${also}`;
    })
    .join('\n');
}
