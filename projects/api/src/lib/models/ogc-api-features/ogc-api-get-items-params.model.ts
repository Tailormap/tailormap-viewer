export interface OgcApiGetItemsParams {
  /**
   * Landing page URL of the service.
   */
  url: string;
  collectionId: string;
  limit: number;
  /**
   * CRS URI of the returned geometries.
   */
  crs?: string;
  /**
   * Extent [minx, miny, maxx, maxy] in `bboxCrs`.
   */
  bbox?: [ number, number, number, number ];
  bboxCrs?: string;
  /**
   * A CQL2 text filter, sent with `filter-lang=cql2-text`.
   */
  filter?: string;
  /**
   * The attribute to sort by, with a `-` prefix for descending.
   */
  sortby?: string;
}
