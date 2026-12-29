import { GeometryType, LayerDetailsModel } from '@tailormap-viewer/api';

/**
 * OpenLayers geometry types that copied geometries can be combined in one multi geometry for, see FeatureHelper.appendMultiGeometryWKT().
 * Other types, such as a geometry collection, can't be combined.
 */
const COMBINABLE_GEOMETRY_TYPES = [
  [ 'Point', 'MultiPoint' ],
  [ 'LineString', 'MultiLineString' ],
  [ 'Polygon', 'MultiPolygon' ],
];

/**
 * Geometry types (as OpenLayers geometry type names) that can be copied to an edit layer with a specific geometry type. A multi type accepts
 * its single type too: copied features are appended to one multi geometry.
 */
const COPYABLE_GEOMETRY_TYPES: Partial<Record<GeometryType, string[]>> = {
  [GeometryType.POINT]: ['Point'],
  [GeometryType.MULTIPOINT]: [ 'MultiPoint', 'Point' ],
  [GeometryType.LINESTRING]: ['LineString'],
  [GeometryType.MULTILINESTRING]: [ 'MultiLineString', 'LineString' ],
  [GeometryType.POLYGON]: ['Polygon'],
  [GeometryType.MULTIPOLYGON]: [ 'MultiPolygon', 'Polygon' ],
};

export class EditGeometryTypeHelper {

  /**
   * The geometry type the edit tool uses for creating new features and copying features from other layers. For a
   * layer with a generic geometry column this is the single type an admin selected for new features, if any.
   */
  public static getEditGeometryType(details: Pick<LayerDetailsModel, 'geometryType' | 'newFeatureGeometryType'>): GeometryType {
    if (details.geometryType === GeometryType.GEOMETRY && details.newFeatureGeometryType) {
      return details.newFeatureGeometryType;
    }
    return details.geometryType;
  }

  /**
   * Whether a geometry of an OpenLayers geometry type can be copied to an edit layer with the given edit geometry type. A layer with the
   * generic geometry type accepts any geometry.
   */
  public static canCopyGeometry(editGeometryType: GeometryType, copiedGeometryType: string): boolean {
    if (editGeometryType === GeometryType.GEOMETRY) {
      return true;
    }
    return (COPYABLE_GEOMETRY_TYPES[editGeometryType] || []).includes(copiedGeometryType);
  }

  /**
   * Whether copied geometries of two OpenLayers geometry types can be combined into one multi geometry.
   */
  public static canCombineGeometries(geometryType: string, otherGeometryType: string): boolean {
    return COMBINABLE_GEOMETRY_TYPES.some(types => types.includes(geometryType) && types.includes(otherGeometryType));
  }

  /**
   * Label of the kind of geometries an edit layer with a specific geometry type accepts, for messages.
   */
  public static getGeometryTypeLabel(editGeometryType: GeometryType): string {
    switch (editGeometryType) {
      case GeometryType.POINT:
      case GeometryType.MULTIPOINT:
        return $localize `:@@core.common.point:Point`;
      case GeometryType.LINESTRING:
      case GeometryType.MULTILINESTRING:
        return $localize `:@@core.common.line:Line`;
      case GeometryType.POLYGON:
      case GeometryType.MULTIPOLYGON:
        return $localize `:@@core.common.polygon:Polygon`;
      default:
        return editGeometryType;
    }
  }

}
