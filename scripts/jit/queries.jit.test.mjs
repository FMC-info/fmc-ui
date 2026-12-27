// @vitest-environment node
// A query of a partial declaration reads its class while the module loads: a class written further
// down is still undefined, and the JIT of a site makes a query that finds nothing.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../../dist/fmc/ui/fesm2022/', import.meta.url);

describe('queries of the built package', () => {
  it('asks only for classes already declared or imported', () => {
    const late = [];
    let checked = 0;
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.mjs'))) {
      const source = readFileSync(new URL(file, dir), 'utf8');
      for (const match of source.matchAll(/predicate: ([A-Za-z_$][\w$]*)/g)) {
        const name = match[1];
        const before = source.slice(0, match.index);
        const imported = new RegExp(`^import \\{[^}]*\\b${name}\\b[^}]*\\}`, 'm').test(before);
        const declared = new RegExp(`^(var|let|const|class) ${name}\\b`, 'm').test(before);
        checked++;
        if (!imported && !declared) late.push(`${file}: ${name}`);
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(late).toEqual([]);
  });
});
