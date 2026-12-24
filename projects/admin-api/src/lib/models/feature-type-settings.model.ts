import { AttributeSettingsModel } from './attribute-settings.model';
import { FeatureTypeTemplateModel } from './feature-type-template.model';
import { AttachmentAttributeModel, CombinationListModel, GeometryType } from '@tailormap-viewer/api';

export interface FeatureTypeSettingsModel {
  template?: FeatureTypeTemplateModel;
  attributeOrder?: string[];
  hideAttributes?: string[];
  editableAttributes?: string[];
  attributeSettings?: Record<string, AttributeSettingsModel>;
  attachmentAttributes?: AttachmentAttributeModel[];
  combinationLists?: CombinationListModel[];
  /** Geometry type for new features when the default geometry attribute has the generic geometry type. */
  newFeatureGeometryType?: GeometryType | null;
}
