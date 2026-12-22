/**
 * An error of a data source that doesn't talk to the Tailormap API. The message is shown to the user as is, so translate it and leave
 * out technical details.
 */
export class DataSourceError extends Error {
  public override readonly name = 'DataSourceError';
}
