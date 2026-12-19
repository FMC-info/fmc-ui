// Checks the built @fmc/ui/texts entry point (run it after `npm run build`):
// 1. the file exists and imports nothing but @angular/core (static, dynamic and re-exports);
// 2. it holds no component or directive (it is only tokens, types and defaults);
// 3. no other entry point creates a token of texts: they import it from @fmc/ui/texts.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const FESM = new URL('../dist/fmc/ui/fesm2022/', import.meta.url);
const TEXTS_FILE = 'fmc-ui-texts.mjs';
const errors = [];

if (!existsSync(new URL(TEXTS_FILE, FESM))) {
  console.error(`FAIL ${TEXTS_FILE} not found in dist/fmc/ui/fesm2022 (run "npm run build" first)`);
  process.exit(1);
}

const read = (name) => readFileSync(new URL(name, FESM), 'utf8');

// Module specifiers of `import ... from 'x'`, `import 'x'`, `export ... from 'x'` and `import('x')`
const SPECIFIERS = [
  /\bimport\s*(?:[^'"()]*?\bfrom\s*)?['"]([^'"]+)['"]/g,
  /\bexport\s*(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g,
];
const importsOf = (source) => [
  ...new Set(SPECIFIERS.flatMap((pattern) => [...source.matchAll(pattern)].map((m) => m[1]))),
];

const texts = read(TEXTS_FILE);
for (const specifier of importsOf(texts)) {
  if (specifier !== '@angular/core') {
    errors.push(`${TEXTS_FILE} imports "${specifier}": only "@angular/core" is allowed`);
  }
}
// A dynamic import with an expression would escape the patterns above
if (/\bimport\s*\(\s*[^'"`\s)]/.test(texts)) {
  errors.push(`${TEXTS_FILE} has a dynamic import() that is not a plain string`);
}
for (const marker of ['ɵɵngDeclareComponent', 'ɵɵngDeclareDirective', 'ɵcmp']) {
  if (texts.includes(marker)) {
    errors.push(`${TEXTS_FILE} contains a component or directive (${marker})`);
  }
}
if (!/\bnew InjectionToken\(\s*['"]FMC_\w*_TEXTS/.test(texts)) {
  errors.push(`${TEXTS_FILE} defines no token of texts: is it the right file?`);
}

// Another entry point that defines `new InjectionToken('..._TEXTS...')` duplicates a token
for (const name of readdirSync(FESM)) {
  if (!name.endsWith('.mjs') || name === TEXTS_FILE) continue;
  const creates = /\bnew InjectionToken(?:<[^>]*>)?\(\s*['"]([^'"]*_TEXTS[^'"]*)['"]/g;
  for (const match of read(name).matchAll(creates)) {
    errors.push(`${name} creates the token ${match[1]}: it belongs in @fmc/ui/texts`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `FAIL ${e}`).join('\n'));
  process.exit(1);
}
console.log(`OK ${TEXTS_FILE}: only @angular/core, no component, tokens defined once`);
