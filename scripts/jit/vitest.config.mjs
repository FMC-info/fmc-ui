// Tests of the built package the way the tests of a site load it: partial declarations compiled by
// the JIT compiler. Run after the build (`npm run test:jit`).
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fesm = fileURLToPath(new URL('../../dist/fmc/ui/fesm2022/', import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  resolve: {
    alias: [
      { find: /^@fmc\/ui$/, replacement: `${fesm}fmc-ui.mjs` },
      { find: /^@fmc\/ui\/(.+)$/, replacement: `${fesm}fmc-ui-$1.mjs` },
    ],
  },
  test: { include: ['scripts/jit/**/*.jit.test.mjs'], environment: 'jsdom' },
});
