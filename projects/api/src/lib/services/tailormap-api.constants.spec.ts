import { afterEach, describe, expect, test, vi } from 'vitest';
import { getApplicationBasePath } from './tailormap-api.constants';

describe('getApplicationBasePath', () => {

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const setup = (baseURI: string, locale?: string) => {
    vi.spyOn(document, 'baseURI', 'get').mockReturnValue(baseURI);
    vi.stubGlobal('$localize', locale ? { locale } : undefined);
  };

  test.each([
    [ 'http://localhost/', undefined, '/' ],
    [ 'http://localhost/', 'nl', '/' ],
    [ 'http://localhost/nl/', 'nl', '/' ],
    [ 'http://localhost/en/', 'en', '/' ],
    [ 'https://example.com/pull-request/123/branch-name/nl/', 'nl', '/pull-request/123/branch-name/' ],
    [ 'https://example.com/pull-request/123/branch-name/', undefined, '/pull-request/123/branch-name/' ],
    [ 'https://example.com/pull-request/123/branch-name/de/', 'nl', '/pull-request/123/branch-name/de/' ],
    [ 'https://example.com/app/index.html', undefined, '/app/' ],
    [ 'https://example.com/nlx/', 'nl', '/nlx/' ],
  ])('base URI %s with locale %s gives %s', (baseURI, locale, expected) => {
    setup(baseURI, locale);
    expect(getApplicationBasePath()).toEqual(expected);
  });

});
