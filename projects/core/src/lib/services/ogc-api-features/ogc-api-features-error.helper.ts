import { HttpErrorResponse } from '@angular/common/http';
import { DataSourceError } from '../../models/data-source-error.model';

/**
 * Turns failures of an OGC API - Features service into a `DataSourceError` with a message for the user.
 */
export class OgcApiFeaturesErrorHelper {

  public static readonly NOT_REACHABLE =
    $localize `:@@core.ogc-api-features.error-not-reachable:The feature service could not be reached (CORS or network).`;
  public static readonly CRS_NOT_SUPPORTED =
    $localize `:@@core.ogc-api-features.error-crs-not-supported:This layer's feature service doesn't support the map projection.`;
  public static readonly OTHER_ORIGIN =
    $localize `:@@core.ogc-api-features.error-other-origin:The feature service returned a link to another address. Check the 'Proxy Base URL' of the service.`;
  public static readonly GENERAL =
    $localize `:@@core.ogc-api-features.error-general:Failed to load features from the feature service.`;

  public static getCollectionNotFoundError(collectionId: string): DataSourceError {
    return new DataSourceError($localize `:@@core.ogc-api-features.error-collection-not-found:Collection ${collectionId}:COLLECTION_ID: not found.`);
  }

  /**
   * A `DataSourceError` is passed on as is. For an OGC API error response (JSON with `title` and `detail`) the message is the `detail`,
   * otherwise the first line of the `title`: GeoServer puts a stack trace after it.
   */
  public static toDataSourceError(error: unknown): DataSourceError {
    if (error instanceof DataSourceError) {
      return error;
    }
    if (!(error instanceof HttpErrorResponse)) {
      return new DataSourceError(OgcApiFeaturesErrorHelper.GENERAL);
    }
    if (error.status === 0) {
      return new DataSourceError(OgcApiFeaturesErrorHelper.NOT_REACHABLE);
    }
    const body: unknown = error.error;
    if (body && typeof body === 'object') {
      const { detail, title } = body as { detail?: unknown; title?: unknown };
      const message = typeof detail === 'string' && detail.trim()
        ? detail.trim()
        : (typeof title === 'string' ? title.split('\n')[0].trim() : '');
      if (message) {
        return new DataSourceError(message);
      }
    }
    return new DataSourceError(OgcApiFeaturesErrorHelper.GENERAL);
  }

}
