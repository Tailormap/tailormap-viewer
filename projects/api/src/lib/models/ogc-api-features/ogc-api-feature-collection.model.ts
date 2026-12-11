import { OgcApiLinkModel } from './ogc-api-link.model';

/**
 * A GeoJSON feature. The geometry is a GeoJSON geometry object.
 */
export interface OgcApiFeatureModel {
  type: 'Feature';
  id?: string | number;
  geometry: object | null;
  properties: Record<string, unknown> | null;
}

export interface OgcApiFeatureCollectionModel {
  type: 'FeatureCollection';
  features: OgcApiFeatureModel[];
  links?: OgcApiLinkModel[];
  numberMatched?: number;
  numberReturned?: number;
}
