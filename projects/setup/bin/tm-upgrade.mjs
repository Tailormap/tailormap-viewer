#!/usr/bin/env node
// Syncs the dependencies of the workspace in the current directory with the Tailormap release this package
// belongs to. Managed dependencies (see managed-dependencies.json) are written into package.json with the
// viewer's versions; dependencies the workspace adds itself are left alone. The names written are kept per
// section in tm-project.json, so an entry Tailormap drops from a section in a later release is removed again.
//
// Usage: npx tm-upgrade [--check]
//   --check  Change nothing, exit with code 1 when package.json is not in sync (for CI).
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const check = process.argv.includes('--check');
const workspaceDir = process.cwd();
const packageJsonPath = path.join(workspaceDir, 'package.json');
const tmProjectPath = path.join(workspaceDir, 'tm-project.json');

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const has = (obj, key) => !!obj && Object.prototype.hasOwnProperty.call(obj, key);
const sortKeys = (obj) => Object.fromEntries(Object.entries(obj).sort(([ a ], [ b ]) => a.localeCompare(b)));

const managed = await readJson(new URL('../managed-dependencies.json', import.meta.url));
const packageJson = await readJson(packageJsonPath);
if (packageJson.name === 'tailormap-viewer') {
  console.error('tm-upgrade is for workspaces built on Tailormap; the viewer itself is the source of these versions.');
  process.exit(1);
}
const tmProject = existsSync(tmProjectPath) ? await readJson(tmProjectPath) : {};

const dependencySections = [ 'dependencies', 'devDependencies' ];
const sections = [ ...dependencySections, 'overrides' ];
const previouslyManaged = tmProject.setup?.managed ?? {};
const changes = [];

// Remove what Tailormap managed in a section before but no longer does in that section.
for (const section of sections) {
  for (const name of previouslyManaged[section] ?? []) {
    if (!has(managed[section], name) && has(packageJson[section], name)) {
      delete packageJson[section][name];
      changes.push(`remove ${name} (${section}), no longer managed there by Tailormap`);
    }
  }
}

for (const section of sections) {
  const target = packageJson[section] ?? {};
  for (const [ name, version ] of Object.entries(managed[section] ?? {})) {
    // A workspace's own entry in the other dependency section would leave the package in both.
    const other = dependencySections.includes(section) ? packageJson[dependencySections.find(s => s !== section)] : undefined;
    if (has(other, name)) {
      delete other[name];
      changes.push(`move ${name} to ${section}`);
    }
    if (JSON.stringify(target[name]) !== JSON.stringify(version)) {
      changes.push(has(target, name)
        ? `${name} (${section}): ${JSON.stringify(target[name])} -> ${JSON.stringify(version)}`
        : `add ${name}@${JSON.stringify(version)} (${section})`);
      target[name] = version;
    }
  }
  if (Object.keys(target).length > 0) {
    packageJson[section] = sortKeys(target);
  } else if (section === 'overrides') {
    delete packageJson.overrides;
  }
}

// npm refuses an override for a direct dependency unless both have the same spec (EOVERRIDE).
const conflicts = Object.entries(managed.overrides ?? {}).flatMap(([ name, spec ]) => dependencySections
  .filter(section => has(packageJson[section], name) && JSON.stringify(packageJson[section][name]) !== JSON.stringify(spec))
  .map(section => `${name}: Tailormap overrides it with ${JSON.stringify(spec)}, but ${section} has ${JSON.stringify(packageJson[section][name])}`));
if (conflicts.length > 0) {
  conflicts.forEach(conflict => console.error(`  ${conflict}`));
  console.error('Remove these from package.json or use the same spec, then run tm-upgrade again. Nothing was changed.');
  process.exit(1);
}

for (const [ name, range ] of Object.entries(managed.engines ?? {})) {
  packageJson.engines = packageJson.engines ?? {};
  if (packageJson.engines[name] !== range) {
    changes.push(`engines.${name}: ${range}`);
    packageJson.engines[name] = range;
  }
}

// The setup can be released on its own (a release candidate), so the Tailormap version is that of core
const tailormapVersion = managed.dependencies['@tailormap-viewer/core'];

const record = {
  version: managed.version,
  managed: Object.fromEntries(sections.map(section => [ section, Object.keys(managed[section] ?? {}).sort() ])),
};
const recordChanged = JSON.stringify(tmProject.setup) !== JSON.stringify(record);

if (changes.length === 0 && !recordChanged) {
  console.log(`package.json is in sync with Tailormap ${tailormapVersion}.`);
  process.exit(0);
}

changes.forEach(change => console.log(`  ${change}`));
if (check) {
  console.error(`package.json is not in sync with Tailormap ${tailormapVersion}, run: npx tm-upgrade`);
  process.exit(1);
}

await writeFile(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
tmProject.setup = record;
await writeFile(tmProjectPath, JSON.stringify(tmProject, null, 2) + '\n');
console.log(`Updated package.json to Tailormap ${tailormapVersion} (${changes.length} changes). Now run: npm install`);
