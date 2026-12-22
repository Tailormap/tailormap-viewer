/** What an attribute list source supports for a layer. The attribute list hides the buttons for what is not supported. */
export interface AttributeListCapabilitiesModel {
  /** Missing means every column. */
  sortableAttributes?: string[];
  /** Missing means every column. */
  filterableAttributes?: string[];
  /** When false, filters are case-sensitive only. */
  caseInsensitiveFilter: boolean;
  /**
   * When false (for example a source that pages by links), the "last page" button and the jump-to-page dialog are not offered, also when
   * the total is known.
   */
  jumpToPage: boolean;
  /** When false, "choose values" is not offered in the filter dialog. */
  uniqueValues: boolean;
}

export const DEFAULT_ATTRIBUTE_LIST_CAPABILITIES: AttributeListCapabilitiesModel = {
  caseInsensitiveFilter: true,
  jumpToPage: true,
  uniqueValues: true,
};
