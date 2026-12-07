/**
 * Allowed combinations of values of two or more attributes of a feature type. Each row is one valid combination.
 * Forms fill the attributes in this order: a field only offers values that fit the filled fields before it.
 */
export interface CombinationListModel {
  attributes: string[];
  /** Each row has a non-empty value for every attribute, in the order of attributes. */
  rows: string[][];
}
