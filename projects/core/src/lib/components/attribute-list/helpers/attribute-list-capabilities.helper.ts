import { AttributeListCapabilitiesModel } from '../models/attribute-list-capabilities.model';

/**
 * Answers per column what the capabilities of an attribute list source allow. A missing attribute list means every column.
 */
export class AttributeListCapabilitiesHelper {

  public static canSort(capabilities: AttributeListCapabilitiesModel, columnId: string): boolean {
    return AttributeListCapabilitiesHelper.isAllowed(capabilities.sortableAttributes, columnId);
  }

  public static canFilter(capabilities: AttributeListCapabilitiesModel, columnId: string): boolean {
    return AttributeListCapabilitiesHelper.isAllowed(capabilities.filterableAttributes, columnId);
  }

  private static isAllowed(attributes: string[] | undefined, columnId: string): boolean {
    return !attributes || attributes.includes(columnId);
  }

}
