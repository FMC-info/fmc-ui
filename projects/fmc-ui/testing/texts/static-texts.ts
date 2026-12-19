import {
  ASTWithSource,
  Binary,
  BindingPipe,
  Conditional,
  Interpolation,
  LiteralPrimitive,
  NonNullAssert,
  ParenthesizedExpression,
  parseTemplate,
  TemplateLiteral,
  tmplAstVisitAll,
  TmplAstBoundAttribute,
  TmplAstBoundText,
  TmplAstLetDeclaration,
  TmplAstRecursiveVisitor,
  TmplAstText,
  TmplAstTextAttribute,
  Unary,
  type AST,
} from '@angular/compiler';
import * as ts from 'typescript';
import { parseSource, stringValue, type SourceComponent } from './sources';

/*
 * Controllo statico dei sorgenti (G03): niente testo scritto fisso in un modello e niente testo
 * come valore di default di un `input()`. Complementare a quello a run time di
 * `texts-coverage.spec.ts`: questo vede anche ciò che nessuno scenario mostra.
 */

const HAS_LETTERS = /\p{L}/u;

/** Gli attributi (statici o legati) che si leggono come testo, e gli input dei componenti che lo sono. */
export const TEXT_ATTRIBUTE_NAMES: ReadonlySet<string> = new Set([
  'aria-label',
  'title',
  'placeholder',
  'alt',
  'data-tip',
  'label',
  'aria-valuetext',
  'aria-roledescription',
  'aria-description',
  'aria-placeholder',
  'aria-braillelabel',
  'aria-brailleroledescription',
  // Input dei componenti del pacchetto che prendono un testo da mostrare
  'header',
  'heading',
  'help',
  'tooltip',
  'emptyLabel',
  'closeLabel',
  'message',
]);

export interface StaticFinding {
  /** `file:line` (la riga del modello dentro il file). */
  at: string;
  owner: string;
  kind: 'text' | 'attribute' | 'literal' | 'parse error' | 'input';
  text: string;
}

export const formatFinding = (finding: StaticFinding): string =>
  `  ${finding.at}  ${finding.owner}  ${finding.kind}: ${JSON.stringify(finding.text)}`;

// ── Modelli ─────────────────────────────────────────────────────────────────────

const OUTPUT_OPERATORS = new Set(['+', '??', '||', '&&']);

/**
 * Le stringhe che un'espressione può dare in uscita, cioè quelle che finirebbero a schermo: i due
 * rami di `a ? 'x' : 'y'`, i lati di `??`, `||`, `&&` e `+`, il primo termine di una pipe, il testo
 * fra le parentesi graffe (`Totale: {{ n }}`). Non lo sono gli argomenti di una chiamata, i
 * confronti, le chiavi, i formati di una pipe (`date: 'short'`): sono nomi, non testi.
 */
export function outputStrings(ast: AST): string[] {
  if (ast instanceof ASTWithSource) return outputStrings(ast.ast);
  if (ast instanceof LiteralPrimitive) return typeof ast.value === 'string' ? [ast.value] : [];
  if (ast instanceof Interpolation) {
    return [...ast.strings, ...ast.expressions.flatMap((expression) => outputStrings(expression))];
  }
  if (ast instanceof Conditional)
    return [...outputStrings(ast.trueExp), ...outputStrings(ast.falseExp)];
  if (ast instanceof BindingPipe) return outputStrings(ast.exp);
  if (ast instanceof ParenthesizedExpression) return outputStrings(ast.expression);
  if (ast instanceof NonNullAssert) return outputStrings(ast.expression);
  if (ast instanceof TemplateLiteral) {
    return [
      ...ast.elements.map((element) => element.text),
      ...ast.expressions.flatMap((expression) => outputStrings(expression)),
    ];
  }
  if (ast instanceof Binary && !(ast instanceof Unary) && OUTPUT_OPERATORS.has(ast.operation)) {
    return [...outputStrings(ast.left), ...outputStrings(ast.right)];
  }
  return [];
}

class FixedTextVisitor extends TmplAstRecursiveVisitor {
  readonly findings: { line: number; kind: StaticFinding['kind']; text: string }[] = [];

  /** `text` è ciò che si mostra (le lettere si cercano qui); `shown` come si scrive nel rapporto. */
  private add(line: number, kind: StaticFinding['kind'], text: string, shown = text.trim()): void {
    if (HAS_LETTERS.test(text)) this.findings.push({ line, kind, text: shown });
  }

  override visitText(text: TmplAstText): void {
    this.add(text.sourceSpan.start.line, 'text', text.value);
  }

  override visitBoundText(text: TmplAstBoundText): void {
    for (const value of outputStrings(text.value)) {
      this.add(text.sourceSpan.start.line, 'literal', value);
    }
  }

  override visitTextAttribute(attribute: TmplAstTextAttribute): void {
    if (TEXT_ATTRIBUTE_NAMES.has(attribute.name)) {
      this.add(
        attribute.sourceSpan.start.line,
        'attribute',
        attribute.value,
        `${attribute.name}="${attribute.value}"`,
      );
    }
  }

  override visitBoundAttribute(attribute: TmplAstBoundAttribute): void {
    if (!TEXT_ATTRIBUTE_NAMES.has(attribute.name)) return;
    for (const value of outputStrings(attribute.value)) {
      this.add(attribute.sourceSpan.start.line, 'literal', value, `[${attribute.name}] ${value}`);
    }
  }

  override visitLetDeclaration(declaration: TmplAstLetDeclaration): void {
    for (const value of outputStrings(declaration.value)) {
      this.add(
        declaration.sourceSpan.start.line,
        'literal',
        value,
        `@let ${declaration.name} ${value}`,
      );
    }
  }
}

