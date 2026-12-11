import { OgcApiLinkModel } from './ogc-api-link.model';

export interface OgcApiCollectionModel {
  id: string;
  title?: string;
  description?: string;
  /**
   * The CRS URIs the features can be requested in (OGC API - Features Part 2).
   */
  crs?: string[];
  storageCrs?: string;
  extent?: {
    spatial?: { bbox: number[][]; crs?: string };
  };
  links: OgcApiLinkModel[];
}
