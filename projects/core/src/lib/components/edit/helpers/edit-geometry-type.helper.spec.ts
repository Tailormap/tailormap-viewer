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
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.GEOMETRY, 'POINT(1 2)')).toBe(true);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.GEOMETRY, 'GEOMETRYCOLLECTION(POINT(1 2))')).toBe(true);
  });

  test('copies only polygons to a polygon layer', () => {
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.POLYGON, 'POLYGON((0 0,1 0,1 1,0 0))')).toBe(true);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.POLYGON, 'MULTIPOLYGON(((0 0,1 0,1 1,0 0)))')).toBe(false);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.POLYGON, 'LINESTRING(0 0,1 1)')).toBe(false);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.POLYGON, 'GEOMETRYCOLLECTION(POLYGON((0 0,1 0,1 1,0 0)))')).toBe(false);
  });

  test('copies single and multi geometries to a multi layer', () => {
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.MULTIPOLYGON, 'POLYGON((0 0,1 0,1 1,0 0))')).toBe(true);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.MULTIPOLYGON, 'MULTIPOLYGON(((0 0,1 0,1 1,0 0)))')).toBe(true);
    expect(EditGeometryTypeHelper.canCopyGeometry(GeometryType.MULTIPOINT, 'POLYGON((0 0,1 0,1 1,0 0))')).toBe(false);
  });

});
