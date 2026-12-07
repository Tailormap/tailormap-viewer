import { LayerModel } from './layer.model';
import { Vector as VectorLayer, Image as ImageLayer, Tile as TileLayer } from 'ol/layer.js';
import { ImageWMS, WMTS, XYZ, TileWMS } from 'ol/source.js';
import { OgcApiMapTileSource } from '../openlayers-map/ogc-api-map-tile-source';

export type LayerTypes = VectorLayer | TileLayer<TileWMS> | ImageLayer<ImageWMS> | TileLayer<XYZ> | TileLayer<WMTS> | TileLayer<OgcApiMapTileSource> | null;

export interface LayerManagerModel {
  setBackgroundLayers(layers: LayerModel[], useProjection?: string): void;
  setLayers(layers: LayerModel[], useProjection?: string): void;
  addLayer<LayerType extends LayerTypes>(layer: LayerModel): LayerType | null;
  addLayers(layers: LayerModel[]): void;
  removeLayer(layerId: string): void;
  removeLayers(layerIds: string[]): void;
  setLayerVisibility(layerId: string, visible: boolean): void;
  setLayerOpacity(layerId: string, opacity: number): void;
  setLayerOrder(layerIds: string[]): void;
  refreshLayer(layerId: string): void;
  getLegendUrl(layerId: string): string;
}
