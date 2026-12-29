import { describe, test, expect } from 'vitest';
import { GeometryType } from '@tailormap-viewer/api';
import { EditGeometryTypeHelper } from './edit-geometry-type.helper';

describe('EditGeometryTypeHelper', () => {

  test('uses the new feature geometry type for a generic geometry column', () => {
    expect(EditGeometryTypeHelper.getEditGeometryType({ geometryType: GeometryType.GEOMETRY, newFeatureGeometryType: GeometryType.POLYGON }))
      .toBe(GeometryType.POLYGON);
  });

  test('uses the generic geometry type when no new feature geometry type is set', () => {
    expect(EditGeometryTypeHelper.getEditGeometryType({ geometryType: GeometryType.GEOMETRY, newFeatureGeometryType: null }))
      .toBe(GeometryType.GEOMETRY);
    expect(EditGeometryTypeHelper.getEditGeometryType({ geometryType: GeometryType.GEOMETRY }))
      .toBe(GeometryType.GEOMETRY);
  });

  test('uses the geometry type of a specific geometry column', () => {
    expect(EditGeometryTypeHelper.getEditGeometryType({ geometryType: GeometryType.LINESTRING, newFeatureGeometryType: GeometryType.POLYGON }))
      .toBe(GeometryType.LINESTRING);
  });

  test('copies any geometry to a generic geometry layer', () => {
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.GEOMETRY, 'Point')).toBe(true);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.GEOMETRY, 'GeometryCollection')).toBe(true);
  });

  test('copies only polygons to a polygon layer', () => {
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.POLYGON, 'Polygon')).toBe(true);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.POLYGON, 'MultiPolygon')).toBe(false);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.POLYGON, 'LineString')).toBe(false);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.POLYGON, 'GeometryCollection')).toBe(false);
  });

  test('copies single and multi geometries to a multi layer', () => {
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.MULTIPOLYGON, 'Polygon')).toBe(true);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.MULTIPOLYGON, 'MultiPolygon')).toBe(true);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.MULTIPOINT, 'Polygon')).toBe(false);
  });

  test('combines single and multi geometries of the same type', () => {
    expect(EditGeometryTypeHelper.canCombineGeometries('Point', 'MultiPoint')).toBe(true);
    expect(EditGeometryTypeHelper.canCombineGeometries('Polygon', 'Polygon')).toBe(true);
    expect(EditGeometryTypeHelper.canCombineGeometries('Point', 'Polygon')).toBe(false);
    expect(EditGeometryTypeHelper.canCombineGeometries('GeometryCollection', 'GeometryCollection')).toBe(false);
  });

});
