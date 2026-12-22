import { inject, Service } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Store } from '@ngrx/store';
import {
  OGC_API_CRS84, OgcApiCollectionModel, OgcApiFeaturesHelper, OgcApiFeaturesLayerSourceModel, OgcApiFeaturesService,
} from '@tailormap-viewer/api';
import { MapService, ProjectionsHelper } from '@tailormap-viewer/map';
import { catchError, combineLatest, forkJoin, map, Observable, of, switchMap, take, throwError } from 'rxjs';
import { selectLayers } from '../map/state/map.selectors';
import { DataSourceError } from '../models/data-source-error.model';
import { OgcApiFeaturesErrorHelper } from '../shared/helpers/ogc-api-features-error.helper';
import { OgcApiFeaturesLayerMetadataModel } from '../models/ogc-api-features-layer-metadata.model';

/**
 * Loads the metadata of a layer with an OGC API - Features source: its conformance, collection and queryables.
 */
@Service()
export class OgcApiFeaturesLayerMetadataService {

  /**
   * In the `crs` of a collection: the CRS list of `/collections` (OGC API - Features Part 2).
   */
  private static readonly GLOBAL_CRS_REFERENCE = '#/crs';

  private store$ = inject(Store);
  private ogcApiFeaturesService = inject(OgcApiFeaturesService);
  private mapService = inject(MapService);

  /**
   * The metadata of the layer, or null when the layer has no OGC API - Features source. Fails with a `DataSourceError` when the
   * collection doesn't exist or doesn't support the map CRS. The requests are cached by `OgcApiFeaturesService`, so this makes no
   * requests after the first use of a layer.
   */
  public getLayerMetadata$(layerId: string): Observable<OgcApiFeaturesLayerMetadataModel | null> {
    return combineLatest([
      this.store$.select(selectLayers),
      this.mapService.getProjectionCode$(),
    ]).pipe(
      take(1),
      switchMap(([ layers, projectionCode ]) => {
        const source = layers.find(l => l.id === layerId)?.ogcApiFeatures;
        if (!source) {
          return of(null);
        }
        return this.loadLayerMetadata$(layerId, source, projectionCode);
      }),
    );
  }

  private loadLayerMetadata$(
    layerId: string,
    source: OgcApiFeaturesLayerSourceModel,
    projectionCode: string,
  ): Observable<OgcApiFeaturesLayerMetadataModel> {
    const { url, collectionId } = source;
    return forkJoin([
      this.ogcApiFeaturesService.getConformance$(url),
      this.ogcApiFeaturesService.getCollection$(url, collectionId).pipe(
        catchError(error => throwError(() => error instanceof HttpErrorResponse && error.status === 404
          ? OgcApiFeaturesErrorHelper.getCollectionNotFoundError(collectionId)
          : error)),
      ),
      this.ogcApiFeaturesService.getQueryables$(url, collectionId),
    ]).pipe(
      switchMap(([ conformance, collection, queryables ]) => this.getCollectionCrs$(url, collection).pipe(
        map(collectionCrs => {
          const layerDetails = OgcApiFeaturesHelper.getLayerDetails(layerId, collectionId, queryables);
          const capabilities = OgcApiFeaturesHelper.getCollectionCapabilities(
            conformance.conformsTo, collectionCrs, queryables, layerDetails, projectionCode,
          );
          if (!capabilities) {
            throw new DataSourceError(OgcApiFeaturesErrorHelper.CRS_NOT_SUPPORTED);
          }
          return {
            source,
            projectionCode,
            swapXY: capabilities.crsParam !== null && capabilities.crsParam !== OGC_API_CRS84 && ProjectionsHelper.isNorthingFirst(projectionCode),
            layerDetails,
            capabilities,
          };
        }),
      )),
    );
  }

  /**
   * The CRS URIs of the collection, or undefined when it lists none. A collection may list `#/crs` for the CRS list of
   * `/collections`, which is then added.
   */
  private getCollectionCrs$(url: string, collection: OgcApiCollectionModel): Observable<string[] | undefined> {
    const crs = collection.crs;
    if (!crs?.includes(OgcApiFeaturesLayerMetadataService.GLOBAL_CRS_REFERENCE)) {
      return of(crs);
    }
    return this.ogcApiFeaturesService.getCollections$(url).pipe(
      map(collections => [
        ...crs.filter(c => c !== OgcApiFeaturesLayerMetadataService.GLOBAL_CRS_REFERENCE),
        ...(collections.crs ?? []),
      ]),
    );
  }

}
