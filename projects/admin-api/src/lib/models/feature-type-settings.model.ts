import { AttributeSettingsModel } from './attribute-settings.model';
import { FeatureTypeTemplateModel } from './feature-type-template.model';
import { AttachmentAttributeModel, CombinationListModel } from '@tailormap-viewer/api';

export interface FeatureTypeSettingsModel {
  template?: FeatureTypeTemplateModel;
  attributeOrder?: string[];
  hideAttributes?: string[];
  editableAttributes?: string[];
  attributeSettings?: Record<string, AttributeSettingsModel>;
  attachmentAttributes?: AttachmentAttributeModel[];
  combinationLists?: CombinationListModel[];
}
