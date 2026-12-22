import { AttributeTypeHelper } from './attribute-type.helper';
import { AttributeModel } from '../models/attribute.model';
import { AttributeType } from '../models/attribute-type.enum';
import { ColumnMetadataModel } from '../models/column-metadata.model';
import { FeatureModel, FeatureModelAttributes } from '../models/feature.model';
import { GeometryType } from '../models/geometry-type.enum';
import { LayerDetailsModel } from '../models/layer-details.model';
import {
  OGC_API_CRS84, OGC_API_FEATURES_CONFORMANCE, OgcApiCollectionCapabilitiesModel, OgcApiFeatureModel, OgcApiLinkModel, OgcApiQueryableModel,
  OgcApiQueryablesModel,
} from '../models/ogc-api-features';

/**
 * Converts OGC API - Features responses to the viewer's models. Geometries are left out: converting GeoJSON to WKT is done in the
 * `map` library.
 */
export class OgcApiFeaturesHelper {

  private static readonly GEOMETRY_ATTRIBUTE_TYPES: Record<string, AttributeType> = {
    point: AttributeType.POINT,
    multipoint: AttributeType.MULTIPOINT,
    linestring: AttributeType.LINESTRING,
    multilinestring: AttributeType.MULTILINESTRING,
    polygon: AttributeType.POLYGON,
    multipolygon: AttributeType.MULTIPOLYGON,
    geometrycollection: AttributeType.GEOMETRY_COLLECTION,
  };

  private static readonly GEOMETRY_TYPES: Partial<Record<AttributeType, GeometryType>> = {
    [AttributeType.POINT]: GeometryType.POINT,
    [AttributeType.MULTIPOINT]: GeometryType.MULTIPOINT,
    [AttributeType.LINESTRING]: GeometryType.LINESTRING,
    [AttributeType.MULTILINESTRING]: GeometryType.MULTILINESTRING,
    [AttributeType.POLYGON]: GeometryType.POLYGON,
    [AttributeType.MULTIPOLYGON]: GeometryType.MULTIPOLYGON,
  };

  private static readonly PRIMARY_GEOMETRY_ROLE = 'primary-geometry';

  private static readonly GEOJSON_GEOMETRY_SCHEMA = /geojson\.org\/schema\/(\w+)\.json$/i;

  /**
   * The OGC CRS URI for a map projection code, or null when the code isn't an EPSG code. `EPSG:4326` gives CRS84, because the EPSG URI
   * means latitude first and the map uses longitude first.
   */
  public static getCrsUri(projectionCode: string): string | null {
    if (projectionCode === 'EPSG:4326') {
      return OGC_API_CRS84;
    }
    const match = /^EPSG:(\d+)$/.exec(projectionCode);
    return match ? `http://www.opengis.net/def/crs/EPSG/0/${match[1]}` : null;
  }