/** I testi scritti fissi in un modello; `lineOffset` è la riga in cui comincia dentro il file. */
export function fixedTextsInTemplate(
  template: string,
  owner: string,
  file: string,
  lineOffset = 0,
): StaticFinding[] {
  const parsed = parseTemplate(template, file);
  const at = (line: number) => `${file}:${lineOffset + line + 1}`;
  const errors = (parsed.errors ?? []).map((error): StaticFinding => ({
    at: at(error.span.start.line),
    owner,
    kind: 'parse error',
    text: error.msg,
  }));
  const visitor = new FixedTextVisitor();
  tmplAstVisitAll(visitor, parsed.nodes);
  return [
    ...errors,
    ...visitor.findings.map((finding): StaticFinding => ({
      at: at(finding.line),
      owner,
      kind: finding.kind,
      text: finding.text,
    })),
  ];
}

/**
 * Gli attributi dell'elemento (`host`) che sono testi: quelli fissi (`'aria-label': '...'`) e i
 * letterali dentro quelli legati (`'[attr.aria-label]': "open() ? 'Close' : …"`).
 */
export function fixedTextsInHost(component: SourceComponent): StaticFinding[] {
  return Object.entries(component.staticHost).flatMap(([key, value]) => {
    const bound = /^\[(?:attr\.)?([\w-]+)\]$/.exec(key);
    if (!TEXT_ATTRIBUTE_NAMES.has(bound ? bound[1] : key)) return [];
    const texts = bound
      ? [...value.matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2])
      : [value];
    return texts
      .filter((text) => HAS_LETTERS.test(text))
      .map((text) => ({
        at: component.file,
        owner: component.className,
        kind: 'attribute' as const,
        text: `${key}="${text}"`,
      }));
  });
}

// ── Input ───────────────────────────────────────────────────────────────────────

/**
 * Gli `input()` con un letterale che non è un testo: larghezze CSS, varianti, tipo di un
 * `<input>`... `Classe.input` → il valore atteso. Se il valore cambia (o diventa un testo), il
 * test fallisce e chi lo cambia deve guardare questa lista.
 */
export const TECHNICAL_INPUTS: Readonly<Record<string, { value: string; why: string }>> = {
  'FmcChart.type': { value: 'bar', why: 'chart type, a name of Chart.js' },
  'FmcChart.height': { value: '320px', why: 'CSS height' },
  'FmcConfirmDialog.width': { value: 'min(460px, 96vw)', why: 'CSS width' },
  'FmcDialog.width': { value: 'min(520px, 96vw)', why: 'CSS width' },
  'FmcDialog.placement': { value: 'center', why: 'where the panel sits, a layout keyword' },
  'FmcDrawer.width': { value: 'min(300px, 85vw)', why: 'CSS width' },
  'FmcFormDialog.width': { value: 'min(960px, 96vw)', why: 'CSS width' },
  'FmcToast.top': { value: '16px', why: 'CSS distance from the top' },
  'FmcDateField.mode': { value: 'date', why: 'kind of control, not shown' },
  'FmcNumberField.step': { value: 'any', why: 'HTML step attribute' },
  'FmcTextField.type': { value: 'text', why: 'HTML type of the input' },
  'FmcTabGroup.variant': { value: 'lift', why: 'design variant, a class name' },
  'FmcTabs.variant': { value: 'lift', why: 'design variant, a class name' },
  'FmcTabsPanel.variant': { value: 'lift', why: 'design variant, a class name' },
};

export interface InputFinding {
  at: string;
  /** `Classe.input`. */
  key: string;
  value: string;
  /** `unlisted`: un testo non previsto; `changed`: nell'elenco con un altro valore. */
  problem: 'unlisted' | 'changed';
}

/** Le costanti di stringa del file (`const LABEL = 'Close'`), per seguire `input(LABEL)`. */
function stringConstants(source: ts.SourceFile): Map<string, string> {
  const constants = new Map<string, string>();
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      const value = stringValue(declaration.initializer);
      if (ts.isIdentifier(declaration.name) && value !== null) {
        constants.set(declaration.name.text, value);
      }
    }
  }
  return constants;
}

/** Gli `input()` e `model()` con un letterale con lettere che non sono nell'elenco dei tecnici. */
export function fixedInputsIn(
  path: string,
  text?: string,
  technical: Readonly<Record<string, { value: string }>> = TECHNICAL_INPUTS,
): InputFinding[] {
  const source = parseSource(path, text);
  const constants = stringConstants(source);
  const found: InputFinding[] = [];
  const visit = (node: ts.Node, owner: string): void => {
    if (ts.isClassDeclaration(node) && node.name) owner = node.name.text;
    if (
      ts.isPropertyDeclaration(node) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression) &&
      ['input', 'model'].includes(node.initializer.expression.text) &&
      ts.isIdentifier(node.name)
    ) {
      const argument = node.initializer.arguments[0];
      const value =
        stringValue(argument) ??
        (argument && ts.isIdentifier(argument) ? constants.get(argument.text) : null);
      if (value && HAS_LETTERS.test(value)) {
        const key = `${owner}.${node.name.text}`;
        const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        const listed = technical[key];
        if (!listed) found.push({ at: `${path}:${line}`, key, value, problem: 'unlisted' });
        else if (listed.value !== value)
          found.push({ at: `${path}:${line}`, key, value, problem: 'changed' });
      }
    }
    ts.forEachChild(node, (child) => visit(child, owner));
  };
  visit(source, '');
  return found;
}

export const formatInput = (finding: InputFinding): string =>
  `  ${finding.at}  ${finding.key} = ${JSON.stringify(finding.value)}` +
  (finding.problem === 'changed' ? '  (the technical list expects another value)' : '');
