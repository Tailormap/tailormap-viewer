import { TileImage } from 'ol/source.js';
import { getJSON, resolveUrl } from 'ol/net.js';
import { Link, parseTileMatrixSet, TileMatrixSet, TileSet, TileSetInfo } from 'ol/source/ogcTileUtil.js';
import { Projection } from 'ol/proj.js';
import { AttributionLike } from 'ol/source/Source.js';

export interface OgcApiMapTileSourceOptions {
  url: string;
  projection: Projection;
  crossOrigin?: string | null;
  attributions?: AttributionLike;
}

/**
 * Source for an OGC API - Tiles map tileset, like the OpenLayers OGCMapTile source, but it chooses the tile URL template itself.
 *
 * OGCMapTile (OpenLayers 10.11) fails with a TypeError on an item link without a type (such as from CubeWerx), which the standard allows,
 * unless no media type is set. And without a media type it takes the last known image type, which may be JPEG (no transparency) when PNG
 * is available too. This source prefers PNG, then another image type browsers can show, then an item link without a type.
 *
 * The TileMatrixSet is parsed by OpenLayers. The map projection is passed, so OpenLayers doesn't need to recognise the CRS of the
 * TileMatrixSet.
 */
export class OgcApiMapTileSource extends TileImage {

  private static readonly TILING_SCHEME_REL = 'http://www.opengis.net/def/rel/ogc/1.0/tiling-scheme';

  /** Image types browsers can show, in order of preference. PNG first, because it supports transparency. */
  private static readonly IMAGE_TYPES = [ 'image/png', 'image/webp', 'image/jpeg', 'image/gif' ];

  private loadError: unknown;

  constructor(options: OgcApiMapTileSourceOptions) {
    super({
      attributions: options.attributions,
      crossOrigin: options.crossOrigin,
      projection: options.projection,
      state: 'loading',
      wrapX: true,
    });
    OgcApiMapTileSource.loadTileSetInfo(options.url, options.projection)
      .then(tileSetInfo => {
        this.tileGrid = tileSetInfo.grid;
        if (tileSetInfo.urlFunction) {
          this.setTileUrlFunction(tileSetInfo.urlFunction, tileSetInfo.urlTemplate);
        }
        this.setState('ready');
      })
      .catch(error => {
        this.loadError = error;
        this.setState('error');
      });
  }

  /** The error loading the tileset or TileMatrixSet, when the state is 'error'. */
  public getLoadError(): unknown {
    return this.loadError;
  }

  /**
   * Get the URL template of the item link to load tiles with: PNG, else another image type browsers can show, else an item link without
   * a type. Returns undefined when there is no such link.
   */
  public static getTileUrlTemplate(links: Link[]): string | undefined {
    const itemLinks = links.filter(link => link.rel === 'item');
    for (const type of OgcApiMapTileSource.IMAGE_TYPES) {
      const link = itemLinks.find(l => l.type === type);
      if (link) {
        return link.href;
      }
    }
    return itemLinks.find(link => !link.type)?.href;
  }

  private static async loadTileSetInfo(url: string, projection: Projection): Promise<TileSetInfo> {
    const tileSet = await getJSON(url) as TileSet;
    if (tileSet.dataType !== 'map') {
      throw new Error(`Expected tileset data type "map", got "${tileSet.dataType}"`);
    }
    const tileUrlTemplate = OgcApiMapTileSource.getTileUrlTemplate(tileSet.links || []);
    if (!tileUrlTemplate) {
      throw new Error('No item link with an image type browsers can show or without a type in tileset');
    }
    let tileMatrixSet = tileSet.tileMatrixSet;
    if (!tileMatrixSet) {
      const tilingSchemeLink = (tileSet.links || []).find(link => link.rel === OgcApiMapTileSource.TILING_SCHEME_REL);
      if (!tilingSchemeLink) {
        throw new Error(`No ${OgcApiMapTileSource.TILING_SCHEME_REL} link or tileMatrixSet in tileset`);
      }
      tileMatrixSet = await getJSON(resolveUrl(url, tilingSchemeLink.href)) as TileMatrixSet;
    }
    return parseTileMatrixSet({ url, projection }, tileMatrixSet, tileUrlTemplate, tileSet.tileMatrixSetLimits);
  }

}
