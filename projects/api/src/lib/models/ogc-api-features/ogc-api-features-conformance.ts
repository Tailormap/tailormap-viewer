/**
 * Conformance class URIs the viewer checks in the `conformsTo` list of an OGC API - Features service.
 */
export const OGC_API_FEATURES_CONFORMANCE = {
  /** Part 2: features in other coordinate reference systems than CRS84 (`crs`, `bbox-crs`). */
  CRS: 'http://www.opengis.net/spec/ogcapi-features-2/1.0/conf/crs',
  /** Part 3: the `filter` parameter. */
  FILTER: 'http://www.opengis.net/spec/ogcapi-features-3/1.0/conf/filter',
  /** Part 3: filtering the items of a collection. */
  FEATURES_FILTER: 'http://www.opengis.net/spec/ogcapi-features-3/1.0/conf/features-filter',
  CQL2_TEXT: 'http://www.opengis.net/spec/cql2/1.0/conf/cql2-text',
  BASIC_CQL2: 'http://www.opengis.net/spec/cql2/1.0/conf/basic-cql2',
  CASE_INSENSITIVE_COMPARISON: 'http://www.opengis.net/spec/cql2/1.0/conf/case-insensitive-comparison',
  /** `S_INTERSECTS` with any geometry literal, such as a polygon. */
  BASIC_SPATIAL_FUNCTIONS_PLUS: 'http://www.opengis.net/spec/cql2/1.0/conf/basic-spatial-functions-plus',
  /** All `S_*` functions. Implies `BASIC_SPATIAL_FUNCTIONS_PLUS`, so GeoServer, which lists only this class, accepts polygons too. */
  SPATIAL_FUNCTIONS: 'http://www.opengis.net/spec/cql2/1.0/conf/spatial-functions',
  /** The `sortby` parameter. GeoServer lists the sorting class of OGC API - Records for it. */
  SORTBY: 'http://www.opengis.net/spec/ogcapi-records-1/1.0/conf/sorting',
} as const;

export const OGC_API_CRS84 = 'http://www.opengis.net/def/crs/OGC/1.3/CRS84';
