import { describe, test, expect } from 'vitest';
import { FilterBookmarkHelper } from './filter-bookmark.helper';
import {
  AttributeFilterModel, AttributeType, FilterConditionEnum, FilterGroupModel, FilterTypeEnum, SpatialFilterModel,
} from '@tailormap-viewer/api';
import { FilterState } from '../../state';

const attributeGroup = (id: string, layerIds: string[]): FilterGroupModel<AttributeFilterModel> => ({
  id,
  source: 'ATTRIBUTE_LIST',
  layerIds,
  type: FilterTypeEnum.ATTRIBUTE,
  operator: 'AND',
  filters: [{
    id: 'f-' + id, type: FilterTypeEnum.ATTRIBUTE, attribute: 'a', attributeType: AttributeType.STRING, condition: FilterConditionEnum.STRING_EQUALS_KEY, value: ['x'],
    invertCondition: false, caseSensitive: false,
  }],
});

const spatialGroup: FilterGroupModel<SpatialFilterModel> = {
  id: 's1',
  source: 'SPATIAL_FILTER_FORM',
  layerIds: [ '1', 'user1' ],
  type: FilterTypeEnum.SPATIAL,
  operator: 'AND',
  filters: [{
    id: 'sf1', type: FilterTypeEnum.SPATIAL, projectionCode: 'EPSG:28992', geometries: [],
    geometryColumns: [{ layerId: '1', column: ['geom'] }, { layerId: 'user1', column: ['geom'] }],
  }],
};

describe('FilterBookmarkHelper', () => {
  test('leaves out filters on user layers', () => {
    const filterState: FilterState = {
      configuredFilterGroups: [],
      currentFilterGroups: [ attributeGroup('a1', ['1']), attributeGroup('a2', ['user1']), spatialGroup ],
    };
    const fragment = FilterBookmarkHelper.fragmentFromFilterState(filterState, new Set(['user1']));
    expect(fragment.a?.map(g => g.id)).toEqual(['a1']);
    expect(fragment.s?.[0].l).toEqual(['1']);
    expect(fragment.s?.[0].f[0].gC).toEqual([{ l: '1', c: ['geom'] }]);
  });

  test('keeps all filters without user layers', () => {
    const filterState: FilterState = {
      configuredFilterGroups: [],
      currentFilterGroups: [ attributeGroup('a1', ['1']), attributeGroup('a2', ['user1']) ],
    };
    expect(FilterBookmarkHelper.fragmentFromFilterState(filterState).a?.length).toBe(2);
  });
});
