/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as ts from 'typescript';

/*
 * Lettura dei sorgenti del pacchetto per i test sui testi: quali sono i punti di ingresso, quali
 * le classi con `@Component`, i loro modelli. I percorsi partono dalla radice del repository, la
 * cartella da cui girano i test (come `crud-style.spec.ts`).
 */

export const PACKAGE_ROOT = 'projects/fmc-ui';

/** Le cartelle dei punti di ingresso secondari: quelle con un `ng-package.json`. */
export function entryPointFolders(): string[] {
  return readdirSync(PACKAGE_ROOT, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && existsSync(`${PACKAGE_ROOT}/${entry.name}/ng-package.json`),
    )
    .map((entry) => entry.name)
    .sort();
}

function walk(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    return entry.isDirectory() ? walk(path) : [path];
  });
}

export interface SourceFile {
  entryPoint: string;
  path: string;
}

/** I file `.ts` del codice del pacchetto (`<punto di ingresso>/src`), senza gli spec. */
export function sourceFiles(): SourceFile[] {
  return entryPointFolders().flatMap((entryPoint) => {
    const src = `${PACKAGE_ROOT}/${entryPoint}/src`;
    if (!existsSync(src)) return [];
    return walk(src)
      .filter((path) => path.endsWith('.ts') && !path.endsWith('.spec.ts'))
      .map((path) => ({ entryPoint, path }));
  });
}

export function parseSource(
  path: string,
  text: string = readFileSync(path, 'utf8'),
): ts.SourceFile {
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

/** Il valore di un letterale di stringa (anche con apici inversi, senza `${}`), o `null`. */
export function stringValue(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}

function propertyName(name: ts.PropertyName): string | null {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
}

/** Una classe con `@Component`, con ciò che serve per cercarvi i testi scritti fissi. */
export interface SourceComponent {
  className: string;
  /** Il selettore, utile per cercare il componente nel DOM di uno scenario. */
  selector: string;
  entryPoint: string;
  file: string;
  /** Il modello scritto nel decoratore, con la riga in cui comincia; `null` se è in un file. */
  inlineTemplate: { text: string; line: number } | null;
  /** Percorso del file `.html` del modello, se c'è. */
  templateFile: string | null;
  /** Gli attributi fissi dell'elemento (`host: { 'aria-label': '...' }`). */
  staticHost: Record<string, string>;
}

function decoratorsOf(node: ts.Node): readonly ts.Decorator[] {
  return ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
}

/** Le classi con `@Component` di un file, esportate o no. */
export function componentsOfSource(file: SourceFile, text?: string): SourceComponent[] {
  const source = parseSource(file.path, text);
  const found: SourceComponent[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isClassDeclaration(node) && node.name) {
      for (const decorator of decoratorsOf(node)) {
        const call = decorator.expression;
        if (!ts.isCallExpression(call) || !ts.isIdentifier(call.expression)) continue;
        if (call.expression.text !== 'Component') continue;
        const options = call.arguments[0];
        let selector = '';
        let inlineTemplate: SourceComponent['inlineTemplate'] = null;
        let templateFile: string | null = null;
        const staticHost: Record<string, string> = {};
        if (options && ts.isObjectLiteralExpression(options)) {
          for (const property of options.properties) {
            if (!ts.isPropertyAssignment(property)) continue;
            const key = propertyName(property.name);
            const value = stringValue(property.initializer);
            if (key === 'selector' && value !== null) selector = value;
            if (key === 'template' && value !== null) {
              const line = source.getLineAndCharacterOfPosition(
                property.initializer.getStart(),
              ).line;
              inlineTemplate = { text: value, line };
            }
            if (key === 'templateUrl' && value !== null) {
              const folder = file.path.slice(0, file.path.lastIndexOf('/'));
              templateFile = `${folder}/${value.replace(/^\.\//, '')}`;
            }
            if (key === 'host' && ts.isObjectLiteralExpression(property.initializer)) {
              for (const entry of property.initializer.properties) {
                if (!ts.isPropertyAssignment(entry)) continue;
                const hostKey = propertyName(entry.name);
                const hostValue = stringValue(entry.initializer);
                if (hostKey && hostValue !== null) staticHost[hostKey] = hostValue;
              }
            }
          }
        }
        found.push({
          className: node.name.text,
          selector,
          entryPoint: file.entryPoint,
          file: file.path,
          inlineTemplate,
          templateFile,
          staticHost,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Tutte le classi con `@Component` del codice del pacchetto, catalogo compreso. */
export function discoverComponents(): SourceComponent[] {
  return sourceFiles().flatMap((file) => componentsOfSource(file));
}

/** Il testo del modello di un componente: scritto nel decoratore o nel file `.html`. */
export function templateOf(component: SourceComponent): { text: string; line: number } | null {
  if (component.inlineTemplate) return component.inlineTemplate;
  if (component.templateFile)
    return { text: readFileSync(component.templateFile, 'utf8'), line: 0 };
  return null;
}
