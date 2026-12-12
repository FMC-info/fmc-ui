// Checks that the library version is MAJOR.MINOR.PATCH and has its section in CHANGELOG.md,
// and that the peer dependencies are the range of the compatibility table in README.md (K09).
import { readFileSync } from 'node:fs';

const PEER_RANGE = '>=22.0.0 <25.0.0';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const pkg = JSON.parse(read('projects/fmc-ui/package.json'));
const errors = [];

if (!/^\d+\.\d+\.\d+$/.test(pkg.version))
  errors.push(`version ${pkg.version} is not MAJOR.MINOR.PATCH`);
if (!new RegExp(`^## ${pkg.version.replaceAll('.', '\\.')}\\b`, 'm').test(read('CHANGELOG.md'))) {
  errors.push(`CHANGELOG.md has no "## ${pkg.version}" section`);
}
// @angular/cdk is the peer of @fmc/ui/reorder only: same range as Angular, and optional, so that
// a project that does not use that entry point does not have to install it
for (const name of ['@angular/core', '@angular/common', '@angular/cdk']) {
  if (pkg.peerDependencies?.[name] !== PEER_RANGE) {
    errors.push(`${name} peer range is not "${PEER_RANGE}" (README table)`);
  }
}
if (pkg.peerDependenciesMeta?.['@angular/cdk']?.optional !== true) {
  errors.push('@angular/cdk peer is not optional (peerDependenciesMeta)');
}

if (errors.length) {
  console.error(errors.map((e) => `FAIL ${e}`).join('\n'));
  process.exit(1);
}
console.log(`OK @fmc/ui ${pkg.version}`);
