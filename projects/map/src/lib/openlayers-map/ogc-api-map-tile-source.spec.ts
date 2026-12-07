import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { get as getProjection, Projection } from 'ol/proj.js';
import { overrideXHR, restoreXHR } from 'ol/net.js';
import { Link } from 'ol/source/ogcTileUtil.js';
import { OgcApiMapTileSource } from './ogc-api-map-tile-source';

const TILESET_URL = 'https://example.com/ogcapi/collections/test/map/tiles/WebMercatorQuad';
const TILE_MATRIX_SET_URL = 'https://example.com/ogcapi/tileMatrixSets/WebMercatorQuad';

const TILE_MATRIX_SET = {
  id: 'WebMercatorQuad',
  crs: 'http://www.opengis.net/def/crs/EPSG/0/3857',
  tileMatrices: [{
    id: '0',
    cellSize: 156543.03392804097,
    pointOfOrigin: [ -20037508.3427892, 20037508.3427892 ],
    cornerOfOrigin: 'topLeft',
    tileWidth: 256,
    tileHeight: 256,
    matrixWidth: 1,
    matrixHeight: 1,
  }],
};

/** Responds to requests with the JSON in responses, or with a 404 for a URL that is not in it. */
class FakeXhr extends EventTarget {
  public static responses = new Map<string, unknown>();
  public status = 0;
  public responseText = '';
  private url = '';

  public open(_method: string, url: string) {
    this.url = url;
  }

  public setRequestHeader() {
    // Not needed
  }

  public send() {
    const body = FakeXhr.responses.get(this.url);
    this.status = body === undefined ? 404 : 200;
    this.responseText = JSON.stringify(body ?? {});
    queueMicrotask(() => this.dispatchEvent(new Event('load')));
  }
}

const link = (rel: string, href: string, type?: string) => ({ rel, href, type }) as Link;

const tilingSchemeLink = link('http://www.opengis.net/def/rel/ogc/1.0/tiling-scheme', '../../../../tileMatrixSets/WebMercatorQuad');

describe('OgcApiMapTileSource', () => {

  let projection: Projection;

  beforeEach(() => {
    FakeXhr.responses.clear();
    overrideXHR(FakeXhr as unknown as typeof XMLHttpRequest);
    projection = getProjection('EPSG:3857') as Projection;
  });

  afterEach(() => {
    restoreXHR();
  });

  const loadSource = async (tileSet: unknown) => {
    FakeXhr.responses.set(TILESET_URL, tileSet);
    FakeXhr.responses.set(TILE_MATRIX_SET_URL, TILE_MATRIX_SET);
    const source = new OgcApiMapTileSource({ url: TILESET_URL, projection });
    await vi.waitFor(() => expect(source.getState()).not.toBe('loading'));
    return source;
  };

  const getTileUrl = (source: OgcApiMapTileSource) => source.getTileUrlFunction()([ 0, 0, 0 ], 1, projection);

  test('loads a tileset with an item link without a type', async () => {
    const source = await loadSource({
      dataType: 'map',
      links: [ tilingSchemeLink, link('item', 'https://example.com/tiles/{tileMatrix}/{tileRow}/{tileCol}') ],
    });
    expect(source.getState()).toBe('ready');
    expect(getTileUrl(source)).toBe('https://example.com/tiles/0/0/0');
  });

  test('loads a tileset with a relative PNG item link and an inline TileMatrixSet', async () => {
    const source = await loadSource({
      dataType: 'map',
      tileMatrixSet: TILE_MATRIX_SET,
      links: [
        link('item', '/ogcapi/tiles/{tileMatrix}/{tileRow}/{tileCol}.jpg', 'image/jpeg'),
        link('item', '/ogcapi/tiles/{tileMatrix}/{tileRow}/{tileCol}.png', 'image/png'),
      ],
    });
    expect(source.getState()).toBe('ready');
    expect(getTileUrl(source)).toBe('https://example.com/ogcapi/tiles/0/0/0.png');
  });

  test('is in the error state when the TileMatrixSet can not be loaded', async () => {
    const source = await loadSource({
      dataType: 'map',
      links: [
        link('http://www.opengis.net/def/rel/ogc/1.0/tiling-scheme', 'https://example.com/not-found'),
        link('item', 'https://example.com/tiles/{tileMatrix}/{tileRow}/{tileCol}', 'image/jpeg'),
      ],
    });
    expect(source.getState()).toBe('error');
    expect(source.getLoadError()).toBeInstanceOf(Error);
  });

  test('is in the error state for a vector tileset', async () => {
    const source = await loadSource({
      dataType: 'vector',
      links: [ tilingSchemeLink, link('item', 'https://example.com/tiles/{tileMatrix}/{tileRow}/{tileCol}', 'application/vnd.mapbox-vector-tile') ],
    });
    expect(source.getState()).toBe('error');
    expect(String(source.getLoadError())).toContain('vector');
  });

  test('is in the error state for a tileset without an image item link', async () => {
    const source = await loadSource({
      dataType: 'map',
      links: [ tilingSchemeLink, link('item', 'https://example.com/tiles/{tileMatrix}/{tileRow}/{tileCol}.tif', 'image/tiff; application=geotiff') ],
    });
    expect(source.getState()).toBe('error');
  });

  test('prefers a PNG item link, then another image type browsers can show, then an item link without a type', () => {
    const untyped = link('item', 'untyped');
    const tiff = link('item', 'tiff', 'image/tiff; application=geotiff');
    const jpeg = link('item', 'jpeg', 'image/jpeg');
    const png = link('item', 'png', 'image/png');
    expect(OgcApiMapTileSource.getTileUrlTemplate([ untyped, tiff, jpeg, png ])).toBe('png');
    expect(OgcApiMapTileSource.getTileUrlTemplate([ untyped, tiff, jpeg ])).toBe('jpeg');
    expect(OgcApiMapTileSource.getTileUrlTemplate([ tiff, untyped ])).toBe('untyped');
    expect(OgcApiMapTileSource.getTileUrlTemplate([ tiff, link('self', 'self') ])).toBeUndefined();
  });

});
