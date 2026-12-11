import { describe, test, expect } from 'vitest';
import { AttributeType, FormFieldControlTypeEnum } from '@tailormap-viewer/api';
import { EditFormFieldHelper } from './edit-form-field.helper';
import { getAttributeDescriptor, getFeatureType } from '@tailormap-admin/admin-api';

describe('EditFormFieldHelper', () => {

  test('default field control is based on the attribute type', () => {
    expect(EditFormFieldHelper.getDefaultControlType({ type: AttributeType.STRING })).toBe(FormFieldControlTypeEnum.TEXT);
    expect(EditFormFieldHelper.getDefaultControlType({ type: AttributeType.DATE })).toBe(FormFieldControlTypeEnum.DATE);
    expect(EditFormFieldHelper.getDefaultControlType({ type: AttributeType.TIMESTAMP })).toBe(FormFieldControlTypeEnum.DATETIME);
    expect(EditFormFieldHelper.getDefaultControlType({ type: AttributeType.INTEGER })).toBe(FormFieldControlTypeEnum.NUMBER);
    expect(EditFormFieldHelper.getDefaultControlType({ type: AttributeType.DOUBLE })).toBe(FormFieldControlTypeEnum.NUMBER);
    expect(EditFormFieldHelper.getDefaultControlType({ type: AttributeType.BOOLEAN })).toBe(FormFieldControlTypeEnum.CHECKBOX);
    expect(EditFormFieldHelper.getDefaultControlType(null)).toBe(FormFieldControlTypeEnum.TEXT);
  });

  test('default field control is always allowed for the attribute type', () => {
    const types = [
      AttributeType.STRING, AttributeType.DATE, AttributeType.TIMESTAMP, AttributeType.INTEGER,
      AttributeType.NUMBER, AttributeType.DOUBLE, AttributeType.BOOLEAN,
    ];
    types.forEach(type => {
      const allowed = EditFormFieldHelper.controlTypes.filter(f => f.allowedForAttributeTypes.includes(type)).map(f => f.value);
      expect(allowed).toContain(EditFormFieldHelper.getDefaultControlType({ type }));
    });
  });

  test('corrects field controls which are incompatible with the attribute type', () => {
    const fields = [
      { name: 'name', label: 'Name', controlType: FormFieldControlTypeEnum.TEXTAREA },
      { name: 'created', label: 'Created', controlType: FormFieldControlTypeEnum.TEXT },
      { name: 'count', label: 'Count', controlType: FormFieldControlTypeEnum.SELECT },
      { name: 'removed', label: 'Removed', controlType: FormFieldControlTypeEnum.TEXT },
    ];
    const attributes = [
      { name: 'name', type: AttributeType.STRING },
      { name: 'created', type: AttributeType.DATE },
      { name: 'count', type: AttributeType.INTEGER },
    ];
    const corrected = EditFormFieldHelper.correctControlTypes(fields, attributes);
    expect(corrected?.map(f => f.controlType)).toEqual([
      FormFieldControlTypeEnum.TEXTAREA, FormFieldControlTypeEnum.DATE, FormFieldControlTypeEnum.SELECT, FormFieldControlTypeEnum.TEXT,
    ]);
    expect(corrected?.[1]).toEqual({ name: 'created', label: 'Created', controlType: FormFieldControlTypeEnum.DATE });
  });

  test('returns null when no field controls need correcting', () => {
    const fields = [{ name: 'name', label: 'Name', controlType: FormFieldControlTypeEnum.TEXT }];
    expect(EditFormFieldHelper.correctControlTypes(fields, [{ name: 'name', type: AttributeType.STRING }])).toBeNull();
  });

  test('stores a choice list label only when it differs from the value', () => {
    expect(EditFormFieldHelper.getValueList([
      { value: 'Ja', label: '' },
      { value: 'Nee', label: 'Nee' },
      { value: '2001', label: 'SIKB 2001' },
      { value: 'x' },
      {},
    ])).toEqual([
      { value: 'Ja' },
      { value: 'Nee' },
      { value: '2001', label: 'SIKB 2001' },
      { value: 'x' },
      { value: '' },
    ]);
  });

  const getAttributes = () => [ 'group', 'species', 'stage', 'remark' ].map(name => getAttributeDescriptor({ id: name, name }));

  test('finds the combination lists containing the attribute of a field', () => {
    const groupSpecies = { attributes: [ 'group', 'species' ], rows: [[ 'Birds', 'Sparrow' ]] };
    const groupStage = { attributes: [ 'group', 'stage' ], rows: [[ 'Birds', 'Adult' ]] };
    const featureType = getFeatureType({ attributes: getAttributes(), settings: { combinationLists: [ groupSpecies, groupStage ] } });
    expect(EditFormFieldHelper.getCombinationLists('species', featureType)).toEqual([groupSpecies]);
    expect(EditFormFieldHelper.getCombinationLists('group', featureType)).toEqual([ groupSpecies, groupStage ]);
    expect(EditFormFieldHelper.getCombinationLists('remark', featureType)).toEqual([]);
    expect(EditFormFieldHelper.getCombinationLists('group', getFeatureType())).toEqual([]);
    expect(EditFormFieldHelper.getCombinationLists('group', null)).toEqual([]);
    expect(EditFormFieldHelper.getCombinationLists(undefined, featureType)).toEqual([]);
  });

  test('leaves out combination lists with an attribute that is hidden or no longer exists', () => {
    const groupSpecies = { attributes: [ 'group', 'species' ], rows: [[ 'Birds', 'Sparrow' ]] };
    const groupStage = { attributes: [ 'group', 'stage' ], rows: [[ 'Birds', 'Adult' ]] };
    const groupRemoved = { attributes: [ 'group', 'removed' ], rows: [[ 'Birds', 'x' ]] };
    const featureType = getFeatureType({
      attributes: getAttributes(),
      settings: { hideAttributes: ['stage'], combinationLists: [ groupSpecies, groupStage, groupRemoved ] },
    });
    expect(EditFormFieldHelper.getCombinationLists('group', featureType)).toEqual([groupSpecies]);
    expect(EditFormFieldHelper.getCombinationLists('stage', featureType)).toEqual([]);
  });

  test('describes the combination lists a field gets its options from', () => {
    const appLayerNote = '. Where an application layer hides an attribute of the list, the list is not used.';
    const featureType = getFeatureType({
      attributes: getAttributes(),
      settings: {
        combinationLists: [
          { attributes: [ 'group', 'species' ], rows: [] },
          { attributes: [ 'group', 'stage' ], rows: [] },
        ],
      },
    });
    expect(EditFormFieldHelper.getCombinationListInfo('species', featureType)).toBe(`Options from combination list (group, species)${appLayerNote}`);
    expect(EditFormFieldHelper.getCombinationListInfo('group', featureType)).toBe(`Options from combination list (group, species; group, stage)${appLayerNote}`);
    expect(EditFormFieldHelper.getCombinationListInfo('remark', featureType)).toBeNull();
  });

});
