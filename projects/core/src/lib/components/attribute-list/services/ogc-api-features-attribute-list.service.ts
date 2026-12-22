import { inject, Service } from '@angular/core';
import { Store } from '@ngrx/store';
import {
  ColumnMetadataModel, FeatureModel, FeaturesResponseModel, HiddenLayerFunctionality, LayerExtractCapabilitiesModel,
  OgcApiFeatureCollectionModel, OgcApiFeaturesHelper, OgcApiFeaturesService, OgcApiGetItemsParams, Sortorder, UniqueValuesResponseModel,
} from '@tailormap-viewer/api';
import { catchError, map, Observable, of, switchMap, throwError } from 'rxjs';
import { GetFeaturesParams } from '../../../models/get-features-param.model';
import { ExtendedAppLayerModel } from '../../../map/models';
import { selectOrderedVisibleLayersWithServices } from '../../../map/state/map.selectors';
import { DataSourceError } from '../../../models/data-source-error.model';
import { AttributeListManagerService } from './attribute-list-manager.service';
import {
  AttributeListApiServiceModel, DownloadLayerExtractResponse, GetLayerExtractCapabilitiesParams, GetUniqueValuesParams,
} from '../models/attribute-list-api-service.model';
import { AttributeListCapabilitiesModel } from '../models/attribute-list-capabilities.model';
import { DEFAULT_ATTRIBUTE_LIST_CONFIG } from '../models/attribute-list-config.model';
import { TabModel } from '../models/attribute-list-source.model';
import { OgcApiFeaturesErrorHelper } from '../../../shared/helpers/ogc-api-features-error.helper';
import { OgcApiFeaturesLayerMetadataService } from '../../../services/ogc-api-features-layer-metadata.service';
import { OgcApiFeaturesLayerHelper } from '../../../shared/helpers/ogc-api-features-layer.helper';
import { OgcApiFeaturesLayerMetadataModel } from '../../../models/ogc-api-features-layer-metadata.model';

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
 * The attribute list source for layers whose app layer has an OGC API - Features source: the browser reads the features directly
 * from the service.
 */
@Service()
export class OgcApiFeaturesAttributeListService implements AttributeListApiServiceModel {

  public static readonly SOURCE_ID = 'tm-ogc-api-features';

  private store$ = inject(Store);
  private ogcApiFeaturesService = inject(OgcApiFeaturesService);
  private layerMetadataService = inject(OgcApiFeaturesLayerMetadataService);
  private attributeListManager = inject(AttributeListManagerService);

  private paging = new Map<string, LayerPaging>();
  /**
   * Per layer, the properties of the first features loaded that aren't queryables. They are kept, so the columns don't change while
   * paging.
   */
  private extraColumns = new Map<string, ColumnMetadataModel[]>();

  /**
   * Call it after the attribute list state is provided: the attribute list manager selects that state as soon as it is created.
   */
  public init(): void {
    this.attributeListManager.addAttributeListSource({
      id: OgcApiFeaturesAttributeListService.SOURCE_ID,
      tabs$: this.store$.select(selectOrderedVisibleLayersWithServices)
        .pipe(map(OgcApiFeaturesAttributeListService.mapLayersToTabs)),
      dataLoader: this,
    });
  }

  /**
   * A single feature (`__fid`, for a clicked row) or a page.
   */
  public getFeatures$(params: GetFeaturesParams): Observable<FeaturesResponseModel> {
    const response$ = params.__fid !== undefined
      ? this.getFeatureById$(params.layerId, params.__fid)
      : this.getPage$(params);
    return response$.pipe(catchError(error => throwError(() => OgcApiFeaturesErrorHelper.toDataSourceError(error))));
  }

  /**
   * When the layer metadata can't be loaded, nothing can be filtered or sorted; the attribute list shows the error when it loads the
   * features.
   */
  public getCapabilities$(layerId: string): Observable<AttributeListCapabilitiesModel> {
    return this.layerMetadataService.getLayerMetadata$(layerId).pipe(
      catchError(() => of(null)),
      map(metadata => ({
        sortableAttributes: metadata?.capabilities.sortableAttributes ?? [],
        filterableAttributes: metadata?.capabilities.filterableAttributes ?? [],
        caseInsensitiveFilter: metadata?.capabilities.caseInsensitiveFilter ?? false,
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
   * Looks in the current page first, because the attribute list asks for the feature of a clicked row, and a feature without a GeoJSON
   * `id` can't be fetched.
   */
  private getFeatureById$(layerId: string, fid: string): Observable<FeaturesResponseModel> {
    const feature = this.paging.get(layerId)?.currentFeatures.find(f => f.__fid === fid);
    if (feature) {
      return of({ ...OgcApiFeaturesLayerHelper.emptyResponse(), features: [feature] });
    }
    return this.layerMetadataService.getLayerMetadata$(layerId).pipe(
      switchMap(metadata => {
        if (!metadata) {
          return of(OgcApiFeaturesLayerHelper.emptyResponse());
        }
        const { url, collectionId } = metadata.source;
        return this.ogcApiFeaturesService.getItem$(url, collectionId, fid, metadata.capabilities.crsParam ?? undefined).pipe(
          map(item => ({
            ...OgcApiFeaturesLayerHelper.emptyResponse(),
            features: OgcApiFeaturesLayerHelper.toFeatureModels([item], metadata, 1, fid),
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
    return this.layerMetadataService.getLayerMetadata$(layerId).pipe(
      switchMap(metadata => {
        if (!metadata) {
          return of(OgcApiFeaturesLayerHelper.emptyResponse());
        }
        const itemsParams: OgcApiGetItemsParams = {
          url: metadata.source.url,
          collectionId: metadata.source.collectionId,
          limit,
          crs: metadata.capabilities.crsParam ?? undefined,
          filter: OgcApiFeaturesLayerHelper.getFilter(layerId, metadata, params.filterGroups),
          sortby: OgcApiFeaturesAttributeListService.getSortby(metadata.capabilities.sortableAttributes, params.sortBy, params.sortOrder),
        };
        const paging = this.getPaging(layerId, JSON.stringify(itemsParams));
        const itemsUrl = OgcApiFeaturesService.getItemsUrl(itemsParams.url, itemsParams.collectionId);
        return this.getItemsForPage$(itemsParams, paging, page).pipe(
          map(response => {
            const nextLink = OgcApiFeaturesHelper.getNextLink(response.links, itemsUrl);
            const features = OgcApiFeaturesLayerHelper.toFeatureModels(response.features, metadata, page);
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
              columnMetadata: this.getColumns(layerId, metadata, features),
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
  private getColumns(layerId: string, metadata: OgcApiFeaturesLayerMetadataModel, features: FeatureModel[]): ColumnMetadataModel[] {
    const layerDetails = metadata.layerDetails;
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

  /**
   * The `sortby` value, or undefined when the attribute can't be sorted on, so the service is never asked for a sort it doesn't know.
   */
  private static getSortby(sortableAttributes: string[], sortBy: string | undefined, sortOrder: Sortorder | undefined): string | undefined {
    if (!sortBy || !sortOrder || !sortableAttributes.includes(sortBy)) {
      return undefined;
    }
    return sortOrder === Sortorder.DESC ? `-${sortBy}` : sortBy;
  }

  private static mapLayersToTabs(layers: ExtendedAppLayerModel[]): TabModel[] {
    return layers
      .filter(l => !!l.ogcApiFeatures && !l.hiddenFunctionality?.includes(HiddenLayerFunctionality.attributeList))
      .map(l => ({ id: l.id, label: l.title || l.layerName }));
  }

}
