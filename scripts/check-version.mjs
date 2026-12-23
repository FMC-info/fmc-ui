// Checks that the library version is MAJOR.MINOR.PATCH and has its section in CHANGELOG.md,
// and that the peer dependencies are the range of the compatibility table in README.md (K09).
import { readFileSync } from 'node:fs';

const PEER_RANGE = '>=22.0.0 <25.0.0';
const CROPPER_PEER_RANGE = '>=9.1.7 <10';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const pkg = JSON.parse(read('projects/fmc-ui/package.json'));
const errors = [];

if (!/^\d+\.\d+\.\d+$/.test(pkg.version))
  errors.push(`version ${pkg.version} is not MAJOR.MINOR.PATCH`);
if (!new RegExp(`^## ${pkg.version.replaceAll('.', '\\.')}\\b`, 'm').test(read('CHANGELOG.md'))) {
  errors.push(`CHANGELOG.md has no "## ${pkg.version}" section`);
}
// @angular/cdk is the peer of @fmc/ui/reorder only, @angular/router of the linked card of
// @fmc/ui/dashboard only: same range as Angular, and optional, so that a project that does not use
// them does not have to install them
for (const name of ['@angular/core', '@angular/common', '@angular/cdk', '@angular/router']) {
  if (pkg.peerDependencies?.[name] !== PEER_RANGE) {
    errors.push(`${name} peer range is not "${PEER_RANGE}" (README table)`);
  }
}
for (const name of ['@angular/cdk', '@angular/router']) {
  if (pkg.peerDependenciesMeta?.[name]?.optional !== true) {
    errors.push(`${name} peer is not optional (peerDependenciesMeta)`);
  }
}

// ngx-image-cropper is the peer of @fmc/ui/crop only: optional, from the version the entry point
// was written and tried against up to the next major (its own range, not Angular's)
if (pkg.peerDependencies?.['ngx-image-cropper'] !== CROPPER_PEER_RANGE) {
  errors.push(`ngx-image-cropper peer range is not "${CROPPER_PEER_RANGE}"`);
}
if (pkg.peerDependenciesMeta?.['ngx-image-cropper']?.optional !== true) {
  errors.push('ngx-image-cropper peer is not optional (peerDependenciesMeta)');
}

if (errors.length) {
  console.error(errors.map((e) => `FAIL ${e}`).join('\n'));
  process.exit(1);
}
console.log(`OK @fmc/ui ${pkg.version}`);
