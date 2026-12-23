import {
  parseTemplate,
  tmplAstVisitAll,
  TmplAstElement,
  TmplAstRecursiveVisitor,
} from '@angular/compiler';
import { buttonsWithoutTip } from './button-tips';
import { discoverComponents, templateOf } from './sources';

// U41 static check: it also sees the buttons of a state that no scenario reaches.

/** Same list as `WITHOUT_TIP`, as far as a template says it. */
function exempt(element: TmplAstElement): boolean {
  const attribute = (name: string) => element.attributes.find((a) => a.name === name)?.value ?? '';
  const classes = attribute('class').split(/\s+/);
  return (
    ['combobox', 'switch', 'tab'].includes(attribute('role')) ||
    classes.includes('fmc-field-tip-button') ||
    classes.includes('fmc-table-help')
  );
}

function isButton(element: TmplAstElement): boolean {
  const classes = (element.attributes.find((a) => a.name === 'class')?.value ?? '').split(/\s+/);
  if (element.name === 'button') return true;
  if (element.name === 'a') return classes.includes('btn');
  return classes.includes('fmc-file-button');
}

class ButtonVisitor extends TmplAstRecursiveVisitor {
  readonly lines: number[] = [];

  override visitElement(element: TmplAstElement): void {
    const tipped = [...element.attributes, ...element.inputs].some((a) => a.name === 'fmcTip');
    if (isButton(element) && !tipped && !exempt(element)) {
      this.lines.push(element.sourceSpan.start.line);
    }
    super.visitElement(element);
  }
}

function untippedIn(template: string): number[] {
  const visitor = new ButtonVisitor();
  tmplAstVisitAll(visitor, parseTemplate(template, 'template.html').nodes);
  return visitor.lines;
}

describe('a suggestion on every button (U41), static', () => {
  // It parses every template of the package: over the default 5 s on a loaded machine
  it('is on every button of every template of the package', { timeout: 30_000 }, () => {
    const found: string[] = [];
    let analysed = 0;
    for (const component of discoverComponents()) {
      if (component.file.includes('/catalog/') || component.file.endsWith('-catalog.ts')) continue;
      const template = templateOf(component);
      if (!template) continue;
      analysed++;
      const file = component.templateFile ?? component.file;
      found.push(
        ...untippedIn(template.text).map(
          (line) => `  ${file}:${template.line + line + 1}  ${component.className}`,
        ),
      );
    }
    expect(analysed, 'templates analysed').toBeGreaterThan(30);
    if (found.length) {
      throw new Error(
        `\n${found.length} buttons without [fmcTip] (of ${analysed} templates)\n${found.join('\n')}\n`,
      );
    }
  });

  describe('the check can fail', () => {
    it('sees a button and a link-button without fmcTip, also inside a block', () => {
      expect(untippedIn('<button type="button">Go</button>')).toHaveLength(1);
      expect(untippedIn('@if (x) { <a class="btn btn-ghost" href="#">Go</a> }')).toHaveLength(1);
      expect(untippedIn('<label class="fmc-file-button">Pick</label>')).toHaveLength(1);
      expect(untippedIn('<button [fmcTip]="tip">Go</button><a href="#">text link</a>')).toEqual([]);
      expect(untippedIn('<button role="combobox"></button><button role="tab"></button>')).toEqual(
        [],
      );
    });

    it('tells apart, in the page, a missing suggestion from one that repeats the name', () => {
      const root = document.createElement('div');
      root.innerHTML = `
        <button>Save</button>
        <button aria-description="Save.">Save</button>
        <button aria-description="Saves the changes">Save</button>
        <button aria-label="Delete" aria-description="Delete"></button>
        <span class="fmc-disabled-reason"><button disabled>Edit</button></span>
        <button disabled>View</button><span class="fmc-disabled-reason">why</span>
        <button role="switch">Open</button>
        <dialog><button>Closed</button></dialog>
        <div hidden><button>Hidden</button></div>`;
      expect(buttonsWithoutTip(root).map((found) => `${found.button}: ${found.problem}`)).toEqual([
        '<button> "Save": no suggestion',
        '<button> "Save": the suggestion repeats the name',
        '<button> "Delete": the suggestion repeats the name',
      ]);
    });
  });
});
