export interface OgcApiCollectionCapabilitiesModel {
  /**
   * The CRS URI to send as `crs`, `bbox-crs` and `filter-crs`, or null for a CRS84 map on a service without Part 2, where CRS84 is
   * the default.
   */
  crsParam: string | null;
  /** Without geometries. Empty when the service doesn't support basic CQL2 text filters on items. */
  filterableAttributes: string[];
  /** Whether the service supports `CASEI()`. */
  caseInsensitiveFilter: boolean;
  /** The geometry queryable to use with `S_INTERSECTS`, or null when the service doesn't support that. */
  spatialGeometryAttribute: string | null;
  /** Without geometries. Empty when the service doesn't support `sortby`. */
  sortableAttributes: string[];
}
