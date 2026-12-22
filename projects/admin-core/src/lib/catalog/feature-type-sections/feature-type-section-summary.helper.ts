import { FeatureTypeModel } from '@tailormap-admin/admin-api';
import { AttributeType } from '@tailormap-viewer/api';
import { SettingsSectionIconModel, SettingsSectionSummaryModel } from '../../shared/settings-sections/settings-section.model';

/**
 * The summaries of the built-in feature type sections, and which sections apply. Pure functions of the feature type
 * with its pending update merged.
 */
export class FeatureTypeSectionSummaryHelper {

  public static isWriteable(featureType: FeatureTypeModel): boolean {
    return !!featureType.writeable;
  }

  public static getTemplateSummary(featureType: FeatureTypeModel): SettingsSectionSummaryModel {
    return {
      text: featureType.settings.template?.template?.trim()
        ? $localize `:@@admin-core.catalog.set:Set`
        : $localize `:@@admin-core.catalog.not-set:Not set`,
    };
  }

  public static getAttributesSummary(featureType: FeatureTypeModel): SettingsSectionSummaryModel {
    const total = featureType.attributes.length;
    const hidden = featureType.settings.hideAttributes?.length ?? 0;
    const geometryIcon = FeatureTypeSectionSummaryHelper.getGeometryTypeIcon(featureType);
    const icons = geometryIcon ? [geometryIcon] : [];
    if (!featureType.writeable) {
      return { text: $localize `:@@admin-core.catalog.attributes-description-read-only:Total: ${total}:total:, hidden: ${hidden}:hidden:`, icons };
    }
    const editable = featureType.settings.editableAttributes?.length ?? 0;
    return {
      text: $localize `:@@admin-core.catalog.attributes-description:Total: ${total}:total:, hidden: ${hidden}:hidden:, editable: ${editable}:editable:`,
      icons,
    };
  }

  public static getAttachmentAttributesSummary(featureType: FeatureTypeModel): SettingsSectionSummaryModel {
    const attributes = (featureType.settings.attachmentAttributes ?? []).map(a => a.attributeName).filter(name => !!name);
    return { text: attributes.length ? attributes.join(', ') : $localize `:@@admin-core.catalog.none:None` };
  }

  public static getCombinationListsSummary(featureType: FeatureTypeModel): SettingsSectionSummaryModel {
    const lists = featureType.settings.combinationLists ?? [];
    if (lists.length === 0) {
      return { text: $localize `:@@admin-core.catalog.none:None` };
    }
    const rows = lists.reduce((sum, list) => sum + list.rows.length, 0);
    return { text: $localize `:@@admin-core.catalog.combination-lists-description:Lists: ${lists.length}:lists:, rows: ${rows}:rows:` };
  }

  /** The icon for the geometry type of the default geometry attribute, if there is one. */
  public static getGeometryTypeIcon(featureType: FeatureTypeModel): SettingsSectionIconModel | null {
    const geometryAttribute = featureType.attributes.find(a => a.name === featureType.defaultGeometryAttribute);
    switch (geometryAttribute?.type) {
      case AttributeType.POINT:
      case AttributeType.MULTIPOINT:
        return { svgIcon: 'draw_point', label: $localize `:@@admin-core.catalog.geometry-type-point:Geometry type: point` };
      case AttributeType.LINESTRING:
      case AttributeType.MULTILINESTRING:
        return { svgIcon: 'draw_line', label: $localize `:@@admin-core.catalog.geometry-type-line:Geometry type: line` };
      case AttributeType.POLYGON:
      case AttributeType.MULTIPOLYGON:
        return { svgIcon: 'draw_polygon', label: $localize `:@@admin-core.catalog.geometry-type-polygon:Geometry type: polygon` };
      case AttributeType.GEOMETRY:
      case AttributeType.GEOMETRY_COLLECTION:
        return { svgIcon: 'map', label: $localize `:@@admin-core.catalog.geometry-type-any:Geometry type: any geometry` };
      default:
        return null;
    }
  }

}
