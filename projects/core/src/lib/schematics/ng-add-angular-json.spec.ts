import { describe, test, expect } from 'vitest';
import { addLibraryToProject, resolveProjectName, TargetLike } from '../../../schematics/ng-add/angular-json.cjs';

// The shape of a project in the WorkspaceDefinition that updateWorkspace() passes
const createProject = () => {
  const build = {
    builder: '@angular/build:application',
    options: {
      assets: [{ glob: '**/*', input: 'node_modules/@tailormap-viewer/core/assets/root', output: '.' }],
      styles: ['node_modules/@tailormap-viewer/core/assets/tailormap-styles.css'],
      allowedCommonJsDependencies: ['pbf'],
    },
  };
  const serve = {
    builder: '@angular/build:dev-server',
    options: { prebundle: { exclude: ['@tailormap-viewer/core'] } },
  };
  const i18n = {
    sourceLocale: 'en',
    locales: {
      nl: { translation: ['node_modules/@tailormap-viewer/core/assets/locale/messages.core.nl.xlf'] } as unknown,
      de: 'node_modules/@tailormap-viewer/core/assets/locale/messages.core.de.xlf' as unknown,
    },
  };
  return { extensions: { projectType: 'application', i18n }, build, serve, targets: new Map<string, TargetLike>([[ 'build', build ], [ 'serve', serve ]]) };
};

describe('addLibraryToProject', () => {

  test('adds assets, styles, translations and the prebundle exclude', () => {
    const project = createProject();
    addLibraryToProject(project, '@acme/timeline', {
      icons: true,
      rootAssets: true,
      styles: ['timeline.css'],
      allowedCommonJsDependencies: [ 'pbf', 'sql.js' ],
      translations: { nl: 'locale/messages.timeline.nl.xlf', de: 'locale/messages.timeline.de.xlf' },
    });
    expect(project.build.options.assets).toEqual([
      { glob: '**/*', input: 'node_modules/@tailormap-viewer/core/assets/root', output: '.' },
      { glob: '**/*', input: 'node_modules/@acme/timeline/assets/icons', output: 'icons' },
      { glob: '**/*', input: 'node_modules/@acme/timeline/assets/root', output: '.' },
    ]);
    expect(project.build.options.styles).toEqual([
      'node_modules/@tailormap-viewer/core/assets/tailormap-styles.css',
      'node_modules/@acme/timeline/assets/timeline.css',
    ]);
    // An entry the app already has is not added again
    expect(project.build.options.allowedCommonJsDependencies).toEqual([ 'pbf', 'sql.js' ]);
    // Appended after the Tailormap translations, also when the locale was a single string
    expect(project.extensions.i18n.locales.nl).toEqual({ translation: [
      'node_modules/@tailormap-viewer/core/assets/locale/messages.core.nl.xlf',
      'node_modules/@acme/timeline/assets/locale/messages.timeline.nl.xlf',
    ] });
    expect(project.extensions.i18n.locales.de).toEqual({ translation: [
      'node_modules/@tailormap-viewer/core/assets/locale/messages.core.de.xlf',
      'node_modules/@acme/timeline/assets/locale/messages.timeline.de.xlf',
    ] });
    expect(project.serve.options.prebundle.exclude).toEqual([ '@tailormap-viewer/core', '@acme/timeline' ]);
  });

  test('changes nothing when run again', () => {
    const project = createProject();
    const config = { icons: true, styles: ['timeline.css'], allowedCommonJsDependencies: ['sql.js'], translations: { nl: 'locale/messages.timeline.nl.xlf' } };
    addLibraryToProject(project, '@acme/timeline', config);
    const afterFirstRun = structuredClone(project);
    expect(addLibraryToProject(project, '@acme/timeline', config)).toEqual([]);
    expect(project).toEqual(afterFirstRun);
  });

  test('uses another assets folder for a library linked from its source', () => {
    const project = createProject();
    addLibraryToProject(project, '@acme/timeline', { icons: true }, 'projects/timeline/assets');
    expect(project.build.options.assets).toContainEqual({ glob: '**/*', input: 'projects/timeline/assets/icons', output: 'icons' });
  });

  test('skips translations for a locale the app does not have', () => {
    const project = createProject();
    const messages = addLibraryToProject(project, '@acme/timeline', { translations: { fr: 'locale/messages.timeline.fr.xlf' } });
    expect(messages).toContain(`No 'fr' locale in angular.json, skipped its translations`);
    expect(project.extensions.i18n.locales).not.toHaveProperty('fr');
  });

});

describe('resolveProjectName', () => {

  const library = { projectType: 'library' };
  const application = { projectType: 'application' };

  test('uses the --project option', () => {
    expect(resolveProjectName({ projects: { app_a: application, app_b: application } }, 'app_b')).toBe('app_b');
  });

  test('throws for a --project that does not exist', () => {
    expect(() => resolveProjectName({ projects: { app: application } }, 'default')).toThrow(`Project 'default' not found in angular.json`);
  });

  test('takes the only application, also when a library comes first', () => {
    expect(resolveProjectName({ projects: { shared: library, app: application } })).toBe('app');
  });

  test('throws with several applications and no --project', () => {
    expect(() => resolveProjectName({ projects: { app_a: application, shared: library, app_b: application } }))
      .toThrow('angular.json has several applications (app_a, app_b), choose one with --project');
  });

  test('throws without applications', () => {
    expect(() => resolveProjectName({ projects: { shared: library } })).toThrow('No application found in angular.json');
  });

});
