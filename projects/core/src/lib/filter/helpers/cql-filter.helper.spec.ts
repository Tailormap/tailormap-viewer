import { describe, test, expect } from 'vitest';
import {
  AttributeFilterModel, AttributeType, FilterConditionEnum, FilterGroupModel, FilterTypeEnum,
} from '@tailormap-viewer/api';
import { Cql2TextFilterCapabilities, CqlFilterHelper } from './cql-filter.helper';
import { FeaturesFilterHelper } from './features-filter.helper';
import { getSpatialFilterGroup } from './spatial-filter-group.mock';
import { getFilterGroup } from '@tailormap-viewer/shared';

describe('CqlFilterHelper ECQL', () => {

  test('should create a basic CQL filter', () => {
    const filterGroup = getFilterGroup();
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME)).toBe('(attribute ILIKE \'%value%\')');
  });

  test('should create a spatial filter', () => {
    const filterGroup = getSpatialFilterGroup(['POINT(1 2)']);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME)).toBe('INTERSECTS(the_geom, SRID=4326;POINT(1 2))');
  });

  test('should create a spatial filter for circle', () => {
    const filterGroup = getSpatialFilterGroup(['CIRCLE(1 2 3)']);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME))
      .toContain('INTERSECTS(the_geom, SRID=4326;POLYGON((4 2,3');
  });

  test('should create a spatial filter for multiple geometries', () => {
    const filterGroup = getSpatialFilterGroup([ 'POINT(1 2)', 'POLYGON((0 0, 1 0, 1 1, 0 1, 0 0))' ]);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME))
      .toBe('INTERSECTS(the_geom, SRID=4326;GEOMETRYCOLLECTION(POINT(1 2),POLYGON((0 0, 1 0, 1 1, 0 1, 0 0))))');
  });

  test('should create a spatial filters for multiple layers', () => {
    const filterGroup = getSpatialFilterGroup(['POINT(1 2)'], [{ layerId: '1', column: ['the_geom'] }, {
      layerId: '2',
      column: ['geom'],
    }]);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.size).toBe(2);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME)).toBe('INTERSECTS(the_geom, SRID=4326;POINT(1 2))');
    expect(filters.get('2')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME)).toBe('INTERSECTS(geom, SRID=4326;POINT(1 2))');
  });

  test('should create a spatial filter for multiple geometry columns', () => {
    const filterGroup = getSpatialFilterGroup(['POINT(1 2)'], [{ layerId: '1', column: [ 'the_geom', 'some_other_geom_column' ] }]);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME))
      .toBe('(INTERSECTS(the_geom, SRID=4326;POINT(1 2)) OR INTERSECTS(some_other_geom_column, SRID=4326;POINT(1 2)))');
  });

  test('should create a spatial filter with buffer', () => {
    const filterGroup = getSpatialFilterGroup(['POINT(1 2)'], undefined, 10);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME))
      .toMatch(/^INTERSECTS\(the_geom, SRID=4326;POLYGON \(\(11 2, .* 11 2\)\)\)$/);
  });

  test('should create a spatial filter for a circle with buffer', () => {
    const filterGroup = getSpatialFilterGroup(['CIRCLE(1 2 3)'], undefined, 10);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME))
      .toContain('INTERSECTS(the_geom, SRID=4326;POLYGON((14 2,13.7');
  });

  test('combine multiple filters into a CQL filter', () => {
    const filterGroup = getFilterGroup([{
      id: '1',
      caseSensitive: false,
      type: FilterTypeEnum.ATTRIBUTE,
      invertCondition: false,
      attribute: 'attribute',
      attributeType: AttributeType.STRING,
      condition: FilterConditionEnum.STRING_LIKE_KEY,
      value: ['value'],
    }, {
      id: '2',
      caseSensitive: false,
      type: FilterTypeEnum.ATTRIBUTE,
      invertCondition: false,
      attribute: 'attribute2',
      attributeType: AttributeType.BOOLEAN,
      condition: FilterConditionEnum.BOOLEAN_TRUE_KEY,
      value: [],
    }, {
      id: '3',
      caseSensitive: false,
      type: FilterTypeEnum.ATTRIBUTE,
      invertCondition: false,
      attribute: 'attribute3',
      attributeType: AttributeType.DATE,
      condition: FilterConditionEnum.DATE_ON_KEY,
      value: ['2020-01-01'],
    }, {
      id: '4',
      caseSensitive: false,
      type: FilterTypeEnum.ATTRIBUTE,
      invertCondition: true,
      attribute: 'attribute4',
      attributeType: AttributeType.DATE,
      condition: FilterConditionEnum.NULL_KEY,
      value: [],
    }]);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME)).toBe('((attribute ILIKE \'%value%\') ' +
      'AND (attribute2 = TRUE) ' +
      'AND (attribute3 >= 2020-01-01T00:00:00.000Z AND attribute3 <= 2020-01-01T23:59:59.999Z) ' +
      'AND (NOT (attribute4 IS NULL)))');
  });

  test('should create a CQL filter for a tree of filters', () => {
    const filterGroups: FilterGroupModel<AttributeFilterModel>[] = [{
      id: '1',
      type: FilterTypeEnum.ATTRIBUTE,
      layerIds: ['1'],
      filters: [{
        id: '1',
        caseSensitive: true,
        type: FilterTypeEnum.ATTRIBUTE,
        invertCondition: false,
        attribute: 'attribute',
        attributeType: AttributeType.STRING,
        condition: FilterConditionEnum.STRING_LIKE_KEY,
        value: ['value'],
      }],
      operator: 'AND',
      source: 'ATTRIBUTE_LIST',
    }, {
      id: '2',
      type: FilterTypeEnum.ATTRIBUTE,
      layerIds: ['1'],
      filters: [{
        id: '2',
        caseSensitive: false,
        type: FilterTypeEnum.ATTRIBUTE,
        invertCondition: false,
        attribute: 'attribute2',
        attributeType: AttributeType.INTEGER,
        condition: FilterConditionEnum.NUMBER_LARGER_THAN_KEY,
        value: ['5'],
      }, {
        id: '3',
        caseSensitive: false,
        type: FilterTypeEnum.ATTRIBUTE,
        invertCondition: false,
        attribute: 'attribute3',
        attributeType: AttributeType.INTEGER,
        condition: FilterConditionEnum.NUMBER_SMALLER_THAN_KEY,
        value: ['10'],
      }],
      operator: 'OR',
      source: 'ATTRIBUTE_LIST',
      parentGroup: '1',
    }, {
      id: '3',
      type: FilterTypeEnum.ATTRIBUTE,
      layerIds: ['1'],
      filters: [{
        id: '4',
        caseSensitive: false,
        type: FilterTypeEnum.ATTRIBUTE,
        invertCondition: false,
        attribute: 'attribute4',
        attributeType: AttributeType.INTEGER,
        condition: FilterConditionEnum.NUMBER_BETWEEN_KEY,
        value: [ '5', '10' ],
      }],
      operator: 'AND',
      source: 'ATTRIBUTE_LIST',
      parentGroup: '1',
    }, {
      id: '4',
      type: FilterTypeEnum.ATTRIBUTE,
      layerIds: ['1'],
      filters: [{
        id: '5',
        caseSensitive: false,
        type: FilterTypeEnum.ATTRIBUTE,
        invertCondition: false,
        attribute: 'attribute5',
        attributeType: AttributeType.STRING,
        condition: FilterConditionEnum.NULL_KEY,
        value: [],
      }],
      operator: 'AND',
      source: 'ATTRIBUTE_LIST',
      parentGroup: '2',
    }];
    const filters = CqlFilterHelper.getFilters(filterGroups);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME))
      .toBe('(((attribute LIKE \'%value%\') AND (((attribute2 > 5) OR (attribute3 < 10)) OR (attribute5 IS NULL))) AND (attribute4 BETWEEN 5 AND 10))');
  });

  test('combine multiple filters with multiple related types into a CQL filter', () => {
    const filterGroup = getFilterGroup([{
      id: '1',
      caseSensitive: false,
      type: FilterTypeEnum.ATTRIBUTE,
      invertCondition: false,
      attribute: 'attribute',
      attributeType: AttributeType.STRING,
      condition: FilterConditionEnum.STRING_LIKE_KEY,
      value: ['value'],
    }, {
      id: '2',
      caseSensitive: false,
      type: FilterTypeEnum.ATTRIBUTE,
      invertCondition: false,
      attribute: 'attribute2',
      attributeType: AttributeType.BOOLEAN,
      condition: FilterConditionEnum.BOOLEAN_TRUE_KEY,
      value: [],
    }, {
      id: '3',
      caseSensitive: false,
      type: FilterTypeEnum.ATTRIBUTE,
      invertCondition: false,
      attribute: 'attribute3',
      featureType: 'related',
      attributeType: AttributeType.DATE,
      condition: FilterConditionEnum.DATE_ON_KEY,
      value: ['2020-01-01'],
    }, {
      id: '4',
      caseSensitive: false,
      type: FilterTypeEnum.ATTRIBUTE,
      invertCondition: true,
      attribute: 'attribute4',
      featureType: 'related',
      attributeType: AttributeType.DATE,
      condition: FilterConditionEnum.NULL_KEY,
      value: [],
    }]);
    const filters = CqlFilterHelper.getFilters([filterGroup]);
    expect(filters.get('1')?.size).toBe(2);
    expect(filters.get('1')?.get(FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME)).toBe('((attribute ILIKE \'%value%\') ' +
      'AND (attribute2 = TRUE))');
    expect(filters.get('1')?.get('related')).toBe('((attribute3 >= 2020-01-01T00:00:00.000Z AND attribute3 <= 2020-01-01T23:59:59.999Z) ' +
      'AND (NOT (attribute4 IS NULL)))');
  });

  test('getCqlFilterForLayer returns the layer CQL combined with extra filters', () => {
    const groups = [ getFilterGroup(), { ...getFilterGroup(), id: 'other', layerIds: ['2'] }];
    expect(CqlFilterHelper.getCqlFilterForLayer(groups, '1')).toBe('(attribute ILIKE \'%value%\')');
    expect(CqlFilterHelper.getCqlFilterForLayer(groups, '1', 'BBOX(geom, 0,0,1,1)', ''))
      .toBe('((attribute ILIKE \'%value%\')) AND (BBOX(geom, 0,0,1,1))');
    expect(CqlFilterHelper.getCqlFilterForLayer(undefined, '1', 'BBOX(geom, 0,0,1,1)')).toBe('BBOX(geom, 0,0,1,1)');
    expect(CqlFilterHelper.getCqlFilterForLayer(groups, '3')).toBeUndefined();
  });
});

