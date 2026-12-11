import { AttributeFilterModel, AttributeType, BaseFilterModel, FilterConditionEnum, FilterGroupModel } from '@tailormap-viewer/api';
import { CqlFilterHelper, FilterGroupOutput } from './cql-filter.helper';
import { FilterTypeHelper } from './filter-type.helper';
import { FeaturesFilterHelper } from './features-filter.helper';
import { DateTime } from 'luxon';

/**
 * What the service supports for a layer, as far as filters are concerned.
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

/**
 * Turns filter groups into a CQL2 text filter (`filter-lang=cql2-text`) for an OGC API - Features service. Uses the same filter group
 * logic as {@link CqlFilterHelper}; only the conditions are written differently, using basic CQL2 only.
 */
export class Cql2TextFilterHelper {

  private static readonly PLAIN_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

  /**
   * A date in the extended ISO 8601 format (`2020-01-31`), which CQL2 date and timestamp literals use.
   */
  private static readonly ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

  /**
   * CQL2 keywords that can't be used as an unquoted attribute name.
   */
  private static readonly KEYWORDS = new Set([
    'AND', 'OR', 'NOT', 'LIKE', 'BETWEEN', 'IN', 'IS', 'NULL', 'TRUE', 'FALSE', 'CASEI', 'ACCENTI', 'DATE', 'TIMESTAMP', 'INTERVAL',
  ]);

  private static readonly NUMBER_OPERATORS = new Set<FilterConditionEnum>([
    FilterConditionEnum.NUMBER_EQUALS_KEY,
    FilterConditionEnum.NUMBER_NOT_EQUALS_KEY,
    FilterConditionEnum.NUMBER_LARGER_THAN_KEY,
    FilterConditionEnum.NUMBER_SMALLER_THAN_KEY,
    FilterConditionEnum.NUMBER_LARGER_EQUALS_THAN_KEY,
    FilterConditionEnum.NUMBER_SMALLER_EQUALS_THAN_KEY,
  ]);

  /**
   * Returns the CQL2 text filter for the layer, or null when nothing is filtered.
   * @param filterGroups The filter groups. Groups for other layers are ignored.
   * @param layerId The layer to get the filter for.
   * @param capabilities What the service supports for the layer. Filters on other attributes are left out.
   */
  public static getFilterForLayer(
    filterGroups: FilterGroupModel[],
    layerId: string,
    capabilities: Cql2TextFilterCapabilities,
  ): string | null {
    const output: FilterGroupOutput<string> = {
      convert: filter => Cql2TextFilterHelper.convertFilter(filter, capabilities),
      combine: (filters, operator) => CqlFilterHelper.wrapFilters(filters, operator) || null,
    };
    const filters = CqlFilterHelper.traverseFilterGroups(filterGroups.filter(g => g.layerIds.includes(layerId)), layerId, output);
    return FeaturesFilterHelper.getFilter(filters);
  }

  private static convertFilter(filter: BaseFilterModel, capabilities: Cql2TextFilterCapabilities): string | null {
    if (!FilterTypeHelper.isAttributeFilter(filter)) {
      return null;
    }
    if (!capabilities.filterableAttributes.includes(filter.attribute)) {
      return null;
    }
    const condition = Cql2TextFilterHelper.getCondition(filter, capabilities);
    if (condition === null) {
      return null;
    }
    return filter.invertCondition ? `(NOT (${condition}))` : `(${condition})`;
  }

