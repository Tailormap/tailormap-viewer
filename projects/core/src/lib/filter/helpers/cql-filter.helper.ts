import {
  AttributeFilterModel, AttributeType, BaseFilterModel, FilterConditionEnum, FilterGroupModel,
} from '@tailormap-viewer/api';
import { TypesHelper } from '@tailormap-viewer/shared';
import { FilterTypeHelper } from './filter-type.helper';
import { CqlSpatialFilterHelper } from './cql-spatial-filter.helper';
import { FeaturesFilters, FeatureTypeName, LayerFeaturesFilters } from '../models/feature-filter.model';
import { FeaturesFilterHelper } from './features-filter.helper';
import { DateTime } from 'luxon';

/**
 * What an OGC API - Features service supports for a layer, as far as CQL2 text filters are concerned.
 */
export interface Cql2TextFilterCapabilities {
  /**
   * The attributes that can be filtered (the queryables).
   */
  filterableAttributes: string[];
  /**
   * Whether the service supports `CASEI()`. Without it, case-insensitive filters are sent case-sensitive.
   */
  caseInsensitiveFilter: boolean;
}

interface CqlOptions {
  dialect: 'ecql' | 'cql2-text';
  /**
   * The attributes that can be filtered, or null when all attributes can. Filters on other attributes are left out.
   */
  filterableAttributes: string[] | null;
  /**
   * Without it, case-insensitive filters are sent case-sensitive.
   */
  caseInsensitiveFilter: boolean;
}

/**
 * What {@link CqlFilterHelper.traverseFilterGroups} builds: how to convert one filter, and how to combine several outputs.
 */
export interface FilterGroupOutput<T> {
  /** Converts one filter, or returns null when the filter does not filter anything. */
  convert: (filter: BaseFilterModel, layerId: string) => T | null;
  /** Combines one or more outputs with the operator, or returns null when the result does not filter anything. */
  combine: (outputs: T[], operator: 'AND' | 'OR') => T | null;
}

/**
 * Turns filter groups into ECQL (for the tailormap-api and the `CQL_FILTER` of a WMS) or into a CQL2 text filter (`filter-lang=cql2-text`,
 * for an OGC API - Features service). Both use the same conditions; inverted conditions are wrapped in `NOT`. CQL2 uses basic CQL2,
 * advanced comparison operators (`LIKE`, `BETWEEN`, `IN`) and, when the service supports it, `CASEI`. Spatial filters are ECQL only.
 */
export class CqlFilterHelper {

  private static readonly NUMBER_OPERATORS = new Set<FilterConditionEnum>([
    FilterConditionEnum.NUMBER_EQUALS_KEY,
    FilterConditionEnum.NUMBER_NOT_EQUALS_KEY,
    FilterConditionEnum.NUMBER_LARGER_THAN_KEY,
    FilterConditionEnum.NUMBER_SMALLER_THAN_KEY,
    FilterConditionEnum.NUMBER_LARGER_EQUALS_THAN_KEY,
    FilterConditionEnum.NUMBER_SMALLER_EQUALS_THAN_KEY,
  ]);

  private static readonly ECQL_OUTPUT = CqlFilterHelper.getOutput({ dialect: 'ecql', filterableAttributes: null, caseInsensitiveFilter: true });

  public static getFilters(filterGroups: FilterGroupModel[]): FeaturesFilters {
    const result: FeaturesFilters = new Map();
    const layerIdList = filterGroups.reduce<string[]>((ids, f) => {
      return [ ...ids, ...f.layerIds ];
    }, []);
    const layerIds = new Set<string>(layerIdList);
    layerIds.forEach(layerId => {
      const filtersForLayer = filterGroups.filter(f => f.layerIds.includes(layerId));
      const cqlFilters = CqlFilterHelper.getFilterForLayer(filtersForLayer, layerId);
      if (cqlFilters.size > 0) {
        result.set(layerId, cqlFilters);
      }
    });
    return result;
  }

  public static getFilterForLayer(filterGroups: FilterGroupModel[], layerId: string): LayerFeaturesFilters {
    return CqlFilterHelper.traverseFilterGroups(filterGroups, layerId, CqlFilterHelper.ECQL_OUTPUT);
  }

