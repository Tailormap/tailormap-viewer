import { CombinationListModel } from '@tailormap-viewer/api';

/** Values of the fields of a feature by attribute name, as strings. Empty (null, undefined, '', blank) is null. */
export type CombinationValues = Record<string, string | null>;

/**
 * Logic for combination lists in a form. A form fills the attributes of a combination list in order: the options of a
 * field are the values that fit the filled fields before it, in each list the attribute is in. An empty value always
 * matches. Values are compared as strings.
 *
 * An empty cell in a row means "not applicable": a filled value never matches it. When every row that fits the filled
 * fields before an attribute has an empty cell for it, the attribute has no options, so the form disables it. This
 * lets one list describe a decision tree, with one row per end point.
 */
export class CombinationListHelper {

  public static toValue(value: unknown): string | null {
    if (value === null || typeof value === 'undefined') {
      return null;
    }
    const stringValue = String(value);
    return stringValue.trim() === '' ? null : stringValue;
  }

  public static getAttributes(lists: CombinationListModel[]): Set<string> {
    return new Set(lists.flatMap(list => list.attributes));
  }

  /**
   * The values of the attribute that fit the filled attributes before it in each of its lists, in order of first
   * occurrence (lists in the configured order, then rows).
   */
  public static getOptions(attribute: string, values: CombinationValues, lists: CombinationListModel[]): string[] {
    const listsWithAttribute = lists.filter(list => list.attributes.includes(attribute));
    if (listsWithAttribute.length === 0) {
      return [];
    }
    const allowedPerList = listsWithAttribute
      .map(list => CombinationListHelper.getOptionsInList(attribute, values, list))
      .filter((allowed): allowed is Set<string> => allowed !== null);
    const options = new Set<string>();
    listsWithAttribute.forEach(list => {
      const index = list.attributes.indexOf(attribute);
      list.rows
        .map(row => CombinationListHelper.getCell(row, index))
        .filter((value): value is string => value !== null && allowedPerList.every(allowed => allowed.has(value)))
        .forEach(value => options.add(value));
    });
    return Array.from(options);
  }

  /**
   * The filled attributes after the attribute in its lists that no longer fit the filled attributes before them,
   * checked left to right as if the earlier ones were already cleared.
   */
  public static getNoLongerFitting(attribute: string, values: CombinationValues, lists: CombinationListModel[]): string[] {
    const remaining: CombinationValues = { ...values };
    const noLongerFitting: string[] = [];
    lists.filter(list => list.attributes.includes(attribute)).forEach(list => {
      list.attributes.slice(list.attributes.indexOf(attribute) + 1).forEach(laterAttribute => {
        const value = CombinationListHelper.toValue(remaining[laterAttribute]);
        const allowed = CombinationListHelper.getOptionsInList(laterAttribute, remaining, list);
        if (value === null || allowed === null || allowed.has(value)) {
          return;
        }
        remaining[laterAttribute] = null;
        if (!noLongerFitting.includes(laterAttribute)) {
          noLongerFitting.push(laterAttribute);
        }
      });
    });
    return noLongerFitting;
  }

  /**
   * Empty fillable attributes with exactly one option and a filled attribute before them in a list, repeated until
   * stable. Fillable are the required, editable fields: for other fields empty is a valid choice too.
   */
  public static getAutoFill(
    values: CombinationValues,
    lists: CombinationListModel[],
    fillable: Set<string>,
  ): Record<string, string> {
    const current: CombinationValues = { ...values };
    const filled: Record<string, string> = {};
    const candidates = Array.from(CombinationListHelper.getAttributes(lists)).filter(attribute => fillable.has(attribute));
    let changed = true;
    while (changed) {
      changed = false;
      candidates.forEach(attribute => {
        if (CombinationListHelper.toValue(current[attribute]) !== null
          || !CombinationListHelper.hasFilledAttributeBefore(attribute, current, lists)) {
          return;
        }
        const options = CombinationListHelper.getOptions(attribute, current, lists);
        if (options.length === 1) {
          current[attribute] = options[0];
          filled[attribute] = options[0];
          changed = true;
        }
      });
    }
    return filled;
  }

  /**
   * The values of the attribute in the rows of the list that match the filled attributes before it, or null when
   * nothing before it is filled: then the list does not limit the attribute. Empty cells are left out.
   */
  private static getOptionsInList(attribute: string, values: CombinationValues, list: CombinationListModel): Set<string> | null {
    const index = list.attributes.indexOf(attribute);
    const filledBefore = list.attributes.slice(0, index)
      .map((before, beforeIndex) => ({ index: beforeIndex, value: CombinationListHelper.toValue(values[before]) }))
      .filter(before => before.value !== null);
    if (filledBefore.length === 0) {
      return null;
    }
    return new Set(list.rows
      .filter(row => filledBefore.every(before => CombinationListHelper.getCell(row, before.index) === before.value))
      .map(row => CombinationListHelper.getCell(row, index))
      .filter((value): value is string => value !== null));
  }

  /** The cell as a value, null when empty ("not applicable"). */
  private static getCell(row: string[], index: number): string | null {
    return CombinationListHelper.toValue(row[index]);
  }

  private static hasFilledAttributeBefore(attribute: string, values: CombinationValues, lists: CombinationListModel[]): boolean {
    return lists.some(list => list.attributes
      .slice(0, Math.max(0, list.attributes.indexOf(attribute)))
      .some(before => CombinationListHelper.toValue(values[before]) !== null));
  }

}
