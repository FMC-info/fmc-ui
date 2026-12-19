import {
  fixedInputsIn,
  fixedTextsInHost,
  fixedTextsInTemplate,
  formatFinding,
  formatInput,
  TECHNICAL_INPUTS,
  type StaticFinding,
} from './static-texts';
import { discoverComponents, sourceFiles, templateOf, type SourceComponent } from './sources';

/*
 * G03, controllo statico: nei sorgenti del pacchetto (spec, catalogo e `*-catalog.ts` esclusi,
 * perché sono pagine per chi sviluppa, in inglese per scelta scritta nel README) nessun
 * `input('Testo')` e nessun testo scritto in un modello. I testi vengono dai token (G03); gli
 * input tecnici (larghezze, varianti, tipi) stanno in un elenco esplicito in `static-texts.ts`.
 * Il controllo a run time, che vede anche gli stati dei componenti, è `texts-coverage.spec.ts`.
 */

const isDevelopersPage = (path: string): boolean =>
  path.includes('/catalog/') || path.endsWith('-catalog.ts');

describe('texts written in the sources (G03), static', () => {
  let components: SourceComponent[];

  beforeAll(() => {
    components = discoverComponents().filter((component) => !isDevelopersPage(component.file));
  });

  describe('the sources of the package', () => {
    it('have no input() or model() with a text as its default value', () => {
      const found = sourceFiles()
        .filter((file) => !isDevelopersPage(file.path))
        .flatMap((file) => fixedInputsIn(file.path));
      if (found.length) {
        throw new Error(
          `\n${found.length} input() with a text written in the component; ` +
            `the text belongs in a texts token (technical values go in TECHNICAL_INPUTS)\n` +
            found.map(formatInput).join('\n') +
            '\n',
        );
      }
    });

    it('have no text, and no fixed attribute that reads as text, in any template', () => {
      const found: StaticFinding[] = [];
      let analysed = 0;
      for (const component of components) {
        const template = templateOf(component);
        if (!template) {
          found.push({
            at: component.file,
            owner: component.className,
            kind: 'parse error',
            text: 'the component has no template the test can read',
          });
          continue;
        }
        analysed++;
        const file = component.templateFile ?? component.file;
        found.push(
          ...fixedTextsInTemplate(template.text, component.className, file, template.line),
          ...fixedTextsInHost(component),
        );
      }
      expect(analysed, 'templates analysed').toBeGreaterThan(30);
      if (found.length) {
        throw new Error(
          `\n${found.length} texts written in a template (of ${analysed} templates); ` +
            `each one belongs in a texts token\n` +
            found.map(formatFinding).join('\n') +
            '\n',
        );
      }
    });

    it('gives a reason for every technical input it lets through', () => {
      for (const [key, { value, why }] of Object.entries(TECHNICAL_INPUTS)) {
        expect(key, 'Class.input').toMatch(/^\w+\.\w+$/);
        expect(why, key).not.toBe('');
        expect(value, key).not.toBe('');
      }
    });
  });

  describe('the check can fail', () => {
    const run = (template: string): StaticFinding[] =>
      fixedTextsInTemplate(template, 'Fake', 'fake.ts', 0);
    const texts = (template: string): string[] => run(template).map((finding) => finding.text);

    it('sees a text node, also inside a block', () => {
      expect(texts('<p>Hello there</p>')).toEqual(['Hello there']);
      expect(texts('@if (ok) { <p>Hello</p> } @else { <p>Bye</p> }')).toEqual(['Hello', 'Bye']);
      expect(texts('@for (x of xs; track x) { <li>Item</li> } @empty { <li>None</li> }')).toEqual([
        'Item',
        'None',
      ]);
      expect(texts('Total: {{ n }}')).toEqual(['Total:']);
    });

    it('sees every static attribute that reads as text', () => {
      for (const name of [
        'aria-label',
        'title',
        'placeholder',
        'alt',
        'data-tip',
        'label',
        'aria-valuetext',
        'aria-roledescription',
      ]) {
        const found = texts(`<span ${name}="Fixed text"></span>`);
        expect(found, name).toEqual([`${name}="Fixed text"`]);
      }
      expect(texts('<fmc-thing header="Fixed" />')).toEqual(['header="Fixed"']);
    });

    it('sees the strings of an interpolation, and of a binding of those attributes', () => {
      expect(texts("{{ ok ? 'Yes' : 'No' }}")).toEqual(['Yes', 'No']);
      expect(texts("<p>{{ name ?? 'Nobody' }}</p>")).toEqual(['Nobody']);
      expect(texts("<p>{{ a || 'None' }} {{ 'Fixed' }}</p>")).toEqual(['None', 'Fixed']);
      expect(texts('<p>{{ `Fixed ${n}` }}</p>')).toEqual(['Fixed']);
      expect(texts("<button [attr.aria-label]=\"ok ? 'Open' : 'Close'\"></button>")).toEqual([
        '[aria-label] Open',
        '[aria-label] Close',
      ]);
      expect(texts('<input [title]="\'Fixed\'" [placeholder]="x ?? \'Type here\'" />')).toEqual([
        '[title] Fixed',
        '[placeholder] Type here',
      ]);
      expect(texts("@let label = ok ? 'Yes' : 'No'; <p>{{ label }}</p>")).toEqual([
        '@let label Yes',
        '@let label No',
      ]);
    });

    it('does not mind what is not a text: keys, formats, comparisons, classes, symbols', () => {
      expect(
        run(`
          <p>{{ texts.close }} {{ n }}</p>
          <p>{{ items.includes('totp') ? a : b }}</p>
          <p>{{ d | date: 'short' }} — × * ? : · 12</p>
          <input type="text" [type]="visible ? 'text' : 'password'" class="a-b" [class]="'a-' + b" />
          <i class="bi bi-x" aria-hidden="true"></i>
          <button [attr.aria-label]="texts.close + ' ' + (name || texts.other)"></button>
          <span [attr.role]="ok ? 'alert' : null" [attr.aria-label]="t().x"></span>
          @if (kind === 'primary') { <b>{{ v }}</b> }
          @switch (c.type ?? 'text') { @case ('badge') { {{ x }} } }
        `),
      ).toEqual([]);
    });

    it('reports a template that does not parse, instead of passing it', () => {
      const found = run('@if (ok) { <p>Open');
      expect(found.some((finding) => finding.kind === 'parse error')).toBe(true);
    });

    it('sees an input() with a text, and one whose technical value changed', () => {
      const source = `
        class Fake {
          readonly label = input('Close');
          readonly yes = model<string>('Yes');
          readonly width = input('10px');
          readonly height = input('12px');
          readonly count = input(3);
          readonly required = input.required<string>();
          readonly id = input<string>(\`fmc-field-\${next++}\`);
        }
        const DEFAULT_LABEL = 'Cancel';
        class Other { readonly cancel = input(DEFAULT_LABEL); }
      `;
      const found = fixedInputsIn('fake.ts', source, {
        'Fake.width': { value: '10px' },
        'Fake.height': { value: '11px' },
      });
      expect(found.map((finding) => `${finding.key}:${finding.problem}`)).toEqual([
        'Fake.label:unlisted',
        'Fake.yes:unlisted',
        'Fake.height:changed',
        'Other.cancel:unlisted',
      ]);
    });

    it('sees a fixed attribute in the host of a component', () => {
      const component = {
        className: 'Fake',
        file: 'fake.ts',
        staticHost: { 'aria-label': 'Fixed', role: 'button', class: 'fake' },
      } as unknown as SourceComponent;
      expect(fixedTextsInHost(component).map((finding) => finding.text)).toEqual([
        'aria-label="Fixed"',
      ]);
    });

    it('sees a fixed text in a bound attribute of the host', () => {
      const component = {
        className: 'Fake',
        file: 'fake.ts',
        staticHost: {
          '[attr.aria-label]': "open() ? 'Close' : texts.open",
          '[title]': 'label()',
          '[class.on]': "state() === 'on'",
        },
      } as unknown as SourceComponent;
      expect(fixedTextsInHost(component).map((finding) => finding.text)).toEqual([
        '[attr.aria-label]="Close"',
      ]);
    });
  });
});
