import { describe, test, expect } from 'vitest';
import { FormFieldControlTypeEnum } from '@tailormap-viewer/api';
import { FormModel, getAttributeDescriptor, getFeatureType } from '@tailormap-admin/admin-api';
import { FormWarningHelper } from './form-warning.helper';

const featureType = getFeatureType({
  attributes: [ 'name', 'hidden', 'readonly', 'app_hidden', 'app_readonly' ].map(name => getAttributeDescriptor({ id: name, name })),
  settings: {
    hideAttributes: ['hidden'],
    editableAttributes: [ 'name', 'hidden', 'app_hidden', 'app_readonly' ],
  },
});

const getForm = (fields: FormModel['fields']): FormModel => ({
  id: 1,
  name: 'form',
  featureSourceId: 1,
  featureTypeName: 'table1',
  options: { tabs: [] },
  fields,
});

const field = (name: string, overrides?: Partial<FormModel['fields'][number]>) => ({
  name, label: name, controlType: FormFieldControlTypeEnum.TEXT, ...overrides,
});

describe('FormWarningHelper', () => {

  test('returns no warnings without form or feature type', () => {
    expect(FormWarningHelper.hasWarnings(FormWarningHelper.getFieldWarnings(null, featureType))).toBe(false);
    expect(FormWarningHelper.hasWarnings(FormWarningHelper.getFieldWarnings(getForm([field('hidden')]), null))).toBe(false);
  });

  test('warns about hidden and removed attributes using catalog settings only', () => {
    const form = getForm([ field('name'), field('hidden'), field('removed'), field('readonly'), field('app_hidden') ]);
    expect(FormWarningHelper.getFieldWarnings(form, featureType)).toEqual({
      notShown: [ 'hidden', 'removed' ],
      readOnly: ['readonly'],
      requiredReadOnly: [],
      unusedCombinationLists: [],
    });
  });

  test('includes application layer settings', () => {
    const form = getForm([ field('name'), field('app_hidden'), field('app_readonly') ]);
    const warnings = FormWarningHelper.getFieldWarnings(form, featureType, {
      hideAttributes: ['app_hidden'],
      readOnlyAttributes: ['app_readonly'],
    });
    expect(warnings).toEqual({ notShown: ['app_hidden'], readOnly: ['app_readonly'], requiredReadOnly: [], unusedCombinationLists: [] });
  });

  test('does not warn about a read-only attribute when the form field is read-only too', () => {
    const form = getForm([field('readonly', { readOnly: true })]);
    expect(FormWarningHelper.hasWarnings(FormWarningHelper.getFieldWarnings(form, featureType))).toBe(false);
  });

  test('warns about required fields which cannot be edited', () => {
    const form = getForm([
      field('readonly', { required: true }),
      field('name', { required: true, readOnly: true }),
      field('app_readonly', { required: true }),
    ]);
    expect(FormWarningHelper.getFieldWarnings(form, featureType).requiredReadOnly).toEqual([ 'readonly', 'name' ]);
  });

  test('warns about combination lists with an attribute that is hidden or no longer exists', () => {
    const withLists = getFeatureType({
      ...featureType,
      settings: {
        ...featureType.settings,
        combinationLists: [
          { attributes: [ 'name', 'readonly' ], rows: [] },
          { attributes: [ 'name', 'hidden' ], rows: [] },
          { attributes: [ 'name', 'app_hidden', 'removed' ], rows: [] },
        ],
      },
    });
    const form = getForm([field('name')]);
    expect(FormWarningHelper.getFieldWarnings(form, withLists).unusedCombinationLists)
      .toEqual([ 'name, hidden (hidden)', 'name, app_hidden, removed (removed)' ]);
    expect(FormWarningHelper.getFieldWarnings(form, withLists, { hideAttributes: ['app_hidden'] }).unusedCombinationLists)
      .toEqual([ 'name, hidden (hidden)', 'name, app_hidden, removed (app_hidden, removed)' ]);
  });

});
