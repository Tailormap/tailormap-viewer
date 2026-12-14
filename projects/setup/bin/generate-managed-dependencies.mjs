#!/usr/bin/env node
// Runs on `npm pack` / `npm publish` (prepack). Writes managed-dependencies.json from the viewer's
// root package.json, so the viewer's root package.json stays the single source of dependency versions.
// tm-upgrade writes these into a workspace's package.json.
import { readFile, writeFile } from 'node:fs/promises';

const setupDir = new URL('../', import.meta.url);
const rootPackageJson = JSON.parse(await readFile(new URL('../../package.json', setupDir), 'utf8'));
const setupPackageJson = JSON.parse(await readFile(new URL('package.json', setupDir), 'utf8'));

// Only needed to develop the viewer itself (scripts in ci/, the viewer's own tooling), not by workspaces built on it.
const viewerOnly = new Set([
  // Only the ng-add spec imports semver; ng-add itself uses the semver that comes with the Angular CLI.
  'semver',
  '@types/semver',
]);

const pick = (deps = {}) => Object.fromEntries(Object.entries(deps).filter(([ name ]) => !viewerOnly.has(name)));

// The Tailormap libraries get the exact version in their own package.json: the version last published from this
// checkout. Publishing all libraries bumps them before this package (the last library in tm-project.json), so they
// get the same version; publishing only this package (a release candidate of the setup) keeps them at their release.
const tailormapLibraries = Object.fromEntries(await Promise.all([
  '@tailormap-viewer/api',
  '@tailormap-viewer/shared',
  '@tailormap-viewer/map',
  '@tailormap-viewer/core',
  '@tailormap-admin/admin-api',
  '@tailormap-admin/admin-core',
].map(async name => {
  const libraryPackageJson = JSON.parse(await readFile(new URL(`../${name.split('/')[1]}/package.json`, setupDir), 'utf8'));
  return [ name, libraryPackageJson.version ];
})));

const managed = {
  version: setupPackageJson.version,
  dependencies: { ...tailormapLibraries, ...pick(rootPackageJson.dependencies) },
  devDependencies: {
    ...pick(rootPackageJson.devDependencies),
    [setupPackageJson.name]: setupPackageJson.version,
  },
  overrides: rootPackageJson.overrides || {},
  engines: rootPackageJson.engines || {},
};

await writeFile(new URL('managed-dependencies.json', setupDir), JSON.stringify(managed, null, 2) + '\n');
console.log(`Wrote managed-dependencies.json for ${setupPackageJson.name}@${setupPackageJson.version}, Tailormap ${tailormapLibraries['@tailormap-viewer/core']}`);
