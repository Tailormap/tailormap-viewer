// @ts-check
// Changes to angular.json for adding a Tailormap extension library to an app, used by the generic ng-add (index.cjs).
// Plain CommonJS, so it ships in the core package as is (copied as an asset, no build step) and runs under `ng add`.

/**
 * @typedef {Object} TailormapLibraryConfig The tm-library.json of an extension library (schema: ../tm-library.schema.json).
 * @property {string} [tailormapVersion] Tailormap versions the library works with (semver range), see tailormap-version.cjs.
 * @property {string} [provider] Provider function exported by the library, added to the app's providers in main.ts.
 * @property {boolean} [icons] Copy the library's assets/icons to icons/ in the app.
 * @property {boolean} [rootAssets] Copy the library's assets/root to the root of the app.
 * @property {string[]} [styles] Style files, relative to the library's assets folder.
 * @property {string[]} [allowedCommonJsDependencies] CommonJS dependencies of the library, added to the app's
 *   allowedCommonJsDependencies so the build doesn't warn about them.
 * @property {Record<string, string>} [translations] Per locale, a translation file relative to the library's assets
 *   folder. Appended after the Tailormap translations, so it can also override their messages.
 */

/**
 * The app to add a library to: the --project option, or else the only application in angular.json. With several
 * applications and no --project the choice would be a guess, so this throws (before anything is changed).
 *
 * @param {{ projects?: Record<string, any> }} angularJson
 * @param {string} [projectOption]
 * @returns {string}
 */
function resolveProjectName(angularJson, projectOption) {
  const projects = angularJson.projects ?? {};
  if (projectOption) {
    if (!projects[projectOption]) {
      throw new Error(`Project '${projectOption}' not found in angular.json`);
    }
    return projectOption;
  }
  const applications = Object.keys(projects).filter(name => projects[name].projectType === 'application');
  if (applications.length === 1) {
    return applications[0];
  }
  if (applications.length === 0) {
    throw new Error('No application found in angular.json');
  }
  throw new Error(`angular.json has several applications (${applications.join(', ')}), choose one with --project`);
}

/**
 * A target of a project, as in a WorkspaceDefinition from @schematics/angular/utility.
 *
 * @typedef {{ builder: string, options?: Record<string, any> }} TargetLike
 */

/**
 * A project, as in a WorkspaceDefinition from @schematics/angular/utility (readWorkspace(), updateWorkspace(), which
 * writes only the changed parts back to angular.json). extensions holds its other properties, such as i18n.
 *
 * @typedef {{ extensions: Record<string, any>, targets: { get(name: string): TargetLike | undefined } }} ProjectLike
 */

/**
 * Applies the angular.json changes for a library to an app project. Running it twice changes nothing more.
 *
 * @param {ProjectLike} project The app project, from the workspace that updateWorkspace() passes.
 * @param {string} packageName The library's npm package name.
 * @param {TailormapLibraryConfig} config
 * @param {string} [assetPath] The library's assets folder, relative to the workspace. Another folder than the one in
 *   node_modules is for a library linked from its source (tm-link-libraries of @tailormap-viewer/tools).
 * @returns {string[]} What was changed or skipped, for logging.
 */
function addLibraryToProject(project, packageName, config, assetPath = `node_modules/${packageName}/assets`) {
  const messages = [];
  const buildOptions = project.targets.get('build')?.options;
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

  for (const dependency of config.allowedCommonJsDependencies ?? []) {
    const allowed = buildOptions.allowedCommonJsDependencies ?? (buildOptions.allowedCommonJsDependencies = []);
    if (!allowed.includes(dependency)) {
      allowed.push(dependency);
      messages.push(`Allowed CommonJS dependency ${dependency}`);
    }
  }

  for (const [ locale, translation ] of Object.entries(config.translations ?? {})) {
    const locales = project.extensions.i18n?.locales;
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
  const serve = project.targets.get('serve');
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

module.exports = { addLibraryToProject, resolveProjectName };
