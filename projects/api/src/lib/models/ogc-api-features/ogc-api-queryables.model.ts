export interface OgcApiQueryableModel {
  type?: string;
  format?: string;
  title?: string;
  description?: string;
  'x-ogc-role'?: string;
  $ref?: string;
}

/** A JSON Schema whose properties are the attributes that can be used in a filter. */
export interface OgcApiQueryablesModel {
  title?: string;
  properties: Record<string, OgcApiQueryableModel>;
}
