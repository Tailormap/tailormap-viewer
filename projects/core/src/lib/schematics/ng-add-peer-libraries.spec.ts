import { describe, test, expect } from 'vitest';
import { findPeerLibraries, getMainFile, hasProviderCall } from '../../../schematics/ng-add/peer-libraries.cjs';

describe('findPeerLibraries', () => {

  test('returns the peers that are Tailormap libraries, in order', () => {
    // Package names as keys don't match the naming convention lint rule
    const peerDependencies = Object.fromEntries([
      [ '@angular/material', '^22.2.5' ],
      [ '@acme/drawing', '^1.0.0' ],
      [ '@tailormap-viewer/core', '^12.10.0' ],
      [ '@acme/layers', '^2.0.0' ],
    ]);
    const packageJson = { peerDependencies };
    const libraries = new Set([ '@acme/layers', '@acme/drawing' ]);
    expect(findPeerLibraries(packageJson, name => libraries.has(name))).toEqual([ '@acme/drawing', '@acme/layers' ]);
  });

  test('returns nothing without peerDependencies', () => {
    expect(findPeerLibraries({}, () => true)).toEqual([]);
  });

});

describe('hasProviderCall', () => {

  const main = `bootstrapApplication(TailormapRootComponent, {
  providers: [ provideTailormap(environment), provideTimeline() ],
});`;

  test('finds a provider call', () => {
    expect(hasProviderCall(main, 'provideTimeline')).toBe(true);
    expect(hasProviderCall('providers: [ provideTimeline ( ) ]', 'provideTimeline')).toBe(true);
  });

  test('ignores other providers that contain the name', () => {
    expect(hasProviderCall(main, 'provideTime')).toBe(false);
    expect(hasProviderCall(main, 'Timeline')).toBe(false);
    expect(hasProviderCall('providers: [ myProvideTimeline() ]', 'provideTimeline')).toBe(false);
    expect(hasProviderCall('providers: [ lib.provideTimeline() ]', 'provideTimeline')).toBe(false);
  });

  test('ignores an import without a call', () => {
    expect(hasProviderCall(`import { provideTimeline } from '@acme/timeline';`, 'provideTimeline')).toBe(false);
  });

});

describe('getMainFile', () => {

  test('returns the browser entry, or main for older builders', () => {
    const project = (options?: Record<string, string>) =>
      ({ extensions: {}, targets: new Map(options ? [[ 'build', { builder: '@angular/build:application', options }]] : []) });
    expect(getMainFile(project({ browser: 'src/main.ts' }))).toBe('src/main.ts');
    expect(getMainFile(project({ main: 'src/main.ts' }))).toBe('src/main.ts');
    expect(getMainFile(project())).toBeUndefined();
  });

});
