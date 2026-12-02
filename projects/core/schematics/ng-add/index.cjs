// @ts-check
// Generic ng-add for Tailormap extension libraries. A library's schematics/collection.json points to it:
//
//   "ng-add": {
//     "description": "Add this library to a Tailormap app.",
//     "factory": "@tailormap-viewer/core/schematics/ng-add/index.cjs#ngAdd",
//     "schema": "./ng-add/schema.json"
//   }
//
// and its package.json has a "tailormap" field with what to add (see angular-json.cjs for the options):
//
//   "tailormap": { "provider": "provideTimeline", "icons": true, "translations": { "nl": "locale/messages.timeline.nl.xlf" } }
//
// The factory is resolved from the workspace's node_modules, where @tailormap-viewer/core is installed as a peer of
// the library. The library's package name is the name of the collection `ng add` runs.
const { chain } = require('@angular-devkit/schematics');
const { addRootProvider } = require('@schematics/angular/utility');
const { addLibraryToProject } = require('./angular-json.cjs');

/**
 * @param {{ project?: string }} options
 * @returns {import('@angular-devkit/schematics').Rule}
 */
function ngAdd(options) {
  return (tree, context) => {
    const packageName = context.schematic.collection.description.name;
    const config = require(`${packageName}/package.json`).tailormap ?? {};

    const angularJson = tree.readJson('angular.json');
    const projectName = options.project || Object.keys(angularJson.projects)[0];
    const project = angularJson.projects[projectName];
    if (!project) {
      throw new Error(`Project '${projectName}' not found in angular.json`);
    }
    addLibraryToProject(project, packageName, config).forEach(message => context.logger.info(message));
    tree.overwrite('angular.json', JSON.stringify(angularJson, null, 2) + '\n');

    if (!config.provider) {
      context.logger.info(`No provider in the "tailormap" field of ${packageName}/package.json, main.ts not changed`);
      return tree;
    }
    const provider = config.provider;
    return chain([
      addRootProvider(projectName, ({ code, external }) => code`${external(provider, packageName)}()`),
    ]);
  };
}

module.exports = { ngAdd };
