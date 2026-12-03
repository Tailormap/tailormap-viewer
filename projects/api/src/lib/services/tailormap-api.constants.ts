/**
 * Returns the path the application is deployed on, without the locale subdirectory added by a localized build, always ending with a
 * slash. For example `/` for a normal deployment, or `/pull-request/123/branch-name/` when built with that `--base-href`.
 *
 * A localized build (`ng build --localize`) puts each locale in a subdirectory and sets the `<base href>` to the base href passed to the
 * build plus the locale, for example `/pull-request/123/branch-name/nl/`. The API is served on the same path as the application (directly
 * by the tailormap-api or through a reverse proxy which strips the path prefix), so it is relative to the base href without the locale.
 */
export const getApplicationBasePath = (): string => {
  if (typeof document === 'undefined' || !document.baseURI) {
    return '/';
  }
  let path = new URL(document.baseURI).pathname;
  if (!path.endsWith('/')) {
    // A base URI without a trailing slash refers to a file, use its directory
    path = path.substring(0, path.lastIndexOf('/') + 1);
  }
  const locale = (globalThis as { $localize?: { locale?: string } }).$localize?.locale;
  if (locale && path.endsWith(`/${locale}/`)) {
    path = path.substring(0, path.length - locale.length - 1);
  }
  return path;
};

export class TailormapApiConstants {
  public static BASE_URL = `${getApplicationBasePath()}api`;
  public static LOGIN_URL = `${TailormapApiConstants.BASE_URL}/login`;
  public static LOGOUT_URL = `${TailormapApiConstants.BASE_URL}/logout`;
  public static UNAUTHORIZED_URL = `${TailormapApiConstants.BASE_URL}/unauthorized`;
  public static XSRF_COOKIE_NAME = 'XSRF-TOKEN';
  public static XSRF_HEADER_NAME = 'X-XSRF-TOKEN';
}
