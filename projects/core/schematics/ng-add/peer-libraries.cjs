// @ts-check
// Helpers for the generic ng-add (index.cjs) to also add the Tailormap extension libraries a library builds on, and to
// leave main.ts alone when a provider is already there. Free of file system access, so they can be unit tested.

/**
 * The peer dependencies of a library that are Tailormap extension libraries, so their ng-add runs too. Only those count:
 * other peers can have an ng-add as well (Angular Material does), which must not run as a side effect.
 *
 * @param {{ peerDependencies?: Record<string, string> }} packageJson The library's package.json.
 * @param {(packageName: string) => boolean} isTailormapLibrary Whether a package is installed, has a tm-library.json
 *   and an ng-add schematic.
 * @returns {string[]} Package names, in the order of peerDependencies.
 */
function findPeerLibraries(packageJson, isTailormapLibrary) {
  return Object.keys(packageJson.peerDependencies ?? {}).filter(isTailormapLibrary);
}

/**
 * Whether source code already calls a provider function, e.g. `provideTimeline(`. Angular's addRootProvider() always
 * appends, so without this check running ng-add twice, or reaching a library through two others, adds it twice.
 *
 * @param {string} source
 * @param {string} provider
 * @returns {boolean}
 */
function hasProviderCall(source, provider) {
  return new RegExp(`(^|[^\\w$.])${provider.replace(/\$/g, '\\$')}\\s*\\(`).test(source);
}

/**
 * The file with the app's bootstrapApplication() call, where addRootProvider() adds providers.
 *
 * @param {import('./angular-json.cjs').ProjectLike} project The app project, from a WorkspaceDefinition.
 * @returns {string | undefined}
 */
function getMainFile(project) {
  const options = project.targets.get('build')?.options;
  return options?.browser ?? options?.main;
}

module.exports = { findPeerLibraries, hasProviderCall, getMainFile };