  /**
   * What the viewer can ask the service for a collection, or null when the collection doesn't support the map CRS.
   * @param conformsTo The conformance classes of the service.
   * @param collectionCrs The CRS URIs of the collection, or undefined when it lists none.
   * @param queryables The queryables of the collection.
   * @param layerDetails The layer details made from the queryables (`getLayerDetails()`).
   * @param projectionCode The map projection.
   */
  public static getCollectionCapabilities(
    conformsTo: string[],
    collectionCrs: string[] | undefined,
    queryables: OgcApiQueryablesModel,
    layerDetails: LayerDetailsModel,
    projectionCode: string,
  ): OgcApiCollectionCapabilitiesModel | null {
    const crsUri = OgcApiFeaturesHelper.getCrsUri(projectionCode);
    const hasCrsPart = conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.CRS);
    const crsSupported = !!crsUri && (collectionCrs
      ? collectionCrs.includes(crsUri)
      : !hasCrsPart && crsUri === OGC_API_CRS84);
    if (!crsSupported) {
      return null;
    }
    const canFilter = [
      OGC_API_FEATURES_CONFORMANCE.FILTER,
      OGC_API_FEATURES_CONFORMANCE.FEATURES_FILTER,
      OGC_API_FEATURES_CONFORMANCE.CQL2_TEXT,
      OGC_API_FEATURES_CONFORMANCE.BASIC_CQL2,
    ].every(c => conformsTo.includes(c));
    // Geometries can't be filtered (the filter only compares attributes with values) and aren't sorted on.
    const nonGeometryAttributes = layerDetails.attributes.filter(a => !AttributeTypeHelper.isGeometryType(a.type)).map(a => a.name);
    const canFilterOnGeometry = canFilter
      && (conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.BASIC_SPATIAL_FUNCTIONS_PLUS)
        || conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.SPATIAL_FUNCTIONS))
      // Not a queryable when the layer details added the `geometry` attribute because there is no geometry queryable.
      && Object.hasOwn(queryables.properties, layerDetails.geometryAttribute);
    return {
      // A service without Part 2 may refuse the `crs` parameters as unknown, so leave them out when the default is right.
      crsParam: !hasCrsPart && crsUri === OGC_API_CRS84 ? null : crsUri,
      filterableAttributes: canFilter ? nonGeometryAttributes : [],
      caseInsensitiveFilter: conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.CASE_INSENSITIVE_COMPARISON),
      spatialGeometryAttribute: canFilterOnGeometry ? layerDetails.geometryAttribute : null,
      sortableAttributes: conformsTo.includes(OGC_API_FEATURES_CONFORMANCE.SORTBY) ? nonGeometryAttributes : [],
    };
  }

  /**
   * A feature model without geometry. Nested values (objects, arrays) become JSON text.
   * @param feature
   * @param fallbackId The id for a feature without a GeoJSON `id`.
   */
  public static getFeatureModel(feature: OgcApiFeatureModel, fallbackId: string): FeatureModel {
    const attributes: FeatureModelAttributes = {};
    Object.entries(feature.properties ?? {}).forEach(([ key, value ]) => {
      attributes[key] = value !== null && typeof value === 'object' ? JSON.stringify(value) : value;
    });
    return {
      __fid: feature.id === undefined || feature.id === null ? fallbackId : String(feature.id),
      attributes,
    };
  }

  /**
   * Layer details from the queryables of a collection. The geometry attribute is the primary geometry, otherwise the first geometry
   * queryable, otherwise an added `geometry` attribute (the GeoJSON member).
   */
  public static getLayerDetails(layerId: string, collectionId: string, queryables: OgcApiQueryablesModel): LayerDetailsModel {
    const entries = Object.entries(queryables.properties ?? {});
    const attributes: AttributeModel[] = entries.map(([ name, queryable ], index) => ({
      id: index,
      name,
      alias: OgcApiFeaturesHelper.getLabel(queryable),
      type: OgcApiFeaturesHelper.getAttributeType(queryable),
      editable: false,
      nullable: null,
    }));
    const primaryIndex = entries.findIndex(([ , queryable ]) => queryable['x-ogc-role'] === OgcApiFeaturesHelper.PRIMARY_GEOMETRY_ROLE);
    let geometryAttributeIndex = primaryIndex !== -1
      ? primaryIndex
      : attributes.findIndex(a => AttributeTypeHelper.isGeometryType(a.type));
    if (geometryAttributeIndex === -1) {
      attributes.push({ id: attributes.length, name: 'geometry', type: AttributeType.GEOMETRY, editable: false, nullable: null });
      geometryAttributeIndex = attributes.length - 1;
    }
    const geometryAttribute = attributes[geometryAttributeIndex];
    return {
      id: layerId,
      featureTypeName: collectionId,
      serviceId: 0,
      geometryAttribute: geometryAttribute.name,
      geometryAttributeIndex,
      geometryType: OgcApiFeaturesHelper.getGeometryType(geometryAttribute.type),
      editable: false,
      attributes,
      attachmentAttributes: [],
    };
  }

  /**
   * The columns of the layer, followed by the other properties of the features as `string` columns.
   */
  public static getColumnMetadata(layerDetails: LayerDetailsModel, features: FeatureModel[]): ColumnMetadataModel[] {
    const columns: ColumnMetadataModel[] = layerDetails.attributes.map(a => ({ name: a.name, type: a.type, alias: a.alias ?? undefined }));
    const names = new Set(columns.map(c => c.name));
    features.forEach(feature => Object.keys(feature.attributes).forEach(name => {
      if (!names.has(name)) {
        names.add(name);
        columns.push({ name, type: AttributeType.STRING });
      }
    }));
    return columns;
  }

  /**
   * The absolute URL of the `next` link, or null when there is none. A service may give a `next` link for each format; the GeoJSON one
   * is preferred, then one without a type.
   * @param links The links of a feature collection.
   * @param itemsUrl The URL the links are relative to.
   */
  public static getNextLink(links: OgcApiLinkModel[] | undefined, itemsUrl: string): string | null {
    const nextLinks = (links ?? []).filter(link => link.rel === 'next');
    const next = nextLinks.find(link => link.type === 'application/geo+json')
      ?? nextLinks.find(link => !link.type)
      ?? nextLinks.find(link => link.type?.includes('json'));
    return next ? new URL(next.href, itemsUrl).href : null;
  }

  /**
   * The `title`, unless it only names the `type` or `format` (GeoServer uses titles such as "DateTime" for `date-time`).
   */
  private static getLabel(queryable: OgcApiQueryableModel): string | undefined {
    if (!queryable.title) {
      return undefined;
    }
    const titleWords = OgcApiFeaturesHelper.getSortedWords(queryable.title);
    const namesTypeOrFormat = [ queryable.type, queryable.format ]
      .some(value => value && OgcApiFeaturesHelper.getSortedWords(value) === titleWords);
    return namesTypeOrFormat ? undefined : queryable.title;
  }

  /**
   * The lowercase words of a text, sorted, so "DateTime" and "date-time", or "Any geometry" and "geometry-any", are the same.
   */
  private static getSortedWords(text: string): string {
    return text
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(word => word)
      .sort()
      .join(' ');
  }

  private static getAttributeType(queryable: OgcApiQueryableModel): AttributeType {
    const geometryType = OgcApiFeaturesHelper.getGeometryAttributeType(queryable);
    if (geometryType) {
      return geometryType;
    }
    switch (queryable.type) {
      case 'string':
        if (queryable.format === 'date') {
          return AttributeType.DATE;
        }
        return queryable.format === 'date-time' ? AttributeType.TIMESTAMP : AttributeType.STRING;
      case 'integer':
        return AttributeType.INTEGER;
      case 'number':
        return AttributeType.DOUBLE;
      case 'boolean':
        return AttributeType.BOOLEAN;
      default:
        return AttributeType.STRING;
    }
  }

  private static getGeometryAttributeType(queryable: OgcApiQueryableModel): AttributeType | null {
    const refMatch = queryable.$ref ? OgcApiFeaturesHelper.GEOJSON_GEOMETRY_SCHEMA.exec(queryable.$ref) : null;
    const specificType = queryable.format?.startsWith('geometry-')
      ? queryable.format.substring('geometry-'.length)
      : refMatch?.[1].toLowerCase();
    if (specificType) {
      return OgcApiFeaturesHelper.GEOMETRY_ATTRIBUTE_TYPES[specificType] ?? AttributeType.GEOMETRY;
    }
    return queryable['x-ogc-role'] === OgcApiFeaturesHelper.PRIMARY_GEOMETRY_ROLE ? AttributeType.GEOMETRY : null;
  }

  private static getGeometryType(type: AttributeType): GeometryType {
    return OgcApiFeaturesHelper.GEOMETRY_TYPES[type] ?? GeometryType.GEOMETRY;
  }

}
