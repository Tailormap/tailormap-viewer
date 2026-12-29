import { OgcApiCollectionModel } from './ogc-api-collection.model';
import { OgcApiLinkModel } from './ogc-api-link.model';

export interface OgcApiCollectionsModel {
  collections: OgcApiCollectionModel[];
  /** The CRS URIs a collection refers to with `#/crs` in its own `crs` (OGC API - Features Part 2). */
  crs?: string[];
  links: OgcApiLinkModel[];
}
