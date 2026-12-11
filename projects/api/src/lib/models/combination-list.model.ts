/**
 * Allowed combinations of values of two or more attributes of a feature type. Each row is one valid combination.
 * Forms fill the attributes in this order: a field only offers values that fit the filled fields before it.
 */
export interface CombinationListModel {
  attributes: string[];
  /**
   * The values of the attributes, in the order of attributes. An empty cell means "not applicable": the attribute must
   * stay empty for that combination. Values are compared as strings, so a value of an integer attribute is written as
   * the database returns it (no leading zeros, no sign, no spaces).
   */
  rows: string[][];
}
