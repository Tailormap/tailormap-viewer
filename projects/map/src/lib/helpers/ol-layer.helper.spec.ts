import { describe, test, expect, vi, beforeEach } from 'vitest';
import { NgZone } from '@angular/core';
import { HttpXsrfTokenExtractor } from '@angular/common/http';
import { get as getProjection, Projection } from 'ol/proj.js';
import { Tile as TileLayer } from 'ol/layer.js';
import { OgcApiMapTileSource } from '../openlayers-map/ogc-api-map-tile-source';
import { OlLayerHelper } from './ol-layer.helper';
import { OgcApiMapTilesLayerModel } from '../models/ogc-api-map-tiles-layer.model';
import { LayerTypesEnum } from '../models/layer-types.enum';
import { OlMapScaleHelper } from './ol-map-scale.helper';

const TILESET_URL = 'https://example.com/ogc/tiles/v1/collections/test/map/tiles/NetherlandsRDNewQuad';

const createOgcApiMapTilesLayerModel = (overrides?: Partial<OgcApiMapTilesLayerModel>): OgcApiMapTilesLayerModel => ({
  id: '1',
  name: 'ogcapitiles',
  layerType: LayerTypesEnum.OGCAPIMAPTILES,
  visible: true,
  url: TILESET_URL,
  crossOrigin: 'anonymous',
  ...overrides,
});

describe('OlLayerHelper', () => {

  let projection: Projection;

  beforeEach(() => {
    // The OGC API - Tiles source requests the tileset JSON on construction, don't send requests in tests
    vi.spyOn(XMLHttpRequest.prototype, 'open').mockImplementation(() => undefined);
    vi.spyOn(XMLHttpRequest.prototype, 'setRequestHeader').mockImplementation(() => undefined);
    vi.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(() => undefined);
    projection = getProjection('EPSG:3857') as Projection;
  });

  const createLayer = (layer: OgcApiMapTilesLayerModel) =>
    OlLayerHelper.createLayer(layer, projection, {} as NgZone, {} as HttpXsrfTokenExtractor);

  test('creates a tile layer with an OGC API - Tiles source for an OGC API map tiles layer', () => {
    const olLayer = createLayer(createOgcApiMapTilesLayerModel());
    expect(olLayer).toBeInstanceOf(TileLayer);
    const source = olLayer?.getSource();
    expect(source).toBeInstanceOf(OgcApiMapTileSource);
    expect(source?.getProjection()).toBe(projection);
    expect(source?.getState()).toBe('loading');
    expect(XMLHttpRequest.prototype.open).toHaveBeenCalledWith('GET', TILESET_URL);
    expect(olLayer?.getVisible()).toBe(true);
    expect(olLayer?.getMinResolution()).toBe(0);
    expect(olLayer?.getMaxResolution()).toBe(Infinity);
  });

  test('sets visibility and min/max resolution from the layer model', () => {
    const olLayer = createLayer(createOgcApiMapTilesLayerModel({ visible: false, minScale: 1000, maxScale: 50000 }));
    expect(olLayer?.getVisible()).toBe(false);
    expect(olLayer?.getMinResolution()).toBe(OlMapScaleHelper.getResolutionForScale(projection, 1000));
    expect(olLayer?.getMaxResolution()).toBe(OlMapScaleHelper.getResolutionForScale(projection, 50000));
  });

  test('sets the attribution', () => {
    const olLayer = createLayer(createOgcApiMapTilesLayerModel({ attribution: '© Test' }));
    const attributions = olLayer?.getSource()?.getAttributions();
    expect(attributions).toBeTruthy();
  });

  test('logs a warning when the tileset can not be loaded', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const olLayer = createLayer(createOgcApiMapTilesLayerModel());
    const source = olLayer?.getSource() as OgcApiMapTileSource;
    source.setState('error');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain(TILESET_URL);
    source.setState('error');
    expect(warn).toHaveBeenCalledTimes(1);
  });

});
