import { FeatureSourceModel, FeatureTypeModel } from '@tailormap-admin/admin-api';
import { SettingsFormKey } from '../../shared/settings-sections/settings-section.model';

/** What the feature type section functions need besides the feature type itself. */
export interface FeatureTypeSettingsLookups {
  /** The feature source of the feature type, null while it is not loaded. */
  featureSource: FeatureSourceModel | null;
}

/** The settings form of a feature type, to register sections for. */
export const FEATURE_TYPE_SETTINGS_FORM = new SettingsFormKey<FeatureTypeModel, FeatureTypeSettingsLookups>('featureType');

/** The types of the built-in feature type sections. */
export enum FeatureTypeSettingsSectionEnum {
  TEMPLATE = 'template',
  ATTRIBUTES = 'attributes',
  ATTACHMENT_ATTRIBUTES = 'attachmentAttributes',
  COMBINATION_LISTS = 'combinationLists',
}
