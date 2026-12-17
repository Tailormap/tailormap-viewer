/**
 * What an attribute list source supports for a layer. The attribute list hides the buttons for what is not supported.
 */
export interface AttributeListCapabilitiesModel {
  /**
   * The columns that can be sorted. Missing means every column.
   */
  sortableAttributes?: string[];
  /**
   * The columns that can be filtered. Missing means every column.
   */
  filterableAttributes?: string[];
  /**
   * Whether filters can match case-insensitively. When false, filters are case-sensitive only.
   */
  caseInsensitiveFilter: boolean;
  /**
   * Whether any page can be requested directly. When false (for example a source that pages by links), the "last page" button and
   * the jump-to-page dialog are not offered, also when the total is known.
   */
  jumpToPage: boolean;
  /**
   * Whether the source gives unique values for a column. When false, "choose values" is not offered in the filter dialog.
   */
  uniqueValues: boolean;
}

/**
 * The capabilities of a source that doesn't say what it supports: everything is allowed.
 */
export const DEFAULT_ATTRIBUTE_LIST_CAPABILITIES: AttributeListCapabilitiesModel = {
  caseInsensitiveFilter: true,
  jumpToPage: true,
  uniqueValues: true,
};
