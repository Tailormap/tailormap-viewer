import { describe, test, expect } from 'vitest';
import { satisfies } from 'semver';
import { checkTailormapVersion } from '../../../schematics/ng-add/tailormap-version.cjs';

describe('checkTailormapVersion', () => {

  test.each([
    // Built against a release, installed a later release candidate or release of the same major
    [ '^12.9.0', '12.9.0' ],
    [ '^12.9.0', '12.10.0-rc.3' ],
    [ '^12.9.0', '12.10.0' ],
    // Built against a release candidate, installed a later one or the release
    [ '^12.10.0-rc.1', '12.10.0-rc.5' ],
    [ '^12.10.0-rc.1', '12.10.0' ],
    [ '^12.10.0-rc.1', '12.11.0-rc.1' ],
  ])('accepts %s on %s', (required, installed) => {
    expect(checkTailormapVersion(required, installed, satisfies)).toBeNull();
  });

  test.each([
    [ '^12.10.0', '12.10.0-rc.5' ],
    [ '^12.10.0-rc.5', '12.10.0-rc.1' ],
    [ '^12.10.0', '12.9.4' ],
    [ '^12.10.0', '13.0.0' ],
  ])('refuses %s on %s', (required, installed) => {
    expect(checkTailormapVersion(required, installed, satisfies))
      .toBe(`requires Tailormap ${required}, but the installed version is ${installed}`);
  });

  test('accepts any version without a tailormapVersion', () => {
    expect(checkTailormapVersion(undefined, '12.10.0-rc.5', satisfies)).toBeNull();
  });

});
