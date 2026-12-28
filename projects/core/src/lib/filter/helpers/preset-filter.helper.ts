import { AttributeFilterModel, FilterConditionEnum, FilterGroupModel } from '@tailormap-viewer/api';
import { deepEqual } from 'fast-equals';
import { FilterTypeHelper } from './filter-type.helper';

export class PresetFilterHelper {

  /**
   * Compares only what a user can change in a preset filter group. A group that is not in the configured groups is never changed.
   */
  public static isChanged(group: FilterGroupModel, configuredGroups: FilterGroupModel<AttributeFilterModel>[]): boolean {
    const configuredGroup = configuredGroups.find(g => g.id === group.id);
    if (!configuredGroup) {
      return false;
    }
    if (!!group.disabled !== !!configuredGroup.disabled) {
      return true;
    }
    return group.filters.filter(FilterTypeHelper.isAttributeFilter).some(filter => {
      const configuredFilter = configuredGroup.filters.find(f => f.id === filter.id);
      return !!configuredFilter && PresetFilterHelper.isFilterChanged(filter, configuredFilter);
    });
  }

  private static isFilterChanged(filter: AttributeFilterModel, configuredFilter: AttributeFilterModel): boolean {
    return !!filter.disabled !== !!configuredFilter.disabled
      || filter.condition !== configuredFilter.condition
      || !deepEqual(PresetFilterHelper.getComparableValue(filter), PresetFilterHelper.getComparableValue(configuredFilter));
  }

  private static getComparableValue(filter: AttributeFilterModel): string[] {
    // Selecting a value again adds it to the end of the list, the order has no meaning for this condition
    return filter.condition === FilterConditionEnum.UNIQUE_VALUES_KEY ? [...filter.value].sort() : filter.value;
  }

}
