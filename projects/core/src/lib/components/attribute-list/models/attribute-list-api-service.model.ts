import {
  LayerExtractCapabilitiesModel, Sortorder, UniqueValuesResponseModel, LayerExtractResponseModel, BoundsModel, FilterGroupModel,
} from '@tailormap-viewer/api';
import { Observable } from 'rxjs';
import { GetFeaturesApiModel } from '../../../models/get-features-api.model';
import { AttributeListCapabilitiesModel } from './attribute-list-capabilities.model';

export enum StatisticType {
  SUM = 'SUM',
  MIN = 'MIN',
  MAX = 'MAX',
  AVERAGE = 'AVG',
  COUNT = 'COUNT',
  NONE = 'NONE',
}

/**
 * Parameters for retrieving extract capabilities of a layer.
 */
export interface GetLayerExtractCapabilitiesParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer.
   */
  layerId: string;
}

/**
 * Parameters for initiating a layer extract.
 */
export interface GetLayerExtractParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer to export.
   */
  layerId: string;
  /**
   * the SSE token that is used for reporting progress.
   */
  clientId: string;
  /**
   * The desired output format (e.g., 'csv', 'shape').
   */
  outputFormat: string;
  /**
   * Optional filter groups to apply. Groups for other layers are ignored. Backend data loaders convert these to CQL
   * (see CqlFilterHelper.getCqlFilterForLayer), client-side data loaders to a predicate (see ClientSideFilterHelper.getFeaturePredicate).
   */
  filterGroups?: FilterGroupModel[];
  /**
   * Optional attribute name to sort by.
   */
  sortBy?: string;
  /**
   * Optional sort order (ascending or descending).
   */
  sortOrder?: Sortorder;
  /**
   * Optional list of attribute names to include in the export.
   */
  attributes?: string[];
  /**
   * Optional coordinate reference system for the export.
   */
  crs?: string;
}

export interface DownloadLayerExtractParams {
  applicationId: string;
  layerId: string;
  downloadId: string;
}

/**
 * Response model for download layer extract operation.
 */
export interface DownloadLayerExtractResponse {
  /**
   * The exported file as a Blob.
   */
  file: Blob;
  /**
   * The suggested file name for the exported file.
   */
  fileName: string;
}

export interface GetUniqueValuesParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer.
   */
  layerId: string;
  /**
   * The attribute name for which to retrieve unique values.
   */
  attribute: string;
  /**
   * Optional filter groups to apply. Groups for other layers are ignored. Backend data loaders convert these to CQL
   * (see CqlFilterHelper.getCqlFilterForLayer), client-side data loaders to a predicate (see ClientSideFilterHelper.getFeaturePredicate).
   */
  filterGroups?: FilterGroupModel[];
}

export interface ZoomToExtentBoundsParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer to zoom to.
   */
  layerId: string;
  /**
   * Optional filter groups to apply. Groups for other layers are ignored. Backend data loaders convert these to CQL
   * (see CqlFilterHelper.getCqlFilterForLayer), client-side data loaders to a predicate (see ClientSideFilterHelper.getFeaturePredicate).
   */
  filterGroups?: FilterGroupModel[];
}

export interface CanExpandRowParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer.
   */
  layerId: string;
}

export interface GetFeatureDetailsParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer.
   */
  layerId: string;
  /**
   * The feature ID.
   */
  __fid: string;
}

export interface FeatureDetailModel {
  /**
   * The feature detail name.
   */
  name: string;
  /**
   * The column definitions (label and key for each attribute column).
   */
  columns: Array<{ label: string; key: string }>;
  /**
   * The attribute values.
   */
  attributes: Array<{ [key: string]: any }>;
}

export interface FeatureDetailsModel {
  /**
   * The feature ID.
   */
  __fid: string;
  /**
   * The attributes of the feature.
   */
  details: FeatureDetailModel[];
}

export interface GetStatisticParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer
   */
  layerId: string;
  /**
   * List of statistics to fetch
   */
  statistics: Array<{
    /**
     * Key of the column
     */
    column: string;
    /**
     * Type of statistic needed
     */
    type: StatisticType;
  }>;
  /**
   * Optional filter groups to apply. Groups for other layers are ignored. Backend data loaders convert these to CQL
   * (see CqlFilterHelper.getCqlFilterForLayer), client-side data loaders to a predicate (see ClientSideFilterHelper.getFeaturePredicate).
   */
  filterGroups?: FilterGroupModel[];
}

