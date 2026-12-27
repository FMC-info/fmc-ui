// G03, U29: run after `npm run build`; a project imports these entry points in its initial bundle, so they must stay light
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const FESM = new URL('../dist/fmc/ui/fesm2022/', import.meta.url);
const TEXTS_FILE = 'fmc-ui-texts.mjs';
// File -> modules it may import; `@angular/common` is already in the initial bundle of every app
const LIGHT = {
  [TEXTS_FILE]: ['@angular/core'],
  'fmc-ui-unsaved-changes.mjs': ['@angular/core', '@angular/common'],
  // A20: the logout of a site clears the remembered period
  'fmc-ui-period-memory.mjs': ['@angular/core', '@angular/common', '@fmc/ui/texts'],
  // AU01: app.config, guards and interceptor import it: no page, no component of the package
  'fmc-ui-auth-session.mjs': [
    '@angular/core',
    '@angular/common/http',
    'rxjs',
    '@fmc/ui/http',
    '@fmc/ui/texts',
  ],
  // Imported by the session above, directly or not, so as light as it is
  'fmc-ui-http.mjs': ['@angular/core', '@angular/common/http', 'rxjs', '@fmc/ui/files'],
  'fmc-ui-files.mjs': ['@angular/core'],
};
const errors = [];

for (const name of Object.keys(LIGHT)) {
  if (existsSync(new URL(name, FESM))) continue;
  console.error(`FAIL ${name} not found in dist/fmc/ui/fesm2022 (run "npm run build" first)`);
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

for (const [name, allowed] of Object.entries(LIGHT)) {
  const source = read(name);
  for (const specifier of importsOf(source)) {
    if (!allowed.includes(specifier)) {
      errors.push(`${name} imports "${specifier}": only ${allowed.join(', ')} allowed`);
    }
  }
  // A dynamic import with an expression would escape the patterns above
  if (/\bimport\s*\(\s*[^'"`\s)]/.test(source)) {
    errors.push(`${name} has a dynamic import() that is not a plain string`);
  }
  for (const marker of ['ɵɵngDeclareComponent', 'ɵɵngDeclareDirective', 'ɵcmp']) {
    if (source.includes(marker)) {
      errors.push(`${name} contains a component or directive (${marker})`);
    }
  }
}
if (!/\bnew InjectionToken\(\s*['"]FMC_\w*_TEXTS/.test(read(TEXTS_FILE))) {
  errors.push(`${TEXTS_FILE} defines no token of texts: is it the right file?`);
}

// U42: @angular/router is an optional peer: an import, also a dynamic one, would break an app
// without it, so no entry point has one (the app hands its Router to the linked cards). The only
// exceptions are the pages of accounts and the profile, routed pages: an app imports them with its
// routes
const ROUTED = ['fmc-ui-auth-pages.mjs', 'fmc-ui-profile.mjs'];
// Nobody imports them, not even each other: the catalogue gets them as a section the site projects,
// and the sign-in page must not carry the profile
const PAGES = ['@fmc/ui/auth-pages', '@fmc/ui/profile'];
for (const name of readdirSync(FESM)) {
  if (!name.endsWith('.mjs')) continue;
  const imports = importsOf(read(name));
  if (!ROUTED.includes(name) && imports.includes('@angular/router')) {
    errors.push(`${name} imports @angular/router`);
  }
  for (const page of PAGES) {
    if (imports.includes(page)) errors.push(`${name} imports ${page}`);
  }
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
console.log(
  `OK ${Object.keys(LIGHT).join(', ')}: no component, light imports, tokens defined once; @angular/router only in ${ROUTED.join(', ')}; no entry point imports ${PAGES.join(' or ')}`,
);