/** Every attribute used in these tests can be filtered. */
const ALL_FILTERABLE: Cql2TextFilterCapabilities = { filterableAttributes: [ 'attribute', 'street name', 'a"b', 'date', 'naam_2', 'naam', 'code' ], caseInsensitiveFilter: true };

const attributeFilter = (filter: Partial<AttributeFilterModel>): FilterGroupModel<AttributeFilterModel> => {
  const group = getFilterGroup();
  return { ...group, filters: [{ ...group.filters[0], ...filter }] };
};

const toCql2 = (filter: Partial<AttributeFilterModel>, capabilities: Cql2TextFilterCapabilities = ALL_FILTERABLE) =>
  CqlFilterHelper.getCql2TextFilterForLayer([attributeFilter(filter)], '1', capabilities);

describe('CqlFilterHelper CQL2 text', () => {

  test('a case-insensitive string filter uses CASEI', () => {
    expect(toCql2({ condition: FilterConditionEnum.STRING_LIKE_KEY, value: ['value'], caseSensitive: false }))
      .toBe('(CASEI(attribute) LIKE CASEI(\'%value%\'))');
  });

  test('string conditions', () => {
    const string = (condition: FilterConditionEnum, caseSensitive = true) => toCql2({ condition, value: ['Am'], caseSensitive });
    expect(string(FilterConditionEnum.STRING_EQUALS_KEY)).toBe('(attribute = \'Am\')');
    expect(string(FilterConditionEnum.STRING_EQUALS_KEY, false)).toBe('(CASEI(attribute) = CASEI(\'Am\'))');
    expect(string(FilterConditionEnum.STRING_LIKE_KEY)).toBe('(attribute LIKE \'%Am%\')');
    expect(string(FilterConditionEnum.STRING_STARTS_WITH_KEY)).toBe('(attribute LIKE \'Am%\')');
    expect(string(FilterConditionEnum.STRING_ENDS_WITH_KEY)).toBe('(attribute LIKE \'%Am\')');
    expect(string(FilterConditionEnum.STRING_STARTS_WITH_KEY, false)).toBe('(CASEI(attribute) LIKE CASEI(\'Am%\'))');
  });

  test('a case-insensitive string filter is sent case-sensitive when the service does not support CASEI', () => {
    expect(toCql2({ condition: FilterConditionEnum.STRING_STARTS_WITH_KEY, value: ['Am'], caseSensitive: false }, { ...ALL_FILTERABLE, caseInsensitiveFilter: false }))
      .toBe('(attribute LIKE \'Am%\')');
  });

  test('an inverted condition is wrapped in NOT', () => {
    expect(toCql2({ condition: FilterConditionEnum.STRING_LIKE_KEY, value: ['value'], caseSensitive: true, invertCondition: true }))
      .toBe('(NOT (attribute LIKE \'%value%\'))');
  });

  test('a string filter without a value filters nothing', () => {
    expect(toCql2({ value: [] })).toBeNull();
  });

  test('escapes quotes in values', () => {
    expect(toCql2({ condition: FilterConditionEnum.STRING_EQUALS_KEY, value: ['O\'Brien'], caseSensitive: true }))
      .toBe('(attribute = \'O\'\'Brien\')');
  });

  test('leaves out filters on attributes that are not filterable, and everything when no attribute is filterable', () => {
    const groups = [
      attributeFilter({ attribute: 'naam', condition: FilterConditionEnum.NULL_KEY, value: [] }),
      { ...attributeFilter({ attribute: 'code', condition: FilterConditionEnum.NULL_KEY, value: [] }), id: '2' },
    ];
    expect(CqlFilterHelper.getCql2TextFilterForLayer(groups, '1', { filterableAttributes: ['naam'], caseInsensitiveFilter: true }))
      .toBe('(naam IS NULL)');
    expect(CqlFilterHelper.getCql2TextFilterForLayer(groups, '1', { filterableAttributes: [], caseInsensitiveFilter: true })).toBeNull();
  });

  test('number conditions, with between as two comparisons', () => {
    const number = (condition: FilterConditionEnum, value: string[], invertCondition = false) =>
      toCql2({ attributeType: AttributeType.INTEGER, condition, value, invertCondition });
    expect(number(FilterConditionEnum.NUMBER_EQUALS_KEY, ['1'])).toBe('(attribute = 1)');
    expect(number(FilterConditionEnum.NUMBER_NOT_EQUALS_KEY, ['1'])).toBe('(attribute <> 1)');
    expect(number(FilterConditionEnum.NUMBER_LARGER_THAN_KEY, ['1'])).toBe('(attribute > 1)');
    expect(number(FilterConditionEnum.NUMBER_SMALLER_THAN_KEY, ['1.5'])).toBe('(attribute < 1.5)');
    expect(number(FilterConditionEnum.NUMBER_LARGER_EQUALS_THAN_KEY, ['-1'])).toBe('(attribute >= -1)');
    expect(number(FilterConditionEnum.NUMBER_SMALLER_EQUALS_THAN_KEY, ['1'])).toBe('(attribute <= 1)');
    expect(number(FilterConditionEnum.NUMBER_BETWEEN_KEY, [ '0', '1' ])).toBe('(attribute BETWEEN 0 AND 1)');
    expect(number(FilterConditionEnum.NUMBER_BETWEEN_KEY, [ '0', '1' ], true)).toBe('(NOT (attribute BETWEEN 0 AND 1))');
    expect(number(FilterConditionEnum.NUMBER_SMALLER_THAN_KEY, ['1'], true)).toBe('(NOT (attribute < 1))');
  });

  test('a number filter without a valid number filters nothing', () => {
    expect(toCql2({ attributeType: AttributeType.DOUBLE, condition: FilterConditionEnum.NUMBER_EQUALS_KEY, value: [] })).toBeNull();
    expect(toCql2({ attributeType: AttributeType.DOUBLE, condition: FilterConditionEnum.NUMBER_EQUALS_KEY, value: ['1 OR 1=1'] })).toBeNull();
  });

  test('boolean conditions', () => {
    expect(toCql2({ attributeType: AttributeType.BOOLEAN, condition: FilterConditionEnum.BOOLEAN_TRUE_KEY, value: [] }))
      .toBe('(attribute = TRUE)');
    expect(toCql2({ attributeType: AttributeType.BOOLEAN, condition: FilterConditionEnum.BOOLEAN_FALSE_KEY, value: [] }))
      .toBe('(attribute = FALSE)');
    expect(toCql2({ attributeType: AttributeType.BOOLEAN, condition: FilterConditionEnum.BOOLEAN_FALSE_KEY, value: [], invertCondition: true }))
      .toBe('(NOT (attribute = FALSE))');
  });

  test('unique values with IN', () => {
    expect(toCql2({ condition: FilterConditionEnum.UNIQUE_VALUES_KEY, value: [ 'a', 'O\'Brien' ] }))
      .toBe('(attribute IN (\'a\', \'O\'\'Brien\'))');
    expect(toCql2({ attributeType: AttributeType.INTEGER, condition: FilterConditionEnum.UNIQUE_VALUES_KEY, value: [ '1', '2' ], invertCondition: true }))
      .toBe('(NOT (attribute IN (1, 2)))');
    expect(toCql2({ condition: FilterConditionEnum.UNIQUE_VALUES_KEY, value: [] })).toBeNull();
  });

  describe('dates', () => {
    const date = (attributeType: AttributeType, condition: FilterConditionEnum, value: string[], invertCondition = false) =>
      toCql2({ attributeType, condition, value, invertCondition });

    test('timestamp attributes compare with whole days in UTC', () => {
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_ON_KEY, ['2020-01-01']))
        .toBe('(attribute >= TIMESTAMP(\'2020-01-01T00:00:00.000Z\') AND attribute <= TIMESTAMP(\'2020-01-01T23:59:59.999Z\'))');
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_AFTER_KEY, ['2020-01-01']))
        .toBe('(attribute > TIMESTAMP(\'2020-01-01T23:59:59.999Z\'))');
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_BEFORE_KEY, ['2020-01-01']))
        .toBe('(attribute < TIMESTAMP(\'2020-01-01T00:00:00.000Z\'))');
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_BETWEEN_KEY, [ '2020-01-01', '2020-01-31' ]))
        .toBe('(attribute >= TIMESTAMP(\'2020-01-01T00:00:00.000Z\') AND attribute <= TIMESTAMP(\'2020-01-31T23:59:59.999Z\'))');
    });

    test('date attributes compare with DATE literals', () => {
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_ON_KEY, ['2020-01-01']))
        .toBe('(attribute >= DATE(\'2020-01-01\') AND attribute <= DATE(\'2020-01-01\'))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_AFTER_KEY, ['2020-01-01'])).toBe('(attribute > DATE(\'2020-01-01\'))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_BEFORE_KEY, ['2020-01-01'])).toBe('(attribute < DATE(\'2020-01-01\'))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_BETWEEN_KEY, [ '2020-01-01', '2020-01-31' ]))
        .toBe('(attribute >= DATE(\'2020-01-01\') AND attribute <= DATE(\'2020-01-31\'))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_ON_KEY, ['2020-01-01T12:00:00Z']))
        .toBe('(attribute >= DATE(\'2020-01-01\') AND attribute <= DATE(\'2020-01-01\'))');
    });

    test('inverted date conditions are wrapped in NOT, also AFTER', () => {
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_AFTER_KEY, ['2020-01-01'], true))
        .toBe('(NOT (attribute > TIMESTAMP(\'2020-01-01T23:59:59.999Z\')))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_ON_KEY, ['2020-01-01'], true))
        .toBe('(NOT (attribute >= DATE(\'2020-01-01\') AND attribute <= DATE(\'2020-01-01\')))');
    });

    test('a value with a time part is used as is, in UTC', () => {
      const after = (value: string) => date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_AFTER_KEY, [value]);
      expect(after('2020-01-01T12:00:00')).toBe('(attribute > TIMESTAMP(\'2020-01-01T12:00:00Z\'))');
      expect(after('2020-01-01T12:00:00Z')).toBe('(attribute > TIMESTAMP(\'2020-01-01T12:00:00Z\'))');
      expect(after('2020-01-01T12:00:00.250Z')).toBe('(attribute > TIMESTAMP(\'2020-01-01T12:00:00.250Z\'))');
      expect(after('2020-01-01T12:00:00+01')).toBe('(attribute > TIMESTAMP(\'2020-01-01T11:00:00Z\'))');
      expect(after('2020-01-01T12:00:00+01:00')).toBe('(attribute > TIMESTAMP(\'2020-01-01T11:00:00Z\'))');
      expect(after('2020-01-01T00:30:00+01:30')).toBe('(attribute > TIMESTAMP(\'2019-12-31T23:00:00Z\'))');
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_ON_KEY, ['2020-01-01T12:00:00']))
        .toBe('(attribute >= TIMESTAMP(\'2020-01-01T12:00:00Z\') AND attribute <= TIMESTAMP(\'2020-01-01T12:00:00Z\'))');
    });

    test('an invalid date or a between without an end filters nothing', () => {
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_AFTER_KEY, ['not a date'])).toBeNull();
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_AFTER_KEY, ['2020-13-01'])).toBeNull();
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_BETWEEN_KEY, ['2020-01-01'])).toBeNull();
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_AFTER_KEY, ['2020-01'])).toBeNull();
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_AFTER_KEY, ['2020-01'])).toBeNull();
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_AFTER_KEY, ['20200101'])).toBeNull();
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_AFTER_KEY, ['20200101T120000Z'])).toBeNull();
    });
  });

  test('combines groups with AND and filters in a group with the group operator, leaving out other layers, spatial and disabled filters', () => {
    const naam = attributeFilter({ attribute: 'naam', condition: FilterConditionEnum.STRING_EQUALS_KEY, value: ['A'], caseSensitive: true });
    const orGroup: FilterGroupModel<AttributeFilterModel> = {
      ...naam,
      id: 'or',
      operator: 'OR',
      filters: [
        { ...naam.filters[0], id: 'a', attribute: 'code', attributeType: AttributeType.INTEGER, condition: FilterConditionEnum.NUMBER_EQUALS_KEY, value: ['1'] },
        { ...naam.filters[0], id: 'b', attribute: 'code', attributeType: AttributeType.INTEGER, condition: FilterConditionEnum.NUMBER_EQUALS_KEY, value: ['2'] },
        { ...naam.filters[0], id: 'c', disabled: true },
      ],
    };
    const otherLayer = { ...attributeFilter({ condition: FilterConditionEnum.NULL_KEY, value: [] }), id: 'other', layerIds: ['2'] };
    const groups = [ naam, orGroup, otherLayer, { ...getSpatialFilterGroup(['POINT(1 2)']), id: 'spatial' }];
    expect(CqlFilterHelper.getCql2TextFilterForLayer(groups, '1', ALL_FILTERABLE)).toBe('((naam = \'A\') AND ((code = 1) OR (code = 2)))');
    expect(CqlFilterHelper.getCql2TextFilterForLayer([{ ...getSpatialFilterGroup(['POINT(1 2)']), id: 'spatial' }], '1', ALL_FILTERABLE)).toBeNull();
    expect(CqlFilterHelper.getCql2TextFilterForLayer([], '1', ALL_FILTERABLE)).toBeNull();
  });

  test('NULL', () => {
    expect(toCql2({ condition: FilterConditionEnum.NULL_KEY, value: [] })).toBe('(attribute IS NULL)');
    expect(toCql2({ condition: FilterConditionEnum.NULL_KEY, value: [], invertCondition: true })).toBe('(NOT (attribute IS NULL))');
  });

});
