import { GeometryType } from './geometry-type.enum';
import { AttributeModel } from './attribute.model';
import { FormOptionsModel } from './form-options.model';
import { FormFieldModel } from './form-field.model';
import { AttachmentAttributeModel } from './attachment-attribute.model';
import { CombinationListModel } from './combination-list.model';

export interface LayerDetailsModel {
    id: string;
    featureTypeName: string;
    serviceId: number;
    geometryAttribute: string;
    geometryAttributeIndex: number;
    geometryType: GeometryType;
    editable: boolean;
    form?: { options: FormOptionsModel; fields: FormFieldModel[] } | null;
    attributes: AttributeModel[];
    attachmentAttributes: AttachmentAttributeModel[];
    /** Only the combination lists of which all attributes are visible for the app layer. */
    combinationLists?: CombinationListModel[];
}
