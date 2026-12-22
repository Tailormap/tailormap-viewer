import { inject, Service } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Store } from '@ngrx/store';
import {
  AttributeTypeHelper, ColumnMetadataModel, FeatureModel, FilterGroupModel, FeaturesResponseModel, HiddenLayerFunctionality, LayerDetailsModel, LayerExtractCapabilitiesModel,
  OGC_API_CRS84, OgcApiCollectionModel, OgcApiFeatureCollectionModel, OgcApiFeatureModel, OGC_API_FEATURES_CONFORMANCE, OgcApiFeaturesHelper,
  OgcApiFeaturesLayerSourceModel, OgcApiFeaturesService, OgcApiGetItemsParams, Sortorder, UniqueValuesResponseModel,
} from '@tailormap-viewer/api';
import { FeatureHelper, MapService, ProjectionsHelper } from '@tailormap-viewer/map';
import { catchError, combineLatest, forkJoin, map, Observable, of, switchMap, take, throwError } from 'rxjs';
import { DataSourceManagerService } from '../data-source-manager.service';
import { DataSourceApiServiceModel, DataSourceLayerModel } from '../../models/data-source.model';
import { GetFeaturesParams } from '../../models/get-features-param.model';
import { GetLayerDetailsParams } from '../../models/get-layer-details-param.model';
import { ExtendedAppLayerModel } from '../../map/models';
import { selectLayers, selectOrderedVisibleLayersWithServices } from '../../map/state/map.selectors';
import { DataSourceError } from '../../models/data-source-error.model';
import { OgcApiFeaturesErrorHelper } from './ogc-api-features-error.helper';
import { AttributeListManagerService } from '../../components/attribute-list/services/attribute-list-manager.service';
import {
  AttributeListApiServiceModel, DownloadLayerExtractResponse, GetLayerExtractCapabilitiesParams, GetUniqueValuesParams,
} from '../../components/attribute-list/models/attribute-list-api-service.model';
import { AttributeListCapabilitiesModel } from '../../components/attribute-list/models/attribute-list-capabilities.model';
import { DEFAULT_ATTRIBUTE_LIST_CONFIG } from '../../components/attribute-list/models/attribute-list-config.model';
import { TabModel } from '../../components/attribute-list/models/attribute-list-source.model';
import { Cql2TextFilterCapabilities, CqlFilterHelper } from '../../filter/helpers/cql-filter.helper';

interface LayerMetadata {
  source: OgcApiFeaturesLayerSourceModel;
  projectionCode: string;
  /**
   * The CRS URI to send as `crs`, `bbox-crs` and `filter-crs`, or null for a CRS84 map on a service without Part 2, where CRS84 is the default.
   */
  crsParam: string | null;
  /**
   * Whether the CRS of `crsParam` has northing first. The service then uses that axis order for coordinates, so they are swapped
   * to and from the easting first map coordinates.
   */
  swapXY: boolean;
  layerDetails: LayerDetailsModel;
  /**
   * The queryables can be filtered when the service supports basic CQL2 text filters on items; otherwise nothing can be filtered.
   */
  filterCapabilities: Cql2TextFilterCapabilities;
  /**
   * The geometry queryable that feature info intersects with a circle around the click (CQL2 `S_INTERSECTS` with a polygon), or null
   * when the service can't filter on it; feature info then asks for the features whose bounding box intersects a square (`bbox`).
   */
  spatialGeometryAttribute: string | null;
  /**
   * The queryables when the service supports `sortby`, otherwise none.
   */
  sortableAttributes: string[];
}

/**
 * The attribute list paging of a layer. The service pages by `next` links (PDOK uses cursors), so the URL of a page is only known
 * after the page before it has been loaded.
 */
interface LayerPaging {
  /**
   * The request parameters of page 1, including the filter and the sort. When they change, the stored links are no longer valid.
   */
  queryKey: string;
  /**
   * The URL of each page after page 1, from the `next` link of the page before it.
   */
  pageLinks: Map<number, string>;
  /**
   * The number of features before each page that has been loaded or has a `next` link to it. A service may return fewer features
   * than the limit, so this is counted from the pages loaded, not computed from the limit.
   */
  pageOffsets: Map<number, number>;
  /**
   * The features of the last page loaded. The row a user clicks is on it, so a highlight needs no request.
   */
  currentFeatures: FeatureModel[];
}

/**
 * A data source for layers whose app layer has an OGC API - Features source: the browser reads the features directly from the
 * service.
 */
