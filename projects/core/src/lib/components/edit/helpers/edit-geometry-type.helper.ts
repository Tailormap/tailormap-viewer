import { GeometryType, LayerDetailsModel } from '@tailormap-viewer/api';
import { FeatureHelper } from '@tailormap-viewer/map';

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
   * Whether a geometry (WKT) can be copied to an edit layer with the given edit geometry type. A layer with the generic geometry type
   * accepts any geometry.
   */
  public static canCopyGeometry(editGeometryType: GeometryType, geometryWkt: string): boolean {
    if (editGeometryType === GeometryType.GEOMETRY) {
      return true;
    }
    const copiedGeometryType = FeatureHelper.fromWKT(geometryWkt).getType();
    return (COPYABLE_GEOMETRY_TYPES[editGeometryType] || []).includes(copiedGeometryType);
  }

}
