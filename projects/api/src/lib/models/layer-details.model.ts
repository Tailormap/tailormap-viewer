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
    /**
     * Set when geometryType is GEOMETRY and an admin selected a single geometry type for new features. The edit
     * tool then creates and copies features as if the geometry column had this type.
     */
    newFeatureGeometryType?: GeometryType | null;
    editable: boolean;
    form?: { options: FormOptionsModel; fields: FormFieldModel[] } | null;
    attributes: AttributeModel[];
    attachmentAttributes: AttachmentAttributeModel[];
    /** Only the combination lists of which all attributes are visible for the app layer. */
    combinationLists?: CombinationListModel[];
}
