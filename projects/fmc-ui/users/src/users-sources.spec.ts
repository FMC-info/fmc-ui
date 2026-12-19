/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';

// Source rules: no dependency on routes and no place where a temporary password could stay
const FOLDER = 'projects/fmc-ui/users/src';

const sources = readdirSync(FOLDER)
  .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts') && name !== 'test-texts.ts')
  .map((name) => ({ name, text: readFileSync(`${FOLDER}/${name}`, 'utf8') }))
  // Comments are stripped: they talk about what the code does not do
  .map(({ name, text }) => ({
    name,
    code: text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''),
  }));

describe('the sources of @fmc/ui/users', () => {
  it('has the files to check', () => {
    expect(sources.map((s) => s.name)).toEqual(
      expect.arrayContaining(['public-api.ts', 'users-page.ts', 'temporary-password.ts']),
    );
  });

  it('do not depend on @angular/router: the package does not know the routes', () => {
    for (const { name, code } of sources) {
      expect(code, name).not.toMatch(/@angular\/router/);
    }
  });

  it('never write to the console, the browser storage, the history or the address', () => {
    for (const { name, code } of sources) {
      expect(code, name).not.toMatch(/\bconsole\s*\./);
      expect(code, name).not.toMatch(/\b(localStorage|sessionStorage|indexedDB)\b/);
      expect(code, name).not.toMatch(/\bhistory\s*\.\s*(pushState|replaceState)/);
      expect(code, name).not.toMatch(/\blocation\s*\.\s*(href|hash|search|assign|replace)\s*=/);
    }
  });
});
