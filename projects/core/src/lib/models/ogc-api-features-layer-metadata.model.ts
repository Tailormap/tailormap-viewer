import { LayerDetailsModel, OgcApiCollectionCapabilitiesModel, OgcApiFeaturesLayerSourceModel } from '@tailormap-viewer/api';

/**
 * What the OGC API - Features data source and attribute list need to know about a layer, in the map CRS.
 */
export interface OgcApiFeaturesLayerMetadataModel {
  source: OgcApiFeaturesLayerSourceModel;
  projectionCode: string;
  /**
   * Whether the CRS sent to the service has northing first. The service then uses that axis order for coordinates, so they are
   * swapped to and from the easting first map coordinates.
   */
  swapXY: boolean;
  layerDetails: LayerDetailsModel;
  capabilities: OgcApiCollectionCapabilitiesModel;
}
