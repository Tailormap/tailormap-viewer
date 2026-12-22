/** The collection the browser reads the features of a layer from, without the Tailormap API in between. */
export interface OgcApiFeaturesLayerSourceModel {
  /** Landing page URL of the service, without a trailing `/` and without a query string. */
  url: string;
  collectionId: string;
}
