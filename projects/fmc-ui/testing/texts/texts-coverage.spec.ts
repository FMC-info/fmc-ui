import { ChangeDetectionStrategy, Component, inject, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FmcToastService } from '@fmc/ui/feedback';
import { FMC_TABLE_TEXTS } from '@fmc/ui/table';
import { ENTRY_POINT_MODULES } from './entry-points';
import {
  collectTextsTokens,
  findFixedTextsIn,
  fixedTextIn,
  keysIn,
  markValue,
  stripMarkers,
  TEXT_ATTRIBUTES,
  tokenKeys,
  type TextsToken,
} from './marked-texts';
import {
  formatViolations,
  groupViolations,
  runScenario,
  type Scenario,
  type ScenarioReport,
} from './scenario';
import { classesWithoutScenario, COVERED_BY, EXEMPT, SCENARIOS } from './scenarios';
import { discoverComponents, entryPointFolders, type SourceComponent } from './sources';

/*
 * G03: nessun testo scritto fisso in un componente. Ogni scenario monta un componente con i token
 * di testi al posto dei default (ogni stringa diventa «TOKEN.chiave») e dati marcati ‹così›; tolti
 * i marcatori, nel DOM di ogni stato non deve restare nessuna lettera. Le lettere che restano sono
 * testi scritti dentro il componente. Per un componente nuovo vedi `scenarios/index.ts`.
 */

// Componenti finti, per provare che il controllo sa fallire
@Component({
  selector: 'fmc-fake-text',
  template: '<p>Save the form</p>',
})
class FakeText {}

@Component({
  selector: 'fmc-fake-label',
  template: '<button type="button" aria-label="Close"><i aria-hidden="true"></i></button>',
})
class FakeLabel {}

