import { inject, Service } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Store } from '@ngrx/store';
import {
  FeaturesResponseModel, HiddenLayerFunctionality, LayerDetailsModel, OGC_API_CRS84, OgcApiFeatureCollectionModel,
  OGC_API_FEATURES_CONFORMANCE, OgcApiFeaturesHelper, OgcApiFeaturesLayerSourceModel, OgcApiFeaturesService,
} from '@tailormap-viewer/api';
import { FeatureHelper, MapService } from '@tailormap-viewer/map';
import { catchError, combineLatest, forkJoin, map, Observable, of, switchMap, take, throwError } from 'rxjs';
import { DataSourceManagerService } from '../data-source-manager.service';
import { DataSourceApiServiceModel, DataSourceLayerModel } from '../../models/data-source.model';
import { GetFeaturesParams } from '../../models/get-features-param.model';
import { GetLayerDetailsParams } from '../../models/get-layer-details-param.model';
import { ExtendedAppLayerModel } from '../../map/models';
import { selectLayers, selectOrderedVisibleLayersWithServices } from '../../map/state/map.selectors';
import { DataSourceError } from '../../models/data-source-error.model';
import { OgcApiFeaturesErrorHelper } from './ogc-api-features-error.helper';

interface LayerMetadata {
  source: OgcApiFeaturesLayerSourceModel;
  projectionCode: string;
  /**
   * The CRS URI to send as `crs` and `bbox-crs`, or null for a CRS84 map on a service without Part 2, where CRS84 is the default.
   */
  crsParam: string | null;
  layerDetails: LayerDetailsModel;
}

/**
 * A data source for layers whose app layer has an OGC API - Features source: the browser reads the features directly from the
 * service.
 */
@Service()
export class OgcApiFeaturesDataSourceService implements DataSourceApiServiceModel {

  public static readonly SOURCE_ID = 'tm-ogc-api-features';

  /**
   * The same number of features as WMS GetFeatureInfo gives.
   */
  private static readonly FEATURE_INFO_LIMIT = 10;

  private store$ = inject(Store);
  private dataSourceManager = inject(DataSourceManagerService);
  private ogcApiFeaturesService = inject(OgcApiFeaturesService);
  private mapService = inject(MapService);

  public init(): void {
    this.dataSourceManager.addSource({
      id: OgcApiFeaturesDataSourceService.SOURCE_ID,
      availableLayers$: this.store$.select(selectOrderedVisibleLayersWithServices)
        .pipe(map(OgcApiFeaturesDataSourceService.mapLayersToDataSourceLayers)),
      dataLoader: this,
    });
  }

  /**
   * Only point queries (feature info) are supported. Other requests give no features.
   */
  public getFeatures$(params: GetFeaturesParams): Observable<FeaturesResponseModel> {
    const { x, y, distance } = params;
    if (x === undefined || y === undefined || distance === undefined) {
      return of(OgcApiFeaturesDataSourceService.emptyResponse());
    }
    return this.getLayerMetadata$(params.layerId).pipe(
      switchMap(metadata => {
        if (!metadata) {
          return of(OgcApiFeaturesDataSourceService.emptyResponse());
        }
        const crs = metadata.crsParam ?? undefined;
        return this.ogcApiFeaturesService.getItems$({
          url: metadata.source.url,
          collectionId: metadata.source.collectionId,
          limit: OgcApiFeaturesDataSourceService.FEATURE_INFO_LIMIT,
          bbox: [ x - distance, y - distance, x + distance, y + distance ],
          bboxCrs: crs,
          crs,
        }).pipe(map(response => OgcApiFeaturesDataSourceService.toFeaturesResponse(response, metadata)));
      }),
      catchError(error => throwError(() => OgcApiFeaturesErrorHelper.toDataSourceError(error))),
    );
  }

  public getLayerDetails$(params: GetLayerDetailsParams): Observable<LayerDetailsModel | null> {
    return this.getLayerMetadata$(params.layerId).pipe(
      map(metadata => metadata?.layerDetails ?? null),
      catchError(error => throwError(() => OgcApiFeaturesErrorHelper.toDataSourceError(error))),
    );
  }

  /**
   * The metadata requests are cached by `OgcApiFeaturesService`, so this makes no requests after the first use of a layer.
   */
  private getLayerMetadata$(layerId: string): Observable<LayerMetadata | null> {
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

  private loadLayerMetadata$(layerId: string, source: OgcApiFeaturesLayerSourceModel, projectionCode: string): Observable<LayerMetadata> {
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
      map(([ conformance, collection, queryables ]) => {
        const crsUri = OgcApiFeaturesHelper.getCrsUri(projectionCode);
        const hasCrsPart = conformance.conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.CRS);
        const crsSupported = !!crsUri && (collection.crs
          ? collection.crs.includes(crsUri)
          : !hasCrsPart && crsUri === OGC_API_CRS84);
        if (!crsSupported) {
          throw new DataSourceError(OgcApiFeaturesErrorHelper.CRS_NOT_SUPPORTED);
        }
        return {
          source,
          projectionCode,
          // A service without Part 2 may refuse the `crs` parameters as unknown, so leave them out when the default is right.
          crsParam: !hasCrsPart && crsUri === OGC_API_CRS84 ? null : crsUri,
          layerDetails: OgcApiFeaturesHelper.getLayerDetails(layerId, collectionId, queryables),
        };
      }),
    );
  }

  private static toFeaturesResponse(response: OgcApiFeatureCollectionModel, metadata: LayerMetadata): FeaturesResponseModel {
    const features = (response.features ?? []).map((feature, index) => {
      const featureModel = OgcApiFeaturesHelper.getFeatureModel(feature, `${metadata.source.collectionId}.1.${index}`);
      return {
        ...featureModel,
        ...(feature.geometry ? { geometry: FeatureHelper.geoJsonToWkt(feature.geometry) } : {}),
        crs: metadata.projectionCode,
      };
    });
    return {
      features,
      columnMetadata: OgcApiFeaturesHelper.getColumnMetadata(metadata.layerDetails, features),
      total: response.numberMatched ?? null,
      page: null,
      pageSize: null,
      template: null,
    };
  }

  private static emptyResponse(): FeaturesResponseModel {
    return { features: [], columnMetadata: [], total: null, page: null, pageSize: null, template: null };
  }

  private static mapLayersToDataSourceLayers(layers: ExtendedAppLayerModel[]): DataSourceLayerModel[] {
    return layers
      .filter(l => !!l.ogcApiFeatures && !l.hiddenFunctionality?.includes(HiddenLayerFunctionality.featureInfo))
      .map(l => ({
        id: l.id,
        layerName: l.layerName,
        title: l.title || l.layerName,
        // Without attributes and not filterable, so snapping, the spatial filter and copying features don't use this source.
        hasAttributes: false,
        filterable: false,
        featureInfo: true,
      }));
  }

}