  /**
   * Returns the CQL filter for the layer itself (not for related feature types), for sending to the tailormap-api.
   * @param filterGroups the filter groups, groups for other layers are ignored
   * @param layerId the layer to get the filter for
   * @param extraFilters extra CQL filters, combined with AND (empty strings are ignored)
   */
  public static getCqlFilterForLayer(filterGroups: FilterGroupModel[] | null | undefined, layerId: string, ...extraFilters: string[]): string | undefined {
    const layerFilter = filterGroups
      ? FeaturesFilterHelper.getFilter(CqlFilterHelper.getFilterForLayer(filterGroups.filter(g => g.layerIds.includes(layerId)), layerId))
      : null;
    const filters = [ layerFilter, ...extraFilters ].filter((f): f is string => !!f);
    if (filters.length <= 1) {
      return filters[0];
    }
    return filters.map(f => `(${f})`).join(' AND ');
  }

  /**
   * Returns the CQL2 text filter for the layer, or null when nothing is filtered.
   * @param filterGroups The filter groups. Groups for other layers are ignored.
   * @param layerId The layer to get the filter for.
   * @param capabilities What the service supports for the layer.
   */
  public static getCql2TextFilterForLayer(filterGroups: FilterGroupModel[], layerId: string, capabilities: Cql2TextFilterCapabilities): string | null {
    const output = CqlFilterHelper.getOutput({ dialect: 'cql2-text', ...capabilities });
    return FeaturesFilterHelper.getFilter(CqlFilterHelper.traverseFilterGroups(filterGroups.filter(g => g.layerIds.includes(layerId)), layerId, output));
  }

  public static getFilterForGroup(filterGroup: FilterGroupModel, allFilterGroups: FilterGroupModel[], layerId: string): LayerFeaturesFilters {
    return CqlFilterHelper.traverseFilterGroup(filterGroup, allFilterGroups, layerId, CqlFilterHelper.ECQL_OUTPUT);
  }

  /**
   * Decides which filters apply to a layer and combines their outputs per feature type. This is the single definition of
   * which filters apply, shared by the CQL output and the feature predicate (ClientSideFilterHelper).
   * Root groups are combined with AND; within a group, filters and child groups use the group operator.
   * Disabled filters and numeric filters without a value are skipped, and filters generated by another filter are
   * combined with OR with their original.
   */
  public static traverseFilterGroups<T>(filterGroups: FilterGroupModel[], layerId: string, output: FilterGroupOutput<T>): Map<FeatureTypeName, T> {
    const result = new Map<FeatureTypeName, T>();
    const rootFilterGroups = filterGroups.filter(f => (typeof f.parentGroup === 'undefined' || f.parentGroup === null));

    rootFilterGroups.forEach(group => {
      const groupResult = CqlFilterHelper.traverseFilterGroup(group, filterGroups, layerId, output);
      groupResult.forEach((value, featureTypeKey) => CqlFilterHelper.mergeOutput(result, featureTypeKey, value, 'AND', output));
    });

    return result;
  }

