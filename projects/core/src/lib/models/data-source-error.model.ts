/**
 * An error of a data source that doesn't talk to the Tailormap API. Its message is meant for the user: feature info and the
 * attribute list show it as is, so it must be translated and must not contain technical details.
 */
export class DataSourceError extends Error {
  public override readonly name = 'DataSourceError';
}
