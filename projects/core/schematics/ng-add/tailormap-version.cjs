// @ts-check
// Checks the Tailormap version a library requires (tailormapVersion in its tm-library.json) against the installed one.
// Extension libraries don't declare peerDependencies on Tailormap, because npm can't express "at least version X, and a
// release candidate of a later version also counts": such a peer range makes installing on a release candidate fail.

/**
 * Whether the installed Tailormap version satisfies the range a library requires. Release candidates count as their
 * place in the version order: 12.10.0-rc.3 satisfies ^12.9.0 and ^12.10.0-rc.1, but not ^12.10.0.
 *
 * @param {string | undefined} required The library's tailormapVersion, e.g. "^12.10.0-rc.5". No range: any version.
 * @param {string} installed The version of the installed @tailormap-viewer/core.
 * @param {(version: string, range: string, options: { includePrerelease: boolean }) => boolean} satisfies semver.satisfies
 * @returns {string | null} An error message, or null when the version is fine.
 */
function checkTailormapVersion(required, installed, satisfies) {
  if (!required) {
    return null;
  }
  return satisfies(installed, required, { includePrerelease: true })
    ? null
    : `requires Tailormap ${required}, but the installed version is ${installed}`;
}

module.exports = { checkTailormapVersion };