  private static traverseFilterGroup<T>(
    filterGroup: FilterGroupModel,
    allFilterGroups: FilterGroupModel[],
    layerId: string,
    output: FilterGroupOutput<T>,
  ): Map<FeatureTypeName, T> {
    const result = new Map<FeatureTypeName, T>();

    // Group filters by featureType (or default feature type if no featureType)
    const generatedFilters = filterGroup.filters.filter(f => FilterTypeHelper.isAttributeFilter(f) && f.generatedByFilterId && !f.disabled);
    const originalFilters = filterGroup.filters
      .filter(f => !f.disabled
        && !(FilterTypeHelper.isAttributeFilter(f) && (f.generatedByFilterId || CqlFilterHelper.isNumericFilterWithNoValue(f))));

    // Group filters by their featureType key
    const filtersByFeatureType = this.groupFiltersByFeatureType(originalFilters);
    // Also group generated filters
    const generatedFiltersByFeatureType = this.groupFiltersByFeatureType(generatedFilters);

    // Process each featureType group
    filtersByFeatureType.forEach((filters, featureTypeKey) => {
      const baseFilter: T[] = filters
        .map(originalFilter => {
          const relevantGeneratedFilters = generatedFiltersByFeatureType.get(featureTypeKey) || [];
          const outputs = [
            output.convert(originalFilter, layerId),
            ...relevantGeneratedFilters.filter(
              generatedFilter => FilterTypeHelper.isAttributeFilter(generatedFilter) && generatedFilter.generatedByFilterId === originalFilter.id,
            ).map(generatedFilter => output.convert(generatedFilter, layerId)),
          ].filter(TypesHelper.isDefined);
          return outputs.length > 1
            ? output.combine(outputs, 'OR')
            : outputs[0];
        })
        .filter(TypesHelper.isDefined);
      const groupOutput = baseFilter.length > 0 ? output.combine(baseFilter, filterGroup.operator) : null;
      if (groupOutput !== null) {
        result.set(featureTypeKey, groupOutput);
      }
    });

    // Process child filter groups
    const childFilters = allFilterGroups.filter(f => f.parentGroup === filterGroup.id);
    childFilters.forEach(childGroup => {
      const childResult = CqlFilterHelper.traverseFilterGroup(childGroup, allFilterGroups, layerId, output);
      childResult.forEach((childValue, featureTypeKey) => {
        CqlFilterHelper.mergeOutput(result, featureTypeKey, childValue, filterGroup.operator, output);
      });
    });

    return result;
  }

  private static mergeOutput<T>(
    result: Map<FeatureTypeName, T>,
    featureTypeKey: FeatureTypeName,
    value: T,
    operator: 'AND' | 'OR',
    output: FilterGroupOutput<T>,
  ) {
    const existing = result.get(featureTypeKey);
    const merged = typeof existing === 'undefined' ? value : output.combine([ existing, value ], operator);
    if (merged !== null) {
      result.set(featureTypeKey, merged);
    }
  }

  private static groupFiltersByFeatureType(filters: BaseFilterModel[]): Map<FeatureTypeName, BaseFilterModel[]> {
    const result = new Map<FeatureTypeName, BaseFilterModel[]>();
    filters.forEach(filter => {
      const key = filter.featureType || FeaturesFilterHelper.DEFAULT_FEATURE_TYPE_NAME;
      result.set(key, [ ...(result.get(key) || []), filter ]);
    });
    return result;
  }

  private static getOutput(options: CqlOptions): FilterGroupOutput<string> {
    return {
      convert: (filter, layerId) => CqlFilterHelper.convertFilter(filter, layerId, options),
      combine: (filters, operator) => filters.length > 1 ? `(${filters.join(` ${operator} `)})` : filters[0] ?? null,
    };
  }

  private static convertFilter(filter: BaseFilterModel, layerId: string, options: CqlOptions): string | null {
    if (FilterTypeHelper.isSpatialFilter(filter)) {
      return options.dialect === 'ecql' ? CqlSpatialFilterHelper.convertSpatialFilterToQuery(filter, layerId) : null;
    }
    if (!FilterTypeHelper.isAttributeFilter(filter)
      || (options.filterableAttributes !== null && !options.filterableAttributes.includes(filter.attribute))) {
      return null;
    }
    const condition = CqlFilterHelper.getCondition(filter, options);
    if (condition === null) {
      return null;
    }
    return filter.invertCondition ? `(NOT (${condition}))` : `(${condition})`;
  }

