/**
 * What the viewer can ask an OGC API - Features service for one collection, in the map CRS.
 */
export interface OgcApiCollectionCapabilitiesModel {
  /**
   * The CRS URI to send as `crs`, `bbox-crs` and `filter-crs`, or null for a CRS84 map on a service without Part 2, where CRS84 is
   * the default.
   */
  crsParam: string | null;
  /**
   * The queryables, except geometries, when the service supports basic CQL2 text filters on items; otherwise none.
   */
  filterableAttributes: string[];
  /**
   * Whether the service supports `CASEI()`.
   */
  caseInsensitiveFilter: boolean;
  /**
   * The geometry queryable when the service can filter on it with spatial functions (`S_INTERSECTS`), otherwise null.
   */
  spatialGeometryAttribute: string | null;
  /**
   * The queryables, except geometries, when the service supports `sortby`; otherwise none.
   */
  sortableAttributes: string[];
}
