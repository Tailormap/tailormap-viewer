// @ts-check
// Generic ng-add for Tailormap extension libraries. A library's schematics/collection.json points to it:
//
//   "ng-add": {
//     "description": "Add this library to a Tailormap app.",
//     "factory": "@tailormap-viewer/core/schematics/ng-add/index.cjs#ngAdd",
//     "schema": "./ng-add/schema.json"
//   }
//
// and a tm-library.json next to its package.json says what to add (schema: ../tm-library.schema.json):
//
//   { "provider": "provideTimeline", "icons": true, "translations": { "nl": "locale/messages.timeline.nl.xlf" } }
//
// The factory is resolved from the workspace's node_modules, where @tailormap-viewer/core is installed as a peer of
// the library. The library's package name is the name of the collection `ng add` runs.
//
// Extension libraries in the library's peerDependencies (installed by npm, but `ng add` only runs the ng-add of the
// package it is given) are added first, by running their own ng-add. That is this one, or a library's own ng-add that
// calls this one and does more (for what tm-library.json can't describe).
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { chain, externalSchematic, noop } = require('@angular-devkit/schematics');
const { addRootProvider, readWorkspace, updateWorkspace } = require('@schematics/angular/utility');
const { addLibraryToProject, resolveProjectName } = require('./angular-json.cjs');
const { findPeerLibraries, getMainFile, hasProviderCall } = require('./peer-libraries.cjs');
const { checkTailormapVersion } = require('./tailormap-version.cjs');
// The core package this ng-add ships in is the installed Tailormap
const installedTailormapVersion = require('../../package.json').version;

/**
 * Libraries this process already added, so a library that several others build on (or a cycle) is added once. The
 * changes are safe to repeat anyway, this only saves work and log lines.
 *
 * @type {Set<string>}
 */
const addedLibraries = new Set();

/**
 * The directory of an installed package. Found through its package.json, because the package's "exports" (generated
 * by ng-packagr) don't allow requiring other files.
 *
 * @param {string} packageName
 * @param {string} [fromDir] Where to resolve from, by default the location of this file.
 * @returns {string | null} null when the package is not installed.
 */
function findPackageDir(packageName, fromDir) {
  try {
    return path.dirname(require.resolve(`${packageName}/package.json`, fromDir ? { paths: [ fromDir ] } : undefined));
  } catch {
    return null;
  }
}

/**
 * Reads tm-library.json of an installed library.
 *
 * @param {string} packageDir
 * @returns {{ file: string, config: import('./angular-json.cjs').TailormapLibraryConfig | null }}
 */
function readLibraryConfig(packageDir) {
  const file = path.join(packageDir, 'tm-library.json');
  return { file, config: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null };
}

/**
 * Whether an installed package is a Tailormap extension library with an ng-add: it has a tm-library.json, and its
 * schematics collection (the "schematics" field of its package.json) has an ng-add.
 *
 * @param {string} packageName
 * @param {string} fromDir
 * @returns {boolean}
 */
function isTailormapLibrary(packageName, fromDir) {
  const packageDir = findPackageDir(packageName, fromDir);
  if (!packageDir || !existsSync(path.join(packageDir, 'tm-library.json'))) {
    return false;
  }
  const collection = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8')).schematics;
  const collectionFile = collection ? path.join(packageDir, collection) : null;
  return !!collectionFile && existsSync(collectionFile)
    && !!JSON.parse(readFileSync(collectionFile, 'utf8')).schematics?.['ng-add'];
}

/**
 * The app to add to, see resolveProjectName().
 *
 * @param {import('@schematics/angular/utility').WorkspaceDefinition} workspace
 * @param {string} [projectOption]
 * @returns {string}
 */
function resolveWorkspaceProjectName(workspace, projectOption) {
  const projects = Object.fromEntries([ ...workspace.projects ].map(([ name, project ]) => [ name, { projectType: project.extensions.projectType } ]));
  return resolveProjectName({ projects }, projectOption);
}

/**
 * @param {{ project?: string }} options
 * @returns {import('@angular-devkit/schematics').Rule}
 */
function ngAdd(options) {
  return async (tree, context) => {
    const packageName = context.schematic.collection.description.name;
    if (addedLibraries.has(packageName)) {
      context.logger.info(`${packageName} already added`);
      return noop();
    }
    const packageDir = findPackageDir(packageName);
    if (!packageDir) {
      throw new Error(`${packageName} is not installed`);
    }
    const { file, config } = readLibraryConfig(packageDir);
    if (!config) {
      throw new Error(`${file} not found: ${packageName} has no Tailormap library description`);
    }
    // semver comes with the Angular CLI
    const versionError = checkTailormapVersion(config.tailormapVersion, installedTailormapVersion, require('semver').satisfies);
    if (versionError) {
      throw new Error(`${packageName} ${versionError}. Use a version of ${packageName} built for this Tailormap.`);
    }
    // One project name for this library, the libraries it builds on and addRootProvider() below
    const projectName = resolveWorkspaceProjectName(await readWorkspace(tree), options.project);
    addedLibraries.add(packageName);

    const packageJson = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
    const peerLibraries = findPeerLibraries(packageJson, peer => !addedLibraries.has(peer) && isTailormapLibrary(peer, packageDir));
    peerLibraries.forEach(peer => context.logger.info(`${packageName} builds on ${peer}, adding it first`));

    return chain([
      // First, so a library's translations come after (and can override) those of the libraries it builds on
      ...peerLibraries.map(peer => externalSchematic(peer, 'ng-add', { project: projectName })),
      addToAngularJson(projectName, packageName, config),
      addProvider(projectName, packageName, config.provider),
    ]);
  };
}

/**
 * @param {string} projectName
 * @param {string} packageName
 * @param {import('./angular-json.cjs').TailormapLibraryConfig} config
 * @returns {import('@angular-devkit/schematics').Rule}
 */
function addToAngularJson(projectName, packageName, config) {
  // updateWorkspace() writes only the changed parts, so the rest of angular.json keeps its formatting
  return (_tree, context) => updateWorkspace(workspace => {
    const project = /** @type {import('@schematics/angular/utility').ProjectDefinition} */ (workspace.projects.get(projectName));
    addLibraryToProject(project, packageName, config).forEach(message => context.logger.info(message));
  });
}

/**
 * @param {string} projectName
 * @param {string} packageName
 * @param {string | undefined} provider
 * @returns {import('@angular-devkit/schematics').Rule}
 */
function addProvider(projectName, packageName, provider) {
  return async (tree, context) => {
    if (!provider) {
      context.logger.info(`No provider in ${packageName}/tm-library.json, main.ts not changed`);
      return noop();
    }
    const project = /** @type {import('@schematics/angular/utility').ProjectDefinition} */ ((await readWorkspace(tree)).projects.get(projectName));
    const mainFile = getMainFile(project);
    if (mainFile && tree.exists(mainFile) && hasProviderCall(tree.readText(mainFile), provider)) {
      context.logger.info(`${mainFile} already calls ${provider}()`);
      return noop();
    }
    return addRootProvider(projectName, ({ code, external }) => code`${external(provider, packageName)}()`);
  };
}

module.exports = { ngAdd };
