// @ts-check
// Changes to angular.json for adding a Tailormap extension library to an app, used by the generic ng-add (index.cjs).
// Plain CommonJS, so it ships in the core package as is (copied as an asset, no build step) and runs under `ng add`.

/**
 * @typedef {Object} TailormapLibraryConfig The "tailormap" field in an extension library's package.json.
 * @property {string} [provider] Provider function exported by the library, added to the app's providers in main.ts.
 * @property {boolean} [icons] Copy the library's assets/icons to icons/ in the app.
 * @property {boolean} [rootAssets] Copy the library's assets/root to the root of the app.
 * @property {string[]} [styles] Style files, relative to the library's assets folder.
 * @property {Record<string, string>} [translations] Per locale, a translation file relative to the library's assets
 *   folder. Appended after the Tailormap translations, so it can also override their messages.
 */

/**
 * Applies the angular.json changes for a library to an app project object. Running it twice changes nothing more.
 *
 * @param {Record<string, any>} project The app's entry in angular.json "projects".
 * @param {string} packageName The library's npm package name.
 * @param {TailormapLibraryConfig} config
 * @returns {string[]} What was changed or skipped, for logging.
 */
function addLibraryToProject(project, packageName, config) {
  const messages = [];
  const assetPath = `node_modules/${packageName}/assets`;
  const buildOptions = project.architect?.build?.options;
  if (!buildOptions) {
    return [ 'No build options found in angular.json, skipped assets and styles' ];
  }

  const addAsset = (input, output) => {
    const assets = buildOptions.assets ?? (buildOptions.assets = []);
    if (!assets.some(asset => typeof asset === 'object' && asset.input === input)) {
      assets.push({ glob: '**/*', input, output });
      messages.push(`Added assets ${input}`);
    }
  };
  if (config.icons) {
    addAsset(`${assetPath}/icons`, 'icons');
  }
  if (config.rootAssets) {
    addAsset(`${assetPath}/root`, '.');
  }

  for (const style of config.styles ?? []) {
    const styles = buildOptions.styles ?? (buildOptions.styles = []);
    const file = `${assetPath}/${style}`;
    if (!styles.includes(file)) {
      styles.push(file);
      messages.push(`Added style ${file}`);
    }
  }

  for (const [ locale, translation ] of Object.entries(config.translations ?? {})) {
    const locales = project.i18n?.locales;
    if (!locales?.[locale]) {
      messages.push(`No '${locale}' locale in angular.json, skipped its translations`);
      continue;
    }
    const entry = typeof locales[locale] === 'string' ? { translation: locales[locale] } : locales[locale];
    const files = [].concat(entry.translation ?? []);
    const file = `${assetPath}/${translation}`;
    if (!files.includes(file)) {
      // After the Tailormap translations: for duplicate ids the last file wins.
      locales[locale] = { ...entry, translation: [ ...files, file ] };
      messages.push(`Added ${locale} translations ${file}`);
    }
  }

  // The Vite-based dev server pre-bundles a package's dependencies separately unless the package is excluded. That can
  // create a second instance of a shared dependency (e.g. @tailormap-viewer/shared) next to the one the app uses, so
  // tokens provided in one are not found in the other (NG0201).
  const serve = project.architect?.serve;
  if (serve?.builder === '@angular/build:dev-server') {
    const options = serve.options ?? (serve.options = {});
    if (options.prebundle !== false) {
      const prebundle = typeof options.prebundle === 'object' && options.prebundle !== null ? options.prebundle : (options.prebundle = {});
      const exclude = prebundle.exclude ?? (prebundle.exclude = []);
      if (!exclude.includes(packageName)) {
        exclude.push(packageName);
        messages.push(`Excluded ${packageName} from dev server prebundling`);
      }
    }
  }
  return messages;
}

module.exports = { addLibraryToProject };