  private static getCondition(filter: AttributeFilterModel, options: CqlOptions): string | null {
    const attribute = filter.attribute;
    if (filter.condition === FilterConditionEnum.NULL_KEY) {
      return `${attribute} IS NULL`;
    }
    if (filter.condition === FilterConditionEnum.UNIQUE_VALUES_KEY) {
      const literals = filter.value.map(value => CqlFilterHelper.getLiteral(value, filter.attributeType, options));
      return literals.length === 0 || literals.includes(null) ? null : `${attribute} IN (${literals.join(', ')})`;
    }
    if (CqlFilterHelper.isNumeric(filter.attributeType)) {
      return CqlFilterHelper.getNumberCondition(filter, attribute);
    }
    if (filter.attributeType === AttributeType.STRING) {
      return CqlFilterHelper.getStringCondition(filter, attribute, options);
    }
    if (CqlFilterHelper.isDate(filter.attributeType)) {
      return CqlFilterHelper.getDateCondition(filter, attribute, options);
    }
    if (filter.attributeType === AttributeType.BOOLEAN) {
      if (filter.condition === FilterConditionEnum.BOOLEAN_TRUE_KEY) {
        return `${attribute} = TRUE`;
      }
      return filter.condition === FilterConditionEnum.BOOLEAN_FALSE_KEY ? `${attribute} = FALSE` : null;
    }
    return null;
  }

  private static getNumberCondition(filter: AttributeFilterModel, attribute: string): string | null {
    const from = CqlFilterHelper.getNumberLiteral(filter.value[0]);
    if (from === null) {
      return null;
    }
    if (filter.condition === FilterConditionEnum.NUMBER_BETWEEN_KEY) {
      const until = CqlFilterHelper.getNumberLiteral(filter.value[1]);
      return until === null ? null : `${attribute} BETWEEN ${from} AND ${until}`;
    }
    return CqlFilterHelper.NUMBER_OPERATORS.has(filter.condition) ? `${attribute} ${filter.condition} ${from}` : null;
  }

  /**
   * Compares with whole days: `ON` and `BETWEEN` include the days, `AFTER` and `BEFORE` exclude the day. A day runs from
   * 00:00:00.000 until 23:59:59.999 UTC, unless the value has a time part. Uses comparison operators, not the ECQL temporal operators
   * (`AFTER`, `BEFORE`), which the tailormap-api doesn't apply correctly for a WFS feature source.
   */
  private static getDateCondition(filter: AttributeFilterModel, attribute: string, options: CqlOptions): string | null {
    const start = CqlFilterHelper.getDateLiteral(filter.value[0], filter.attributeType, true, options);
    const end = CqlFilterHelper.getDateLiteral(
      filter.condition === FilterConditionEnum.DATE_BETWEEN_KEY ? filter.value[1] : filter.value[0],
      filter.attributeType,
      false,
      options,
    );
    if (start === null || end === null) {
      return null;
    }
    switch (filter.condition) {
      case FilterConditionEnum.DATE_ON_KEY:
      case FilterConditionEnum.DATE_BETWEEN_KEY:
        return `${attribute} >= ${start} AND ${attribute} <= ${end}`;
      case FilterConditionEnum.DATE_AFTER_KEY:
        return `${attribute} > ${end}`;
      case FilterConditionEnum.DATE_BEFORE_KEY:
        return `${attribute} < ${start}`;
      default:
        return null;
    }
  }

  /**
   * A date or timestamp literal, or null when the value isn't a date. CQL2 writes a `DATE` literal with the date part of the value for a
   * `date` attribute, and a `TIMESTAMP` literal otherwise. ECQL always writes a timestamp, because GeoTools doesn't match a `date`
   * attribute with a date literal.
   * @param value The date, with or without a time part.
   * @param attributeType The type of the attribute the value is compared with.
   * @param isStart For a value without a time part: whether to use the start of the day, or else the end.
   * @param options The CQL dialect.
   */
  private static getDateLiteral(value: string | undefined, attributeType: AttributeType, isStart: boolean, options: CqlOptions): string | null {
    if (options.dialect === 'cql2-text' && attributeType === AttributeType.DATE) {
      const day = (value ?? '').split('T')[0];
      return CqlFilterHelper.isIsoDate(day) ? `DATE('${day}')` : null;
    }
    const timestamp = CqlFilterHelper.getUtcTimestamp(value, isStart);
    return timestamp === null || options.dialect === 'ecql' ? timestamp : `TIMESTAMP('${timestamp}')`;
  }

  /**
   * Whether the value is an existing date in the extended ISO 8601 format (`2020-01-31`).
   */
  private static isIsoDate(value: string): boolean {
    return DateTime.fromFormat(value, 'yyyy-MM-dd').isValid;
  }