@Service()
export class OgcApiFeaturesDataSourceService implements DataSourceApiServiceModel, AttributeListApiServiceModel {

  public static readonly SOURCE_ID = 'tm-ogc-api-features';

  /**
   * The same number of features as WMS GetFeatureInfo gives.
   */
  private static readonly FEATURE_INFO_LIMIT = 10;

  /**
   * In the `crs` of a collection: the CRS list of `/collections` (OGC API - Features Part 2).
   */
  private static readonly GLOBAL_CRS_REFERENCE = '#/crs';

  private store$ = inject(Store);
  private dataSourceManager = inject(DataSourceManagerService);
  private ogcApiFeaturesService = inject(OgcApiFeaturesService);
  private mapService = inject(MapService);
  private attributeListManager = inject(AttributeListManagerService);

  private paging = new Map<string, LayerPaging>();
  /**
   * Per layer, the properties of the first features loaded for the attribute list that aren't queryables. They are kept, so the
   * columns don't change while paging.
   */
  private extraColumns = new Map<string, ColumnMetadataModel[]>();

  /**
   * Registers this service in the data source manager (feature info) and the attribute list manager. Call it after the attribute
   * list state is provided: the attribute list manager selects that state as soon as it is created.
   */
  public init(): void {
    this.dataSourceManager.addSource({
      id: OgcApiFeaturesDataSourceService.SOURCE_ID,
      availableLayers$: this.store$.select(selectOrderedVisibleLayersWithServices)
        .pipe(map(OgcApiFeaturesDataSourceService.mapLayersToDataSourceLayers)),
      dataLoader: this,
    });
    this.attributeListManager.addAttributeListSource({
      id: OgcApiFeaturesDataSourceService.SOURCE_ID,
      tabs$: this.store$.select(selectOrderedVisibleLayersWithServices)
        .pipe(map(OgcApiFeaturesDataSourceService.mapLayersToTabs)),
      dataLoader: this,
    });
  }

  /**
   * Supports a single feature (`__fid`), a point query (feature info) and a page of the attribute list. A request with a `bbox` gives
   * no features.
   */
  public getFeatures$(params: GetFeaturesParams): Observable<FeaturesResponseModel> {
    let response$: Observable<FeaturesResponseModel>;
    if (params.__fid !== undefined) {
      response$ = this.getFeatureById$(params.layerId, params.__fid);
    } else if (params.x !== undefined && params.y !== undefined && params.distance !== undefined) {
      response$ = this.getFeatureInfo$(params.layerId, params.x, params.y, params.distance, params.filterGroups);
    } else if (params.bbox) {
      response$ = of(OgcApiFeaturesDataSourceService.emptyResponse());
    } else {
      response$ = this.getPage$(params);
    }
    return response$.pipe(catchError(error => throwError(() => OgcApiFeaturesErrorHelper.toDataSourceError(error))));
  }

  /**
   * When the layer metadata can't be loaded, nothing can be filtered or sorted; the attribute list shows the error when it loads the
   * features.
   */
  public getCapabilities$(layerId: string): Observable<AttributeListCapabilitiesModel> {
    return this.getLayerMetadata$(layerId).pipe(
      catchError(() => of(null)),
      map(metadata => ({
        sortableAttributes: metadata?.sortableAttributes ?? [],
        filterableAttributes: metadata?.filterCapabilities.filterableAttributes ?? [],
        caseInsensitiveFilter: metadata?.filterCapabilities.caseInsensitiveFilter ?? false,
        jumpToPage: false,
        uniqueValues: false,
      })),
    );
  }

  public getLayerExtractCapabilities$(_params: GetLayerExtractCapabilitiesParams): Observable<LayerExtractCapabilitiesModel> {
    return of({ outputFormats: [] });
  }

  public startLayerExtract$(): Observable<DownloadLayerExtractResponse | null> {
    return throwError(() => new DataSourceError(OgcApiFeaturesErrorHelper.GENERAL));
  }

  public downloadLayerExtract$(): Observable<DownloadLayerExtractResponse | null> {
    return throwError(() => new DataSourceError(OgcApiFeaturesErrorHelper.GENERAL));
  }

