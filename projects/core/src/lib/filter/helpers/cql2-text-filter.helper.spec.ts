import { describe, expect, test } from 'vitest';
import { AttributeFilterModel, AttributeType, FilterConditionEnum, FilterGroupModel } from '@tailormap-viewer/api';
import { getFilterGroup } from '@tailormap-viewer/shared';
import { Cql2TextFilterHelper, Cql2TextFilterCapabilities } from './cql2-text-filter.helper';
import { getSpatialFilterGroup } from './spatial-filter-group.mock';

/** Every attribute used in these tests can be filtered. */
const ALL_FILTERABLE: Cql2TextFilterCapabilities = { filterableAttributes: [ 'attribute', 'street name', 'a"b', 'date', 'naam_2', 'naam', 'code' ], caseInsensitiveFilter: true };

const attributeFilter = (filter: Partial<AttributeFilterModel>): FilterGroupModel<AttributeFilterModel> => {
  const group = getFilterGroup();
  return { ...group, filters: [{ ...group.filters[0], ...filter }] };
};

const toCql2 = (filter: Partial<AttributeFilterModel>, capabilities: Cql2TextFilterCapabilities = ALL_FILTERABLE) =>
  Cql2TextFilterHelper.getFilterForLayer([attributeFilter(filter)], '1', capabilities);

