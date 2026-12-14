import { EnvironmentProviders, Provider, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptorsFromDi, withXhr, withXsrfConfiguration } from '@angular/common/http';
import { EnvironmentConfigModel, TailormapApiConstants } from '@tailormap-viewer/api';
import { provideCore } from '../core.providers';

/** The `environment` object of a Tailormap application (projects/app/src/environments/environment.ts). */
export interface TailormapEnvironment extends EnvironmentConfigModel {
  /**
   * Providers that differ per build, e.g. store devtools in development, or the providers `tm-link-libraries`
   * adds for linked libraries.
   */
  providers?: Array<Provider | EnvironmentProviders>;
}

/**
 * All application providers a Tailormap application needs: zone change detection, the viewer core, the environment's
 * providers and the HTTP client with the XSRF settings of the Tailormap API. An app's main.ts is then:
 *
 * ```ts
 * bootstrapApplication(TailormapRootComponent, {
 *   providers: [
 *     provideTailormap(environment),
 *     provideMyExtension(),
 *   ],
 * }).catch(error => console.error(error));
 * ```
 *
 * main.ts keeps the `bootstrapApplication()` call with a literal `providers` array, because `ng add` of an extension
 * library (`addRootProvider()` from `@schematics/angular`) adds its `provideX()` call there. Extension providers come
 * after this one, so for a single-value token an extension overrides the core.
 *
 * The environment's providers come after the core for the same reason: `provideStoreDevtools()` only connects to the
 * Redux DevTools extension if it overrides the `StateObservable` and `ReducerManagerDispatcher` tokens that
 * `provideStore()` in the core provides, and libraries linked with `tm-link-libraries` must be able to override the
 * core like an extension added with `ng add`.
 */
export function provideTailormap(environment: TailormapEnvironment): Array<Provider | EnvironmentProviders> {
  return [
    provideZoneChangeDetection(),
    ...provideCore({
      production: environment.production,
      viewerBaseUrl: environment.viewerBaseUrl,
    }),
    ...(environment.providers ?? []),
    provideHttpClient(withXhr(), withInterceptorsFromDi(), withXsrfConfiguration({
      cookieName: TailormapApiConstants.XSRF_COOKIE_NAME,
      headerName: TailormapApiConstants.XSRF_HEADER_NAME,
    })),
  ];
}
