import { GetFeaturesApiModel } from './get-features-api.model';
import { GetLayerDetailsApiModel } from './get-layer-details-api.model';
import { Observable } from 'rxjs';

export interface DataSourceLayerModel {
  id: string;
  layerName: string;
  title: string;
  filterable: boolean;
  hasAttributes: boolean;
  /**
   * When set, feature info queries this layer through its data loader with a point query (`x`, `y`, `distance`).
   */
  featureInfo?: boolean;
}

/**
 * A layer as emitted by the `DataSourceManagerService`, with fields the manager sets. Data sources provide plain
 * `DataSourceLayerModel`s, so they cannot set these fields themselves.
 */
export interface ManagedDataSourceLayerModel extends DataSourceLayerModel {
  /**
   * True when the layer comes from the default (tailormap-api) data source, and so can be configured in the admin.
   */
  readonly isDefaultSource: boolean;
}

/**
 * Id of the data source for layers of the tailormap-api backend.
 */
export const DEFAULT_DATA_SOURCE_ID = 'tm-default-layers';

export interface DataSourceApiServiceModel
  extends GetFeaturesApiModel, GetLayerDetailsApiModel {
}

export interface DataSourceModel {
  id: string;
  availableLayers$: Observable<DataSourceLayerModel[]>;
  dataLoader: DataSourceApiServiceModel;
}