describe('Cql2TextFilterHelper', () => {

  test('a case-insensitive string filter uses CASEI', () => {
    expect(toCql2({ condition: FilterConditionEnum.STRING_LIKE_KEY, value: ['value'], caseSensitive: false }))
      .toBe('(CASEI(attribute) LIKE CASEI(\'%value%\'))');
  });

  test('string conditions', () => {
    const string = (condition: FilterConditionEnum, caseSensitive = true) => toCql2({ condition, value: ['Am'], caseSensitive });
    expect(string(FilterConditionEnum.STRING_EQUALS_KEY)).toBe('(attribute LIKE \'Am\')');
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

  test('escapes quotes in values and quotes attribute names that are not plain identifiers', () => {
    expect(toCql2({ condition: FilterConditionEnum.STRING_EQUALS_KEY, value: ['O\'Brien'], caseSensitive: true }))
      .toBe('(attribute LIKE \'O\'\'Brien\')');
    expect(toCql2({ attribute: 'street name', condition: FilterConditionEnum.STRING_EQUALS_KEY, value: ['x'], caseSensitive: true }))
      .toBe('("street name" LIKE \'x\')');
    expect(toCql2({ attribute: 'a"b', condition: FilterConditionEnum.NULL_KEY, value: [] })).toBe('("a""b" IS NULL)');
    expect(toCql2({ attribute: 'date', condition: FilterConditionEnum.NULL_KEY, value: [] })).toBe('("date" IS NULL)');
    expect(toCql2({ attribute: 'naam_2', condition: FilterConditionEnum.NULL_KEY, value: [] })).toBe('(naam_2 IS NULL)');
  });

  test('leaves out filters on attributes that are not filterable, and everything when no attribute is filterable', () => {
    const groups = [
      attributeFilter({ attribute: 'naam', condition: FilterConditionEnum.NULL_KEY, value: [] }),
      { ...attributeFilter({ attribute: 'code', condition: FilterConditionEnum.NULL_KEY, value: [] }), id: '2' },
    ];
    expect(Cql2TextFilterHelper.getFilterForLayer(groups, '1', { filterableAttributes: ['naam'], caseInsensitiveFilter: true }))
      .toBe('(naam IS NULL)');
    expect(Cql2TextFilterHelper.getFilterForLayer(groups, '1', { filterableAttributes: [], caseInsensitiveFilter: true })).toBeNull();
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
    expect(number(FilterConditionEnum.NUMBER_BETWEEN_KEY, [ '0', '1' ])).toBe('(attribute >= 0 AND attribute <= 1)');
    expect(number(FilterConditionEnum.NUMBER_BETWEEN_KEY, [ '0', '1' ], true)).toBe('(NOT (attribute >= 0 AND attribute <= 1))');
    expect(number(FilterConditionEnum.NUMBER_SMALLER_THAN_KEY, ['1'], true)).toBe('(NOT (attribute < 1))');
  });

  test('a number filter without a valid number filters nothing', () => {
    expect(toCql2({ attributeType: AttributeType.DOUBLE, condition: FilterConditionEnum.NUMBER_EQUALS_KEY, value: [] })).toBeNull();
    expect(toCql2({ attributeType: AttributeType.DOUBLE, condition: FilterConditionEnum.NUMBER_EQUALS_KEY, value: ['1 OR 1=1'] })).toBeNull();
  });

  test('writes numbers as CQL2 number literals', () => {
    expect(toCql2({ attributeType: AttributeType.DOUBLE, condition: FilterConditionEnum.NUMBER_EQUALS_KEY, value: ['0x10'] })).toBe('(attribute = 16)');
    expect(toCql2({ attributeType: AttributeType.DOUBLE, condition: FilterConditionEnum.NUMBER_EQUALS_KEY, value: [' 1.50 '] })).toBe('(attribute = 1.5)');
  });

  test('boolean conditions', () => {
    expect(toCql2({ attributeType: AttributeType.BOOLEAN, condition: FilterConditionEnum.BOOLEAN_TRUE_KEY, value: [] }))
      .toBe('(attribute = TRUE)');
    expect(toCql2({ attributeType: AttributeType.BOOLEAN, condition: FilterConditionEnum.BOOLEAN_FALSE_KEY, value: [] }))
      .toBe('(attribute = FALSE)');
    expect(toCql2({ attributeType: AttributeType.BOOLEAN, condition: FilterConditionEnum.BOOLEAN_FALSE_KEY, value: [], invertCondition: true }))
      .toBe('(NOT (attribute = FALSE))');
  });

  test('unique values as comparisons combined with OR', () => {
    expect(toCql2({ condition: FilterConditionEnum.UNIQUE_VALUES_KEY, value: [ 'a', 'O\'Brien' ] }))
      .toBe('(attribute = \'a\' OR attribute = \'O\'\'Brien\')');
    expect(toCql2({ attributeType: AttributeType.INTEGER, condition: FilterConditionEnum.UNIQUE_VALUES_KEY, value: [ '1', '2' ], invertCondition: true }))
      .toBe('(NOT (attribute = 1 OR attribute = 2))');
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
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_ON_KEY, ['2020-01-01'])).toBe('(attribute = DATE(\'2020-01-01\'))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_AFTER_KEY, ['2020-01-01'])).toBe('(attribute > DATE(\'2020-01-01\'))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_BEFORE_KEY, ['2020-01-01'])).toBe('(attribute < DATE(\'2020-01-01\'))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_BETWEEN_KEY, [ '2020-01-01', '2020-01-31' ]))
        .toBe('(attribute >= DATE(\'2020-01-01\') AND attribute <= DATE(\'2020-01-31\'))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_ON_KEY, ['2020-01-01T12:00:00Z'])).toBe('(attribute = DATE(\'2020-01-01\'))');
    });

    test('inverted date conditions are wrapped in NOT, also AFTER', () => {
      expect(date(AttributeType.TIMESTAMP, FilterConditionEnum.DATE_AFTER_KEY, ['2020-01-01'], true))
        .toBe('(NOT (attribute > TIMESTAMP(\'2020-01-01T23:59:59.999Z\')))');
      expect(date(AttributeType.DATE, FilterConditionEnum.DATE_ON_KEY, ['2020-01-01'], true)).toBe('(NOT (attribute = DATE(\'2020-01-01\')))');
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
    expect(Cql2TextFilterHelper.getFilterForLayer(groups, '1', ALL_FILTERABLE)).toBe('((naam LIKE \'A\') AND ((code = 1) OR (code = 2)))');
    expect(Cql2TextFilterHelper.getFilterForLayer([{ ...getSpatialFilterGroup(['POINT(1 2)']), id: 'spatial' }], '1', ALL_FILTERABLE)).toBeNull();
    expect(Cql2TextFilterHelper.getFilterForLayer([], '1', ALL_FILTERABLE)).toBeNull();
  });

  test('NULL', () => {
    expect(toCql2({ condition: FilterConditionEnum.NULL_KEY, value: [] })).toBe('(attribute IS NULL)');
    expect(toCql2({ condition: FilterConditionEnum.NULL_KEY, value: [], invertCondition: true })).toBe('(NOT (attribute IS NULL))');
  });

});
