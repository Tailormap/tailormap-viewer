/**
 * An OGC API - Features collection the viewer reads the features of a layer from, directly from the browser.
 */
export interface OgcApiFeaturesLayerSourceModel {
  /**
   * Landing page URL of the service, without a trailing `/` and without a query string.
   */
  url: string;
  collectionId: string;
}
