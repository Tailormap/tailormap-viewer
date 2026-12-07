import { ServiceLayerModel } from './service-layer.model';

/**
 * A layer from an OGC API - Tiles map tileset. The url is the URL of the tileset. The tileset metadata (TileMatrixSet and tile URL
 * template) is loaded by the browser, so this model has no extra properties yet.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface OgcApiMapTilesLayerModel extends ServiceLayerModel {
}
