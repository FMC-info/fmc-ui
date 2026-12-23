/// <reference types="node" />
import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeIt from '@angular/common/locales/it';
import { LOCALE_ID, type EnvironmentProviders, type Provider, type Type } from '@angular/core';
import { DeferBlockBehavior, TestBed, type ComponentFixture } from '@angular/core/testing';
import { FmcToastService } from '@fmc/ui/feedback';
import { buttonsWithoutTip, type UntippedButton } from './button-tips';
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

// A scenario drives a component through every state that shows texts; check() reads the whole body.

export interface ScenarioContext {
  readonly http: HttpTestingController;
  /** `beforeRender` runs before the first render, to listen to an output emitted at once. */
  mount<T>(
    type: Type<T>,
    inputs?: Record<string, unknown>,
    beforeRender?: (fixture: ComponentFixture<T>) => void,
  ): Promise<ComponentFixture<T>>;
  settle(): Promise<void>;
  /** Real milliseconds, for a delay of the component. */
  wait(ms: number): Promise<void>;
  check(state: string): Promise<void>;
  /** A text that is not in the DOM (a rejection message, an announcement). */
  message(state: string, where: string, text: string): void;
}

export interface Scenario {
  /** The class name as written in the source. */
  component: string;
  providers?: (Provider | EnvironmentProviders)[];
  setup?: () => void;
  /** `@defer` blocks stay still until the scenario moves them, error state included. */
  manualDeferBlocks?: boolean;
  run(ctx: ScenarioContext): Promise<void>;
}

/** A text written fixed in a component. */
export interface Violation {
  component: string;
  state: string;
  where: string;
  text: string;
}

export interface ScenarioReport {
  component: string;
  violations: Violation[];
  /** Buttons without a suggestion (U41), once each, with the first state that showed them. */
  untipped: (UntippedButton & { component: string; state: string })[];
  problems: string[];
  states: string[];
  /** Classes of the components found in the DOM in at least one state. */
  mounted: Set<string>;
  /** Token keys seen in at least one state. */
  shownKeys: Set<string>;
  elapsedMs: number;
}

/** Class name to selector. */
export type ComponentSelectors = ReadonlyMap<string, string>;

const tick = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// A `setTimeout` costs ~15 ms on Windows and scenarios settle hundreds of times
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
    untipped: [],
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
      // A directly mounted component has no selector; strip the `_` and number the compiler may add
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
      for (const found of buttonsWithoutTip(document.body)) {
        const same = (other: UntippedButton) =>
          other.button.replace(/\d+/g, 'N') === found.button.replace(/\d+/g, 'N') &&
          other.problem === found.problem;
        if (!report.untipped.some(same)) {
          report.untipped.push({ component: scenario.component, state, ...found });
        }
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
        // already destroyed by the scenario
      }
    }
    TestBed.resetTestingModule();
    document.body.replaceChildren();
  }
  report.elapsedMs = Math.round(performance.now() - started);
  return report;
}

/** The same text at the same place, even with another number («Page 2», «Page 3»), is one group. */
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
