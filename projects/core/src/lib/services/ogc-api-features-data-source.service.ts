import { inject, Service } from '@angular/core';
import { Store } from '@ngrx/store';
import {
  FeaturesResponseModel, FilterGroupModel, HiddenLayerFunctionality, LayerDetailsModel, OgcApiFeaturesHelper, OgcApiFeaturesService,
  OgcApiGetItemsParams,
} from '@tailormap-viewer/api';
import { FeatureHelper } from '@tailormap-viewer/map';
import { catchError, map, Observable, of, switchMap, throwError } from 'rxjs';
import { DataSourceManagerService } from './data-source-manager.service';
import { DataSourceApiServiceModel, DataSourceLayerModel } from '../models/data-source.model';
import { GetFeaturesParams } from '../models/get-features-param.model';
import { GetLayerDetailsParams } from '../models/get-layer-details-param.model';
import { ExtendedAppLayerModel } from '../map/models';
import { selectOrderedVisibleLayersWithServices } from '../map/state/map.selectors';
import { OgcApiFeaturesErrorHelper } from '../shared/helpers/ogc-api-features-error.helper';
import { OgcApiFeaturesLayerMetadataService } from './ogc-api-features-layer-metadata.service';
import { OgcApiFeaturesLayerHelper } from '../shared/helpers/ogc-api-features-layer.helper';

/**
 * The data source for feature info of layers whose app layer has an OGC API - Features source: the browser reads the features
 * directly from the service. The attribute list of these layers is `OgcApiFeaturesAttributeListService`.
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
  private layerMetadataService = inject(OgcApiFeaturesLayerMetadataService);

  public init(): void {
    this.dataSourceManager.addSource({
      id: OgcApiFeaturesDataSourceService.SOURCE_ID,
      availableLayers$: this.store$.select(selectOrderedVisibleLayersWithServices)
        .pipe(map(OgcApiFeaturesDataSourceService.mapLayersToDataSourceLayers)),
      dataLoader: this,
    });
  }

  /**
   * Only supports a point query (feature info); other requests give no features.
   */
  public getFeatures$(params: GetFeaturesParams): Observable<FeaturesResponseModel> {
    if (params.x === undefined || params.y === undefined || params.distance === undefined) {
      return of(OgcApiFeaturesLayerHelper.emptyResponse());
    }
    return this.getFeatureInfo$(params.layerId, params.x, params.y, params.distance, params.filterGroups)
      .pipe(catchError(error => throwError(() => OgcApiFeaturesErrorHelper.toDataSourceError(error))));
  }

  public getLayerDetails$(params: GetLayerDetailsParams): Observable<LayerDetailsModel | null> {
    return this.layerMetadataService.getLayerMetadata$(params.layerId).pipe(
      map(metadata => metadata?.layerDetails ?? null),
      catchError(error => throwError(() => OgcApiFeaturesErrorHelper.toDataSourceError(error))),
    );
  }

  /**
   * The features whose geometry intersects a circle of radius `distance` around the point (the same circle as the backend uses), or,
   * when the service can't filter on geometry, whose bounding box intersects a square of `distance` around it. Filtered by the filter
   * groups for this layer.
   */
  private getFeatureInfo$(
    layerId: string,
    x: number,
    y: number,
    distance: number,
    filterGroups: FilterGroupModel[] | undefined,
  ): Observable<FeaturesResponseModel> {
    return this.layerMetadataService.getLayerMetadata$(layerId).pipe(
      switchMap(metadata => {
        if (!metadata) {
          return of(OgcApiFeaturesLayerHelper.emptyResponse());
        }
        const { crsParam, spatialGeometryAttribute } = metadata.capabilities;
        const crs = crsParam ?? undefined;
        // The circle and the square are symmetric, so swapping their centre puts them in the axis order of the CRS.
        const [ cx, cy ] = metadata.swapXY ? [ y, x ] : [ x, y ];
        const attributeFilter = OgcApiFeaturesLayerHelper.getFilter(layerId, metadata, filterGroups);
        const bboxOrFilterParams: Partial<OgcApiGetItemsParams> = spatialGeometryAttribute === null
          ? { bbox: [ cx - distance, cy - distance, cx + distance, cy + distance ], bboxCrs: crs, filter: attributeFilter }
          : {
            filter: OgcApiFeaturesDataSourceService.getFeatureInfoFilter(spatialGeometryAttribute, cx, cy, distance, attributeFilter),
            filterCrs: crs,
          };
        return this.ogcApiFeaturesService.getItems$({
          url: metadata.source.url,
          collectionId: metadata.source.collectionId,
          limit: OgcApiFeaturesDataSourceService.FEATURE_INFO_LIMIT,
          crs,
          ...bboxOrFilterParams,
        }).pipe(map(response => {
          const features = OgcApiFeaturesLayerHelper.toFeatureModels(response.features, metadata, 1);
          return {
            ...OgcApiFeaturesLayerHelper.emptyResponse(),
            features,
            columnMetadata: OgcApiFeaturesHelper.getColumnMetadata(metadata.layerDetails, features),
            total: response.numberMatched ?? null,
          };
        }));
      }),
    );
  }

  /**
   * `S_INTERSECTS` of the geometry with a 32-point circle polygon around the point, `AND` the attribute filter of the layer when there
   * is one.
   *
   * @param geometryAttribute The geometry queryable.
   * @param x The first coordinate of the point, in the axis order of the CRS.
   * @param y The second coordinate of the point, in the axis order of the CRS.
   * @param distance The radius of the circle, in map units.
   * @param attributeFilter The CQL2 text filter of the layer, if any.
   */
  private static getFeatureInfoFilter(geometryAttribute: string, x: number, y: number, distance: number, attributeFilter: string | undefined): string {
    const spatialFilter = `S_INTERSECTS(${geometryAttribute},${FeatureHelper.createCirclePolygonWkt(x, y, distance)})`;
    return attributeFilter ? `${spatialFilter} AND (${attributeFilter})` : spatialFilter;
  }

  private static mapLayersToDataSourceLayers(layers: ExtendedAppLayerModel[]): DataSourceLayerModel[] {
    return layers
      .filter(l => !!l.ogcApiFeatures && !l.hiddenFunctionality?.includes(HiddenLayerFunctionality.featureInfo))
      .map(l => ({
        id: l.id,
        layerName: l.layerName,
        title: l.title || l.layerName,
        // Without attributes and not filterable, because the source doesn't answer bbox queries: snapping and the spatial filter
        // don't use it. Copying features to the drawing does, through feature info.
        hasAttributes: false,
        filterable: false,
        featureInfo: true,
      }));
  }

}