  private static getCondition(filter: AttributeFilterModel, capabilities: Cql2TextFilterCapabilities): string | null {
    const attribute = Cql2TextFilterHelper.getAttributeName(filter.attribute);
    if (filter.condition === FilterConditionEnum.NULL_KEY) {
      return `${attribute} IS NULL`;
    }
    if (filter.condition === FilterConditionEnum.UNIQUE_VALUES_KEY) {
      // CQL2 `IN` needs advanced comparison operators, which a service with basic CQL2 may not support.
      const comparisons = filter.value.map(value => {
        const literal = Cql2TextFilterHelper.getLiteral(value, filter.attributeType);
        return literal === null ? null : `${attribute} = ${literal}`;
      });
      return comparisons.length === 0 || comparisons.includes(null) ? null : comparisons.join(' OR ');
    }
    if (CqlFilterHelper.isNumeric(filter.attributeType)) {
      return Cql2TextFilterHelper.getNumberCondition(filter, attribute);
    }
    if (filter.attributeType === AttributeType.STRING) {
      return Cql2TextFilterHelper.getStringCondition(filter, attribute, capabilities);
    }
    if (CqlFilterHelper.isDate(filter.attributeType)) {
      return Cql2TextFilterHelper.getDateCondition(filter, attribute);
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
    const from = Cql2TextFilterHelper.getNumberLiteral(filter.value[0]);
    if (from === null) {
      return null;
    }
    if (filter.condition === FilterConditionEnum.NUMBER_BETWEEN_KEY) {
      // CQL2 `BETWEEN` needs advanced comparison operators, which a service with basic CQL2 may not support.
      const until = Cql2TextFilterHelper.getNumberLiteral(filter.value[1]);
      return until === null ? null : `${attribute} >= ${from} AND ${attribute} <= ${until}`;
    }
    return Cql2TextFilterHelper.NUMBER_OPERATORS.has(filter.condition) ? `${attribute} ${filter.condition} ${from}` : null;
  }

  /**
   * Compares with whole days, as {@link CqlFilterHelper} does: `ON` and `BETWEEN` include the days, `AFTER` and `BEFORE` exclude the
   * day. For a `timestamp` attribute a day runs from 00:00:00.000 until 23:59:59.999 UTC, unless the value has a time part.
   * Not CQL2 `BETWEEN`, which is for numbers only.
   */
  private static getDateCondition(filter: AttributeFilterModel, attribute: string): string | null {
    const isDate = filter.attributeType === AttributeType.DATE;
    const getLiteral = (value: string | undefined, isStart: boolean) => isDate
      ? Cql2TextFilterHelper.getDateLiteral(value)
      : Cql2TextFilterHelper.getTimestampLiteral(value, isStart);
    const start = getLiteral(filter.value[0], true);
    const end = getLiteral(filter.condition === FilterConditionEnum.DATE_BETWEEN_KEY ? filter.value[1] : filter.value[0], false);
    if (start === null || end === null) {
      return null;
    }
    switch (filter.condition) {
      case FilterConditionEnum.DATE_ON_KEY:
        return isDate ? `${attribute} = ${start}` : `${attribute} >= ${start} AND ${attribute} <= ${end}`;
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
   * A `DATE` literal for the date part of the value, or null when it isn't a date.
   */
  private static getDateLiteral(value: string | undefined): string | null {
    const day = (value ?? '').split('T')[0];
    return Cql2TextFilterHelper.ISO_DATE.test(day) && DateTime.fromISO(day).isValid ? `DATE('${day}')` : null;
  }

  /**
   * A `TIMESTAMP` literal, or null when the value isn't a date. A value without a time part gives the start or the end of the day in UTC.
   * A value with a time part is used as is; without an offset it is taken as UTC, with an offset it is converted to UTC, because a CQL2
   * timestamp must be in UTC.
   */
  private static getTimestampLiteral(value: string | undefined, isStart: boolean): string | null {
    const text = value ?? '';
    const dateTime = DateTime.fromISO(text, { zone: 'utc' });
    if (!dateTime.isValid || !Cql2TextFilterHelper.ISO_DATE.test(text.split('T')[0])) {
      return null;
    }
    if (!text.includes('T')) {
      return `TIMESTAMP('${text}${isStart ? 'T00:00:00.000Z' : 'T23:59:59.999Z'}')`;
    }
    return `TIMESTAMP('${dateTime.toISO({ suppressMilliseconds: true })}')`;
  }

  private static getStringCondition(filter: AttributeFilterModel, attribute: string, capabilities: Cql2TextFilterCapabilities): string | null {
    if (filter.value.length === 0) {
      return null;
    }
    const pattern = Cql2TextFilterHelper.getLikePattern(filter.condition, filter.value[0]);
    if (pattern === null) {
      return null;
    }
    return !filter.caseSensitive && capabilities.caseInsensitiveFilter
      ? `CASEI(${attribute}) LIKE CASEI(${Cql2TextFilterHelper.getStringLiteral(pattern)})`
      : `${attribute} LIKE ${Cql2TextFilterHelper.getStringLiteral(pattern)}`;
  }

  private static getLikePattern(condition: FilterConditionEnum, value: string): string | null {
    switch (condition) {
      case FilterConditionEnum.STRING_EQUALS_KEY: return value;
      case FilterConditionEnum.STRING_LIKE_KEY: return `%${value}%`;
      case FilterConditionEnum.STRING_STARTS_WITH_KEY: return `${value}%`;
      case FilterConditionEnum.STRING_ENDS_WITH_KEY: return `%${value}`;
      default: return null;
    }
  }

  private static getLiteral(value: string, attributeType: AttributeType): string | null {
    if (CqlFilterHelper.isNumeric(attributeType)) {
      return Cql2TextFilterHelper.getNumberLiteral(value);
    }
    if (attributeType === AttributeType.BOOLEAN) {
      return value.toLowerCase() === 'true' ? 'TRUE' : 'FALSE';
    }
    if (attributeType === AttributeType.DATE) {
      return Cql2TextFilterHelper.getDateLiteral(value);
    }
    if (attributeType === AttributeType.TIMESTAMP) {
      return Cql2TextFilterHelper.getTimestampLiteral(value, true);
    }
    return Cql2TextFilterHelper.getStringLiteral(value);
  }

  /**
   * The value as a CQL2 number literal, or null when it isn't a number.
   */
  private static getNumberLiteral(value: string | undefined): string | null {
    const text = (value ?? '').trim();
    const number = Number(text);
    return text !== '' && Number.isFinite(number) ? `${number}` : null;
  }

  private static getAttributeName(name: string): string {
    return Cql2TextFilterHelper.PLAIN_IDENTIFIER.test(name) && !Cql2TextFilterHelper.KEYWORDS.has(name.toUpperCase())
      ? name
      : `"${name.replace(/"/g, '""')}"`;
  }

  private static getStringLiteral(value: string): string {
    return `'${value.replace(/'/g, '\'\'')}'`;
  }

}
