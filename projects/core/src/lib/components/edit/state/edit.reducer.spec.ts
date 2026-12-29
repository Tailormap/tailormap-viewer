import { describe, test, expect } from 'vitest';
import * as EditActions from './edit.actions';
import { EditState, initialEditState } from './edit.state';
import { editReducer } from './edit.reducer';
import { GeometryType } from '@tailormap-viewer/api';
import { FeatureInfoFeatureModel } from '../../feature-info/models/feature-info-feature.model';
import { FeatureInfoResponseModel } from '../../feature-info/models/feature-info-response.model';

describe('EditReducer', () => {

  test('sets edit active', () => {
    const initialState: EditState = { ...initialEditState };
    const action = EditActions.setEditActive({ active: true });
    expect(initialState.isActive).toEqual(false);
    const updatedState = editReducer(initialState, action);
    expect(updatedState.isActive).toEqual(true);
  });

  describe('copying features', () => {

    const copy = (state: EditState, editGeometryType: GeometryType, geometry: string) => {
      const feature = { __fid: geometry, geometry, layerId: '1', attributes: {} } as FeatureInfoFeatureModel;
      const featureInfo: FeatureInfoResponseModel = { features: [feature], columnMetadata: [], attachmentMetadata: [], layerId: '1' };
      return editReducer(state, EditActions.loadCopyFeaturesSuccess({ editGeometryType, featureInfo: [featureInfo] }));
    };
    const copiedGeometries = (state: EditState) => state.copiedFeatures.map(f => f.geometry);

    test('combines geometries of the same type on a generic geometry layer', () => {
      let state = copy({ ...initialEditState }, GeometryType.GEOMETRY, 'POINT(1 2)');
      state = copy(state, GeometryType.GEOMETRY, 'POINT(3 4)');
      expect(copiedGeometries(state)).toEqual([ 'POINT(1 2)', 'POINT(3 4)' ]);
    });

    test('replaces copied geometries with a geometry of another type on a generic geometry layer', () => {
      let state = copy({ ...initialEditState }, GeometryType.GEOMETRY, 'POINT(1 2)');
      state = copy(state, GeometryType.GEOMETRY, 'LINESTRING(0 0,1 1)');
      expect(copiedGeometries(state)).toEqual(['LINESTRING(0 0,1 1)']);
      state = copy(state, GeometryType.GEOMETRY, 'GEOMETRYCOLLECTION(POINT(1 2))');
      expect(copiedGeometries(state)).toEqual(['GEOMETRYCOLLECTION(POINT(1 2))']);
      state = copy(state, GeometryType.GEOMETRY, 'GEOMETRYCOLLECTION(POINT(3 4))');
      expect(copiedGeometries(state)).toEqual(['GEOMETRYCOLLECTION(POINT(3 4))']);
    });

    test('does not copy a geometry of another type than the edit geometry type', () => {
      let state = copy({ ...initialEditState }, GeometryType.MULTIPOLYGON, 'POLYGON((0 0,1 0,1 1,0 0))');
      state = copy(state, GeometryType.MULTIPOLYGON, 'POINT(1 2)');
      expect(copiedGeometries(state)).toEqual(['POLYGON((0 0,1 0,1 1,0 0))']);
    });

  });

});