  /**
   * Not supported: the capabilities say so, so the filter dialog doesn't offer "choose values".
   */
  public getUniqueValues$(_params: GetUniqueValuesParams): Observable<UniqueValuesResponseModel> {
    return of({ values: [], filterApplied: false });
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
    return this.getLayerMetadata$(layerId).pipe(
      switchMap(metadata => {
        if (!metadata) {
          return of(OgcApiFeaturesDataSourceService.emptyResponse());
        }
        const crs = metadata.crsParam ?? undefined;
        // The circle and the square are symmetric, so swapping their centre puts them in the axis order of the CRS.
        const [ cx, cy ] = metadata.swapXY ? [ y, x ] : [ x, y ];
        const attributeFilter = OgcApiFeaturesDataSourceService.getFilter(layerId, metadata, filterGroups);
        const bboxOrFilterParams: Partial<OgcApiGetItemsParams> = metadata.spatialGeometryAttribute === null
          ? { bbox: [ cx - distance, cy - distance, cx + distance, cy + distance ], bboxCrs: crs, filter: attributeFilter }
          : {
            filter: OgcApiFeaturesDataSourceService.getFeatureInfoFilter(metadata.spatialGeometryAttribute, cx, cy, distance, attributeFilter),
            filterCrs: crs,
          };
        return this.ogcApiFeaturesService.getItems$({
          url: metadata.source.url,
          collectionId: metadata.source.collectionId,
          limit: OgcApiFeaturesDataSourceService.FEATURE_INFO_LIMIT,
          crs,
          ...bboxOrFilterParams,
        }).pipe(map(response => {
          const features = OgcApiFeaturesDataSourceService.toFeatureModels(response.features, metadata, 1);
          return {
            ...OgcApiFeaturesDataSourceService.emptyResponse(),
            features,
            columnMetadata: OgcApiFeaturesHelper.getColumnMetadata(metadata.layerDetails, features),
            total: response.numberMatched ?? null,
          };
        }));
      }),
    );
  }

  /**
   * Looks in the current attribute list page first, because the attribute list asks for the feature of a clicked row, and a feature
   * without a GeoJSON `id` can't be fetched.
   */
  private getFeatureById$(layerId: string, fid: string): Observable<FeaturesResponseModel> {
    const feature = this.paging.get(layerId)?.currentFeatures.find(f => f.__fid === fid);
    if (feature) {
      return of({ ...OgcApiFeaturesDataSourceService.emptyResponse(), features: [feature] });
    }
    return this.getLayerMetadata$(layerId).pipe(
      switchMap(metadata => {
        if (!metadata) {
          return of(OgcApiFeaturesDataSourceService.emptyResponse());
        }
        const { url, collectionId } = metadata.source;
        return this.ogcApiFeaturesService.getItem$(url, collectionId, fid, metadata.crsParam ?? undefined).pipe(
          map(item => ({
            ...OgcApiFeaturesDataSourceService.emptyResponse(),
            features: OgcApiFeaturesDataSourceService.toFeatureModels([item], metadata, 1, fid),
          })),
        );
      }),
    );
  }

  /**
   * Page 1 is built from the parameters, a later page is loaded from the `next` link of the page before it. Whether there is a next
   * page is decided by that link, not by the number of features: a service may return fewer features than the limit (its maximum).
   * The attribute list treats a page shorter than the page size as the last page, so with a `next` link the page size is the number of
   * features on the page. The last page gets the size of the page before it, so the paginator range follows on from that page.
   * Without a `next` link and without `numberMatched`, the total is given, counted from the pages loaded, so a full last page also
   * ends the list.
   */
  private getPage$(params: GetFeaturesParams): Observable<FeaturesResponseModel> {
    const layerId = params.layerId;
    const page = params.page ?? 1;
    const limit = params.pageSize ?? DEFAULT_ATTRIBUTE_LIST_CONFIG.pageSize;
    return this.getLayerMetadata$(layerId).pipe(
      switchMap(metadata => {
        if (!metadata) {
          return of(OgcApiFeaturesDataSourceService.emptyResponse());
        }
        const itemsParams: OgcApiGetItemsParams = {
          url: metadata.source.url,
          collectionId: metadata.source.collectionId,
          limit,
          crs: metadata.crsParam ?? undefined,
          filter: OgcApiFeaturesDataSourceService.getFilter(layerId, metadata, params.filterGroups),
          sortby: OgcApiFeaturesDataSourceService.getSortby(metadata.sortableAttributes, params.sortBy, params.sortOrder),
        };
        const paging = this.getPaging(layerId, JSON.stringify(itemsParams));
        const itemsUrl = OgcApiFeaturesService.getItemsUrl(itemsParams.url, itemsParams.collectionId);
        return this.getItemsForPage$(itemsParams, paging, page).pipe(
          map(response => {
            const nextLink = OgcApiFeaturesHelper.getNextLink(response.links, itemsUrl);
            const features = OgcApiFeaturesDataSourceService.toFeatureModels(response.features, metadata, page);
            const offset = paging.pageOffsets.get(page) ?? (page - 1) * limit;
            Array.from(paging.pageLinks.keys()).filter(p => p > page).forEach(p => paging.pageLinks.delete(p));
            Array.from(paging.pageOffsets.keys()).filter(p => p > page).forEach(p => paging.pageOffsets.delete(p));
            if (nextLink) {
              paging.pageLinks.set(page + 1, nextLink);
              paging.pageOffsets.set(page + 1, offset + features.length);
            }
            paging.currentFeatures = features;
            const previousOffset = paging.pageOffsets.get(page - 1);
            const lastPageSize = previousOffset === undefined ? limit : offset - previousOffset;
            return {
              features,
              columnMetadata: this.getAttributeListColumns(layerId, metadata.layerDetails, features),
              total: response.numberMatched ?? (nextLink ? null : offset + features.length),
              page,
              pageSize: nextLink ? features.length : lastPageSize,
              template: null,
            };
          }),
        );
      }),
    );
  }

