import {
  AttributeType, ChoiceListValueModel, CombinationListModel, FormFieldModel, FormFieldControlTypeEnum, FormFieldControlTypeHelper,
} from '@tailormap-viewer/api';
import { AttributeDescriptorModel, FeatureTypeModel } from '@tailormap-admin/admin-api';

export class EditFormFieldHelper {

  public static controlTypes = [
    {
      label: $localize `:@@admin-core.form.field-type-text:Text field`,
      value: FormFieldControlTypeEnum.TEXT,
      allowedForAttributeTypes: FormFieldControlTypeHelper.getAllowedAttributeTypes(FormFieldControlTypeEnum.TEXT),
    },
    {
      label: $localize `:@@admin-core.form.field-type-number:Number field`,
      value: FormFieldControlTypeEnum.NUMBER,
      allowedForAttributeTypes: FormFieldControlTypeHelper.getAllowedAttributeTypes(FormFieldControlTypeEnum.NUMBER),
    },
    {
      label: $localize `:@@admin-core.form.field-type-select:Choice list`,
      value: FormFieldControlTypeEnum.SELECT,
      allowedForAttributeTypes: FormFieldControlTypeHelper.getAllowedAttributeTypes(FormFieldControlTypeEnum.SELECT),
    },
    {
      label: $localize `:@@admin-core.form.field-type-textarea:Textarea field`,
      value: FormFieldControlTypeEnum.TEXTAREA,
      allowedForAttributeTypes: FormFieldControlTypeHelper.getAllowedAttributeTypes(FormFieldControlTypeEnum.TEXTAREA),
    },
    {
      label: $localize `:@@admin-core.form.field-type-checkbox:Checkbox`,
      value: FormFieldControlTypeEnum.CHECKBOX,
      allowedForAttributeTypes: FormFieldControlTypeHelper.getAllowedAttributeTypes(FormFieldControlTypeEnum.CHECKBOX),
    },
    {
      label: $localize `:@@admin-core.form.field-type-date:Date field`,
      value: FormFieldControlTypeEnum.DATE,
      allowedForAttributeTypes: FormFieldControlTypeHelper.getAllowedAttributeTypes(FormFieldControlTypeEnum.DATE),
    },
    {
      label: $localize `:@@admin-core.form.field-type-datetime:Date and time field`,
      value: FormFieldControlTypeEnum.DATETIME,
      allowedForAttributeTypes: FormFieldControlTypeHelper.getAllowedAttributeTypes(FormFieldControlTypeEnum.DATETIME),
    },
  ];

  public static getControlType(controlType?: string): FormFieldControlTypeEnum {
    return Object.values(FormFieldControlTypeEnum).find(value => value === controlType) ?? FormFieldControlTypeEnum.TEXT;
  }

  /** The edit control for a newly added form field, based on the attribute type. */
  public static getDefaultControlType(attribute?: Pick<AttributeDescriptorModel, 'type'> | null): FormFieldControlTypeEnum {
    return attribute ? FormFieldControlTypeHelper.getDefaultControlType(attribute.type) : FormFieldControlTypeEnum.TEXT;
  }

  /**
   * Replaces the control of fields which is not compatible with the type of their attribute by the default control for the attribute.
   * This happens for fields added before field controls defaulted to one based on the attribute type, or when the attribute type changed after
   * refreshing the feature source. Fields for attributes which no longer exist are left alone.
   * @returns the corrected fields, or null when no field needed correcting
   */
  public static correctControlTypes(
    fields: FormFieldModel[],
    attributes: Array<{ name: string; type: AttributeType }>,
  ): FormFieldModel[] | null {
    const attributeTypes = new Map(attributes.map(a => [ a.name, a.type ]));
    let corrected = false;
    const correctedFields = fields.map(field => {
      const attributeType = attributeTypes.get(field.name);
      if (!attributeType || FormFieldControlTypeHelper.isAllowedForAttributeType(field.controlType, attributeType)) {
        return field;
      }
      corrected = true;
      return { ...field, controlType: FormFieldControlTypeHelper.getDefaultControlType(attributeType) };
    });
    return corrected ? correctedFields : null;
  }

  /**
   * Converts the values as edited in the admin to the values of the choice list of a form field. A label is only stored when it differs
   * from the value: the viewer shows the value when there is no label, so a copy of the value only makes the form config
   * larger, and would keep showing the old value after the value is changed.
   */
  public static getValueList(valueList: Array<Partial<{ value: string; label: string }>>): ChoiceListValueModel[] {
    return valueList.map(item => {
      const value = item.value || '';
      return item.label && item.label !== value ? { value, label: item.label } : { value };
    });
  }

  public static getFilteredControlTypes(fieldName?: string, featureType?: FeatureTypeModel | null) {
    if (!fieldName || !featureType) {
      return EditFormFieldHelper.controlTypes;
    }
    const attribute = featureType?.attributes.find(a => a.name === fieldName);
    if (!attribute) {
      return EditFormFieldHelper.controlTypes;
    }
    return EditFormFieldHelper.controlTypes.filter(controlType => {
      return controlType.allowedForAttributeTypes.includes(attribute.type);
    });
  }

  /**
   * The combination lists of the feature type which contain the attribute of a field. The options of such a field come from these lists,
   * so the control and choice list configured for the field are ignored by the viewer. Lists with an attribute that is hidden in the
   * feature type or no longer exists are left out: the viewer doesn't get those (a configuration error the form warns about).
   */
  public static getCombinationLists(fieldName?: string, featureType?: FeatureTypeModel | null): CombinationListModel[] {
    if (!fieldName || !featureType) {
      return [];
    }
    const hidden = new Set(featureType.settings?.hideAttributes ?? []);
    const shown = new Set(featureType.attributes.map(a => a.name).filter(name => !hidden.has(name)));
    return (featureType.settings?.combinationLists ?? [])
      .filter(list => list.attributes.includes(fieldName) && list.attributes.every(attribute => shown.has(attribute)));
  }

  /** Text for the form editor telling the options of a field come from combination lists, or null when they do not. */
  public static getCombinationListInfo(fieldName?: string, featureType?: FeatureTypeModel | null): string | null {
    const lists = EditFormFieldHelper.getCombinationLists(fieldName, featureType);
    if (lists.length === 0) {
      return null;
    }
    const attributes = lists.map(list => list.attributes.join(', ')).join('; ');
    const options = $localize `:@@admin-core.form.options-from-combination-list:Options from combination list (${attributes}:attributes:)`;
    const appLayerNote = $localize `:@@admin-core.form.combination-list-app-layer-note:Where an application layer hides an attribute of the list, the list is not used.`;
    return `${options}. ${appLayerNote}`;
  }

}
