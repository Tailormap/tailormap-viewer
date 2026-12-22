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

/** Only provides feature info. The attribute list of these layers is `OgcApiFeaturesAttributeListService`. */
@Service()
export class OgcApiFeaturesDataSourceService implements DataSourceApiServiceModel {

  public static readonly SOURCE_ID = 'tm-ogc-api-features';

  /** The same number of features as WMS GetFeatureInfo gives. */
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

  /** Only supports a point query (feature info); other requests give no features. */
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
   * Searches in a circle around the point (the same as the backend uses), or, when the service can't filter on geometry, for bounding
   * boxes that intersect a square around it.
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

  /** `x` and `y` are in the axis order of the CRS. */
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
        // The source doesn't answer bbox queries, so snapping and the spatial filter must not use these layers.
        hasAttributes: false,
        filterable: false,
        featureInfo: true,
      }));
  }

}
