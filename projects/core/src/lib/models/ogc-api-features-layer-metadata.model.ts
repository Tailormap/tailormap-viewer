import { LayerDetailsModel, OgcApiCollectionCapabilitiesModel, OgcApiFeaturesLayerSourceModel } from '@tailormap-viewer/api';

export interface OgcApiFeaturesLayerMetadataModel {
  source: OgcApiFeaturesLayerSourceModel;
  projectionCode: string;
  /** Whether the service uses northing first coordinates, which must be swapped to and from the easting first map coordinates. */
  swapXY: boolean;
  layerDetails: LayerDetailsModel;
  capabilities: OgcApiCollectionCapabilitiesModel;
}