  private getItemsForPage$(
    itemsParams: OgcApiGetItemsParams,
    paging: LayerPaging,
    page: number,
  ): Observable<OgcApiFeatureCollectionModel> {
    if (page <= 1) {
      return this.ogcApiFeaturesService.getItems$(itemsParams);
    }
    const link = paging.pageLinks.get(page);
    if (!link) {
      return throwError(() => new DataSourceError(OgcApiFeaturesErrorHelper.GENERAL));
    }
    // Also refuses an `http` link on an `https` service, which the browser would block anyway.
    if (new URL(link).origin !== new URL(itemsParams.url).origin) {
      return throwError(() => new DataSourceError(OgcApiFeaturesErrorHelper.OTHER_ORIGIN));
    }
    return this.ogcApiFeaturesService.getItemsByUrl$(link);
  }

  private getPaging(layerId: string, queryKey: string): LayerPaging {
    let paging = this.paging.get(layerId);
    if (!paging || paging.queryKey !== queryKey) {
      paging = { queryKey, pageLinks: new Map(), pageOffsets: new Map([[ 1, 0 ]]), currentFeatures: [] };
      this.paging.set(layerId, paging);
    }
    return paging;
  }

  /**
   * The queryables, then the other properties of the first page with features. Those extra columns are then kept for the layer.
   */
  private getAttributeListColumns(layerId: string, layerDetails: LayerDetailsModel, features: FeatureModel[]): ColumnMetadataModel[] {
    const columns = OgcApiFeaturesHelper.getColumnMetadata(layerDetails, []);
    let extraColumns = this.extraColumns.get(layerId);
    if (!extraColumns) {
      extraColumns = OgcApiFeaturesHelper.getColumnMetadata(layerDetails, features).slice(columns.length);
      if (features.length > 0) {
        this.extraColumns.set(layerId, extraColumns);
      }
    }
    return [ ...columns, ...extraColumns ];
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
      switchMap(([ conformance, collection, queryables ]) => this.getCollectionCrs$(url, collection).pipe(
        map(collectionCrs => ({ conformance, collectionCrs, queryables })),
      )),
      map(({ conformance, collectionCrs, queryables }) => {
        const conformsTo = conformance.conformsTo;
        const canFilter = [
          OGC_API_FEATURES_CONFORMANCE.FILTER,
          OGC_API_FEATURES_CONFORMANCE.FEATURES_FILTER,
          OGC_API_FEATURES_CONFORMANCE.CQL2_TEXT,
          OGC_API_FEATURES_CONFORMANCE.BASIC_CQL2,
        ].every(c => conformsTo.includes(c));
        const layerDetails = OgcApiFeaturesHelper.getLayerDetails(layerId, collectionId, queryables);
        // The attributes are the queryables, plus a geometry attribute when there is no geometry queryable. Geometries can't be
        // filtered (the filter helper only compares attributes with values) and aren't sorted on.
        const nonGeometryAttributes = layerDetails.attributes.filter(a => !AttributeTypeHelper.isGeometryType(a.type)).map(a => a.name);
        const canFilterOnGeometry = canFilter
          && (conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.BASIC_SPATIAL_FUNCTIONS_PLUS)
            || conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.SPATIAL_FUNCTIONS))
          // Not a queryable when the layer details added the `geometry` attribute because there is no geometry queryable.
          && Object.hasOwn(queryables.properties, layerDetails.geometryAttribute);
        const crsUri = OgcApiFeaturesHelper.getCrsUri(projectionCode);
        const hasCrsPart = conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.CRS);
        const crsSupported = !!crsUri && (collectionCrs
          ? collectionCrs.includes(crsUri)
          : !hasCrsPart && crsUri === OGC_API_CRS84);
        if (!crsSupported) {
          throw new DataSourceError(OgcApiFeaturesErrorHelper.CRS_NOT_SUPPORTED);
        }
        return {
          source,
          projectionCode,
          // A service without Part 2 may refuse the `crs` parameters as unknown, so leave them out when the default is right.
          crsParam: !hasCrsPart && crsUri === OGC_API_CRS84 ? null : crsUri,
          swapXY: crsUri !== OGC_API_CRS84 && ProjectionsHelper.isNorthingFirst(projectionCode),
          layerDetails,
          filterCapabilities: {
            filterableAttributes: canFilter ? nonGeometryAttributes : [],
            caseInsensitiveFilter: conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.CASE_INSENSITIVE_COMPARISON),
          },
          spatialGeometryAttribute: canFilterOnGeometry ? layerDetails.geometryAttribute : null,
          sortableAttributes: conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.SORTBY) ? nonGeometryAttributes : [],
        };
      }),
    );
  }

  /**
   * The CRS URIs of the collection, or undefined when it lists none. A collection may list `#/crs` for the CRS list of
   * `/collections`, which is then added.
   */
  private getCollectionCrs$(url: string, collection: OgcApiCollectionModel): Observable<string[] | undefined> {
    const crs = collection.crs;
    if (!crs?.includes(OgcApiFeaturesDataSourceService.GLOBAL_CRS_REFERENCE)) {
      return of(crs);
    }
    return this.ogcApiFeaturesService.getCollections$(url).pipe(
      map(collections => [ ...crs.filter(c => c !== OgcApiFeaturesDataSourceService.GLOBAL_CRS_REFERENCE), ...(collections.crs ?? []) ]),
    );
  }

  /**
   * @param features The GeoJSON features.
   * @param metadata The metadata of the layer.
   * @param page Used in the id of a feature without a GeoJSON `id`.
   * @param fallbackId The id of a feature without a GeoJSON `id`, instead of one made from the page.
   */
  private static toFeatureModels(
    features: OgcApiFeatureModel[] | undefined,
    metadata: LayerMetadata,
    page: number,
    fallbackId?: string,
  ): FeatureModel[] {
    return (features ?? []).map((feature, index) => {
      const featureModel = OgcApiFeaturesHelper.getFeatureModel(feature, fallbackId ?? `${metadata.source.collectionId}.${page}.${index}`);
      return {
        ...featureModel,
        ...(feature.geometry ? { geometry: FeatureHelper.geoJsonToWkt(feature.geometry, metadata.swapXY) } : {}),
        crs: metadata.projectionCode,
      };
    });
  }

  private static getFilter(layerId: string, metadata: LayerMetadata, filterGroups: FilterGroupModel[] | undefined): string | undefined {
    return CqlFilterHelper.getCql2TextFilterForLayer(filterGroups ?? [], layerId, metadata.filterCapabilities) ?? undefined;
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

  /**
   * The `sortby` value, or undefined when the attribute can't be sorted on, so the service is never asked for a sort it doesn't know.
   */
  private static getSortby(sortableAttributes: string[], sortBy: string | undefined, sortOrder: Sortorder | undefined): string | undefined {
    if (!sortBy || !sortOrder || !sortableAttributes.includes(sortBy)) {
      return undefined;
    }
    return sortOrder === Sortorder.DESC ? `-${sortBy}` : sortBy;
  }

  private static emptyResponse(): FeaturesResponseModel {
    return { features: [], columnMetadata: [], total: null, page: null, pageSize: null, template: null };
  }

  private static mapLayersToTabs(layers: ExtendedAppLayerModel[]): TabModel[] {
    return layers
      .filter(l => !!l.ogcApiFeatures && !l.hiddenFunctionality?.includes(HiddenLayerFunctionality.attributeList))
      .map(l => ({ id: l.id, label: l.title || l.layerName }));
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