@Component({
  selector: 'fmc-fake-token',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <p>{{ texts.empty }} ‹a datum›</p>
    <button type="button" [attr.aria-label]="texts.actions" [attr.title]="texts.details"></button>
  `,
})
class FakeToken {
  protected readonly texts = inject(FMC_TABLE_TEXTS);
}

/**
 * Testi dei token che non stanno mai in una pagina e che nessuno stato può mostrare: la chiave e
 * il motivo. Tenerla corta: un testo nuovo che non si vede in nessuno stato è uno stato da
 * aggiungere a uno scenario, non una voce di questa lista.
 */
const NOT_IN_THE_PAGE: Readonly<Record<string, string>> = {};

const fake = (component: string, type: new () => unknown): Scenario => ({
  component,
  async run(ctx) {
    await ctx.mount(type);
    await ctx.check('the only state');
  },
});

describe('texts in the components (G03), at run time', () => {
  let tokens: TextsToken[];
  let components: SourceComponent[];

  beforeAll(() => {
    tokens = collectTextsTokens(ENTRY_POINT_MODULES);
    components = discoverComponents();
  });

  describe('what the test finds by itself', () => {
    it('knows every entry point of the package (a new folder with ng-package.json must be added)', () => {
      const folders = entryPointFolders();
      const known = Object.keys(ENTRY_POINT_MODULES);
      expect(
        folders.filter((folder) => !known.includes(folder)),
        'entry points not imported by entry-points.ts',
      ).toEqual([]);
      expect(
        known.filter((name) => !folders.includes(name)),
        'entry-points.ts names a folder that does not exist',
      ).toEqual([]);
    });

    it('finds the tokens of texts in the exports, by identity, and leaves out the other tokens', () => {
      const names = tokens.map((token) => token.name);
      expect(names).toEqual(
        expect.arrayContaining([
          'FMC_FORM_TEXTS',
          'FMC_SEARCH_FIELD_TEXTS',
          'FMC_TABLE_TEXTS',
          'FMC_CRUD_TEXTS',
          'FMC_CROP_TEXTS',
          'FMC_META_FORM_TEXTS',
          'FMC_OPENING_HOURS_TEXTS',
          'FMC_REORDER_TEXTS',
        ]),
      );
      // Non sono testi: formati, loader, base degli indirizzi...
      expect(names).not.toContain('FMC_TABLE_FORMATS');
      expect(names.some((name) => !name.includes('_TEXTS'))).toBe(false);
      expect(new Set(tokens.map((token) => token.token)).size).toBe(tokens.length);
    });

    it('counts a token exported by two entry points (or under two names) once', () => {
      const again = collectTextsTokens({
        one: { FMC_TABLE_TEXTS },
        two: { FMC_TABLE_TEXTS, SAME_TEXTS: FMC_TABLE_TEXTS },
        three: { NOT_A_TOKEN_TEXTS: 'a string', OTHER: new InjectionToken<string>('OTHER') },
      });
      expect(again.map((token) => token.name)).toEqual(['FMC_TABLE_TEXTS']);
    });

    it('gives each token the same shape, with every string marked and the placeholders kept', () => {
      const table = tokens.find((token) => token.name === 'FMC_TABLE_TEXTS')!.marked as Record<
        string,
        string
      >;
      expect(table['sortBy']).toBe('«FMC_TABLE_TEXTS.sortBy {label}»');
      expect(table['empty']).toBe('«FMC_TABLE_TEXTS.empty»');
      const crud = tokens.find((token) => token.name === 'FMC_CRUD_TEXTS')!.marked as {
        paginator: Record<string, string>;
      };
      expect(crud.paginator['report']).toBe(
        '«FMC_CRUD_TEXTS.paginator.report {page} {pages} {total}»',
      );
      expect(markValue('T.list', ['a {x}', { b: 'b' }])).toEqual([
        '«T.list[0] {x}»',
        { b: '«T.list[1].b»' },
      ]);
      const fn = markValue('T.count', (n: number) => `${n} items`) as (n: number) => string;
      expect(fn(3)).toBe('«T.count ‹3›»');
      expect(markValue('T.n', 5)).toBe(5);
    });

    it('lists the keys of the texts of every token, to know which ones no state shows', () => {
      expect(keysIn('«A.b {x}» ‹d› «C.d ‹3›» plain')).toEqual(['A.b', 'C.d']);
      const keys = tokenKeys(tokens);
      expect(keys).toEqual(
        expect.arrayContaining([
          'FMC_TABLE_TEXTS.sortBy',
          'FMC_CRUD_TEXTS.paginator.first',
          'FMC_OPENING_HOURS_TEXTS.errorOverlapPrevious',
        ]),
      );
      expect(keys.some((key) => key.startsWith('FMC_TABLE_FORMATS'))).toBe(false);
    });

    it('finds every class with @Component in the sources, exported or not', () => {
      const names = components.map((component) => component.className);
      expect(names).toEqual(
        expect.arrayContaining([
          'FmcPaginator',
          'FmcCrudPage',
          'FmcDataTable',
          'FmcTabGroup',
          'FmcTab',
        ]),
      );
      for (const component of components) {
        expect(component.selector, component.className).not.toBe('');
      }
      expect(names.some((name) => name.endsWith('Host'))).toBe(false);
    });

    it('has a scenario, a «covered by» entry or an exemption for every component', () => {
      expect(
        classesWithoutScenario(components.map((component) => component.className)),
        'components without a scenario (see scenarios/index.ts)',
      ).toEqual([]);
    });

    it('exempts only the three catalogue pages, and names only classes that exist', () => {
      const all = components.map((component) => component.className);
      expect(Object.keys(EXEMPT).sort()).toEqual([
        'FmcCatalog',
        'FmcCropCatalog',
        'FmcReorderCatalog',
      ]);
      const ids = SCENARIOS.map((scenario) => scenario.component);
      expect(new Set(ids).size, 'two scenarios for the same component').toBe(ids.length);
      expect(
        [...ids, ...Object.keys(EXEMPT), ...Object.keys(COVERED_BY)].filter(
          (n) => !all.includes(n),
        ),
      ).toEqual([]);
      expect(Object.values(COVERED_BY).filter((by) => !ids.includes(by))).toEqual([]);
    });
  });

  describe('the check can fail', () => {
    const selectors = new Map<string, string>();

    it('takes out the markers, nested ones too, and keeps what the component wrote', () => {
      expect(stripMarkers('«A ‹b› c» ‹d› 12')).toBe('  12');
      expect(stripMarkers('«A ‹b› c')).toBe('«A  c');
      expect(fixedTextIn('«A {x}» ‹data›: 12 — ×')).toBeNull();
      expect(fixedTextIn('«A» Save')).toBe('«A» Save');
    });

    it('allows only the names of months and days of the language, and the units of file sizes', () => {
      expect(fixedTextIn('Gennaio')).toBeNull();
      expect(fixedTextIn('Lunedì, martedì')).toBeNull();
      expect(fixedTextIn('820 B · 12 KB · 1,5 MB')).toBeNull();
      expect(fixedTextIn('Gennaiox')).not.toBeNull();
      expect(fixedTextIn('Domani')).not.toBeNull();
      // L'unità vale dopo un numero, non da sola
      expect(fixedTextIn('MB')).not.toBeNull();
    });

    it('sees a text written inside a component', async () => {
      const report = await runScenario(fake('FakeText', FakeText), tokens, selectors);
      expect(report.problems).toEqual([]);
      expect(report.violations.map((v) => v.text)).toEqual(['Save the form']);
      expect(report.violations[0].where).toContain('<p>');
    });

    it('sees a fixed aria-label', async () => {
      const report = await runScenario(fake('FakeLabel', FakeLabel), tokens, selectors);
      expect(report.violations.map((v) => `${v.where}: ${v.text}`)).toEqual([
        'aria-label of <button>: Close',
      ]);
    });

    it('sees a fixed text in every attribute that reads as text', () => {
      for (const attribute of TEXT_ATTRIBUTES) {
        const root = document.createElement('div');
        const element = document.createElement('span');
        element.setAttribute(attribute, 'Fixed text');
        root.append(element);
        expect(
          findFixedTextsIn(root).map((finding) => finding.where),
          attribute,
        ).toEqual([`${attribute} of <span>`]);
      }
    });

    it('sees the text of a toast and a message outside the DOM', async () => {
      const toast: Scenario = {
        component: 'FakeToast',
        async run(ctx) {
          TestBed.inject(FmcToastService).add({ severity: 'info', summary: 'Done', life: 0 });
          ctx.message('refused', 'message', 'Too small');
          await ctx.check('toast');
        },
      };
      const report = await runScenario(toast, tokens, selectors);
      expect(report.violations.map((v) => `${v.where}: ${v.text}`).sort()).toEqual([
        'message: Too small',
        'toast summary: Done',
      ]);
    });

    it('passes a component that takes every text from its token', async () => {
      const report = await runScenario(fake('FakeToken', FakeToken), tokens, selectors);
      expect(report.problems).toEqual([]);
      expect(report.violations).toEqual([]);
    });

    it('says «scenario missing» for a component with no scenario, covered-by entry or exemption', () => {
      const names = ['FmcPaginator', 'FmcNewThing', 'FmcCatalog', 'FmcFieldFrame'];
      const scenarios = [{ component: 'FmcPaginator' }];
      expect(
        classesWithoutScenario(names, scenarios, { FmcFieldFrame: 'FmcTextField' }, EXEMPT),
      ).toEqual(['FmcNewThing']);
    });

    it('reports a scenario that breaks, instead of passing', async () => {
      const broken: Scenario = {
        component: 'Broken',
        async run(ctx) {
          await ctx.check('first state');
          throw new Error('boom');
        },
      };
      const report = await runScenario(broken, tokens, selectors);
      expect(report.problems).toHaveLength(1);
      expect(report.problems[0]).toContain('after "first state"');
    });
  });

  describe('the texts of the package', () => {
    let reports: ScenarioReport[];

    beforeAll(async () => {
      const selectors = new Map(
        components.map((component) => [component.className, component.selector] as const),
      );
      reports = [];
      for (const scenario of SCENARIOS)
        reports.push(await runScenario(scenario, tokens, selectors));
    }, 300_000);

    it('are all taken from a token, in every state of every component', () => {
      const byComponent = new Map(reports.map((report) => [report.component, report]));

      // Ogni scenario deve davvero mostrare il suo componente, e chi è «coperto da» un altro
      // deve stare nel DOM di quello
      const problems = reports.flatMap((report) => report.problems);
      for (const report of reports) {
        if (!report.mounted.has(report.component)) {
          problems.push(`${report.component}: its scenario never shows the component in the page`);
        }
      }
      for (const [name, by] of Object.entries(COVERED_BY)) {
        if (!byComponent.get(by)?.mounted.has(name)) {
          problems.push(`${name}: the scenario of ${by} never shows it in the page`);
        }
      }

      const violations = reports.flatMap((report) => report.violations);
      const parts: string[] = [];
      if (problems.length)
        parts.push(`SCENARIO PROBLEMS (${problems.length})\n${problems.join('\n')}`);
      if (violations.length) {
        parts.push(
          `TEXTS WRITTEN IN THE COMPONENTS (${groupViolations(violations).length}); each one belongs in a texts token\n` +
            formatViolations(violations),
        );
      }
      if (parts.length) throw new Error(`\n${parts.join('\n\n')}\n`);
    });

    it('are all shown by some state: a text of a token that no scenario shows is a state not reached', () => {
      const shown = new Set(reports.flatMap((report) => [...report.shownKeys]));
      const never = [...new Set(tokenKeys(tokens))].filter(
        (key) => !shown.has(key) && !(key in NOT_IN_THE_PAGE),
      );
      expect(never, 'texts of the tokens that no state of any scenario shows').toEqual([]);
      // Nessuna voce dell'elenco delle eccezioni è diventata inutile
      const known = new Set(tokenKeys(tokens));
      expect(
        Object.keys(NOT_IN_THE_PAGE).filter((key) => !known.has(key) || shown.has(key)),
      ).toEqual([]);
    });
  });
});