export interface GetStatisticResponse {
  /**
   * The statistic value. May be null if the statistic could not be calculated successfully.
   */
  result: Array<{
    /**
     * Key of the column
     */
    column: string;
    /**
     * Type of statistic needed
     */
    type: StatisticType;
    /**
     * The statistical value
     */
    value: number;
  }>;
  /**
   * Indicates whether the statistic was successfully calculated. If false, the result may be null or invalid.
   */
  success: boolean;
}

export interface CanCheckRowsParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer.
   */
  layerId: string;
}

export interface CheckedRowsChangedParams {
  /**
   * The ID of the application.
   */
  applicationId: string;
  /**
   * The ID of the layer.
   */
  layerId: string;
  /**
   * The full current set of checked features, not a delta. Implementations should replace
   * any previously received set with this one. Includes checked rows that are not on the
   * currently visible page.
   */
  checkedRows: Array<{ __fid: string }>;
}

/**
 * Interface for implementing custom attribute list data loaders.
 * Implementations of this interface can be registered as data sources for the attribute list.
 */
export interface AttributeListApiServiceModel extends GetFeaturesApiModel {
  /**
   * Retrieves the export capabilities for a given layer.
   * @param params Parameters specifying the application and layer ID.
   * @returns Observable emitting the export capabilities of the layer.
   */
  getLayerExtractCapabilities$(params: GetLayerExtractCapabilitiesParams): Observable<LayerExtractCapabilitiesModel>;

  /**
   * Initiate the extraction of features from a layer in the specified format.
   * @param params Parameters specifying the export options, including format, filter, and attributes.
   * @returns Observable emitting the exported file and file name, or null if export is not available.
   */
  startLayerExtract$(params: GetLayerExtractParams): Observable<LayerExtractResponseModel | DownloadLayerExtractResponse | null>;

  /**
   * Download the extract file.
   */
  downloadLayerExtract$(params: DownloadLayerExtractParams): Observable<DownloadLayerExtractResponse | null>;

  /**
   * Retrieves unique values for a specific attribute in a layer.
   * @param params Parameters specifying the layer, attribute, and optional filter.
   * @returns Observable emitting the unique values response.
   */
  getUniqueValues$(params: GetUniqueValuesParams): Observable<UniqueValuesResponseModel>;

  /**
   * Determines if rows in the specified layer can be expanded to show more details.
   * @param params Parameters specifying the application and layer ID.
   * @returns Observable emitting a boolean indicating if rows can be expanded.
   */
  canExpandRow$?(params: CanExpandRowParams): Observable<boolean>;

  /**
   * Retrieves detailed information for a specific feature. This is used when expanding rows.
   * @param params Parameters specifying the application, layer ID, and feature ID.
   * @returns Observable emitting the feature details model or null if not found.
   */
  getFeatureDetails$?(params: GetFeatureDetailsParams): Observable<FeatureDetailsModel | null>;

  /**
   * Retrieves statistical information (like sum, avg, etc) for a column
   * @param params Parameters specifying the application, layer ID, type of statistic etc.
   * @returns Observable emitting the statistic value and success status.
   */
  getStatisticValue$?(params: GetStatisticParams): Observable<GetStatisticResponse>;

  /**
   * retrieve the Bounds for the current filter and layer, so the map can zoom to the extent of the current filter.
   * @param params Parameters specifying the application, layer ID, and optional filter.
   * @returns Observable emitting the bounds model or null on error.
   */
  retrieveZoomToExtentBounds$?(params: ZoomToExtentBoundsParams): Observable<BoundsModel | null>;

  /**
   * Determines if rows in the specified layer can be checked/unchecked using a checkbox for each row.
   * @param params Parameters specifying the application and layer ID.
   * @returns Observable emitting a boolean indicating if rows can be checked/unchecked.
   */
  canCheckRows$?(params: CanCheckRowsParams): Observable<boolean>;

  /**
   * Called by the attribute list whenever the set of checked rows changes for a tab of this source.
   * Only triggered for layers where checkboxes are rendered (see canCheckRows$).
   * @param params Parameters specifying the application, layer ID and the full current set of checked features.
   */
  onCheckedRowsChanged?(params: CheckedRowsChangedParams): void;

  /**
   * Tells the attribute list what this source supports for a layer: which columns can be sorted and filtered, case-insensitive
   * filters, jumping to a page and unique values. Without this method everything is allowed.
   * @param layerId The ID of the layer.
   * @returns Observable emitting the capabilities of the source for the layer.
   */
  getCapabilities$?(layerId: string): Observable<AttributeListCapabilitiesModel>;
}
