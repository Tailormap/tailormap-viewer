import { OgcApiCollectionModel } from './ogc-api-collection.model';
import { OgcApiLinkModel } from './ogc-api-link.model';

export interface OgcApiCollectionsModel {
  collections: OgcApiCollectionModel[];
  /**
   * The CRS URIs of all collections (OGC API - Features Part 2). A collection refers to this list with `#/crs` in its own `crs`.
   */
  crs?: string[];
  links: OgcApiLinkModel[];
}