  /**
   * The value as an ISO 8601 timestamp in UTC, or null when the value isn't a date. A value without a time part gives the start or the
   * end of the day. A value with a time part but without an offset is taken as UTC.
   */
  private static getUtcTimestamp(value: string | undefined, isStart: boolean): string | null {
    const text = value ?? '';
    const dateTime = DateTime.fromISO(text, { zone: 'utc' });
    if (!dateTime.isValid || !CqlFilterHelper.isIsoDate(text.split('T')[0])) {
      return null;
    }
    if (!text.includes('T')) {
      return `${text}${isStart ? 'T00:00:00.000Z' : 'T23:59:59.999Z'}`;
    }
    return dateTime.toISO({ suppressMilliseconds: true });
  }

  /**
   * Uses `=` for equals rather than `LIKE` without a wildcard: some CQL2 services (such as PDOK) reject a `LIKE` pattern without a
   * wildcard. A case-insensitive comparison uses `ILIKE` in ECQL, so there `%` and `_` in the value of an equals filter are wildcards.
   */
  private static getStringCondition(filter: AttributeFilterModel, attribute: string, options: CqlOptions): string | null {
    if (filter.value.length === 0) {
      return null;
    }
    const operator = filter.condition === FilterConditionEnum.STRING_EQUALS_KEY ? '=' : 'LIKE';
    const pattern = operator === '=' ? filter.value[0] : CqlFilterHelper.getLikePattern(filter.condition, filter.value[0]);
    if (pattern === null) {
      return null;
    }
    const literal = CqlFilterHelper.getStringLiteral(pattern);
    if (filter.caseSensitive || !options.caseInsensitiveFilter) {
      return `${attribute} ${operator} ${literal}`;
    }
    return options.dialect === 'ecql' ? `${attribute} ILIKE ${literal}` : `CASEI(${attribute}) ${operator} CASEI(${literal})`;
  }

  private static getLikePattern(condition: FilterConditionEnum, value: string): string | null {
    switch (condition) {
      case FilterConditionEnum.STRING_LIKE_KEY: return `%${value}%`;
      case FilterConditionEnum.STRING_STARTS_WITH_KEY: return `${value}%`;
      case FilterConditionEnum.STRING_ENDS_WITH_KEY: return `%${value}`;
      default: return null;
    }
  }

  private static getLiteral(value: string, attributeType: AttributeType, options: CqlOptions): string | null {
    if (CqlFilterHelper.isNumeric(attributeType)) {
      return CqlFilterHelper.getNumberLiteral(value);
    }
    if (attributeType === AttributeType.BOOLEAN) {
      return value.toLowerCase() === 'true' ? 'TRUE' : 'FALSE';
    }
    if (CqlFilterHelper.isDate(attributeType)) {
      return CqlFilterHelper.getDateLiteral(value, attributeType, true, options);
    }
    return CqlFilterHelper.getStringLiteral(value);
  }

  private static getNumberLiteral(value: string | undefined): string | null {
    const number = CqlFilterHelper.parseNumber(value);
    return number === null ? null : `${number}`;
  }

  /**
   * The value as a number, or null when it isn't one.
   */
  public static parseNumber(value: string | undefined): number | null {
    const text = (value ?? '').trim();
    const number = Number(text);
    return text !== '' && Number.isFinite(number) ? number : null;
  }

  private static getStringLiteral(value: string): string {
    return `'${value.replaceAll('\'', '\'\'')}'`;
  }

  public static isNumeric(attributeType: AttributeType) {
    return attributeType === AttributeType.DOUBLE || attributeType === AttributeType.INTEGER || attributeType === AttributeType.NUMBER;
  }

  public static isDate(attributeType: AttributeType) {
    return attributeType === AttributeType.DATE || attributeType === AttributeType.TIMESTAMP;
  }

  private static isNumericFilterWithNoValue(filter: AttributeFilterModel) {
    return CqlFilterHelper.isNumeric(filter.attributeType)
      && (filter.condition !== FilterConditionEnum.NULL_KEY)
      && (!filter.value || filter.value.length === 0);
  }
}
