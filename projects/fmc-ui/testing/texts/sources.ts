/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as ts from 'typescript';

// Paths start from the repository root, the folder the tests run from.
export const PACKAGE_ROOT = 'projects/fmc-ui';

/** Secondary entry points are the folders with an `ng-package.json`. */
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

/** Template literals count only without `${}`. */
export function stringValue(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}

function propertyName(name: ts.PropertyName): string | null {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
}

export interface SourceComponent {
  className: string;
  selector: string;
  entryPoint: string;
  file: string;
  inlineTemplate: { text: string; line: number } | null;
  templateFile: string | null;
  staticHost: Record<string, string>;
}

function decoratorsOf(node: ts.Node): readonly ts.Decorator[] {
  return ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
}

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

export function discoverComponents(): SourceComponent[] {
  return sourceFiles().flatMap((file) => componentsOfSource(file));
}

export function templateOf(component: SourceComponent): { text: string; line: number } | null {
  if (component.inlineTemplate) return component.inlineTemplate;
  if (component.templateFile)
    return { text: readFileSync(component.templateFile, 'utf8'), line: 0 };
  return null;
}
