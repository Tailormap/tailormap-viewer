import { describe, test, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/angular';
import { EditFormComponent } from './edit-form.component';
import {
  AttributeType, FormFieldControlTypeEnum, getFeatureModel, getLayerDetailsModel, TAILORMAP_SECURITY_API_V1_SERVICE, UniqueValuesService,
} from '@tailormap-viewer/api';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { AuthenticatedUserTestHelper } from '../../../test-helpers/authenticated-user-test.helper';
import { provideLuxonDateAdapter } from '@angular/material-luxon-adapter';
import { provideMockStore } from '@ngrx/store/testing';
import { groupLists, surveyorEmailList } from '../helpers/combination-list.mock';

describe('EditFormComponent', () => {

  test('should render', async () => {
    const featureAttributeChanged = vi.fn();
    await render(EditFormComponent, {
      providers: [
        {
          provide: TAILORMAP_SECURITY_API_V1_SERVICE,
          useValue: {
            getUserDetails$: vi.fn(() => of({})),
          },
        },
      ],
      inputs: { input: {
        feature: {
          feature: { ...getFeatureModel(), layerId: 'layer-1' },
          columnMetadata: [
            { name: 'prop', alias: 'Property', type: AttributeType.STRING, layerId: 'layer-1' },
            { name: 'prop2', alias: 'Property 2', type: AttributeType.STRING, layerId: 'layer-1' },
            { name: 'fid', alias: 'fid', type: AttributeType.STRING, layerId: 'layer-1' },
          ],
        },
        details: getLayerDetailsModel({
          editable: true,
          attributes: [
            { id: 1, type: AttributeType.STRING, name: 'prop', editable: true, nullable: null },
            { id: 2, type: AttributeType.STRING, name: 'prop2', editable: true, nullable: null },
          ],
        }),
      } },
      on: { featureAttributeChanged: featureAttributeChanged },
    });
    expect(await screen.findByText('Property')).toBeInTheDocument();
    expect(await screen.findByText('Property 2')).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText('Property'), '123');
    await vi.waitFor(() => expect(featureAttributeChanged).toHaveBeenCalledWith({ attribute: 'prop', value: '123', invalid: false }));
  });

  test('should render form', async () => {
    const featureAttributeChanged = vi.fn();
    await render(EditFormComponent, {
      providers: [
        AuthenticatedUserTestHelper.provideAuthenticatedUserService(true, ['editors'], 'editor'),
      ],
      inputs: { input: {
          feature: {
            feature: { ...getFeatureModel(), layerId: 'layer-1' },
            columnMetadata: [
              { name: 'prop', alias: 'Property', type: AttributeType.STRING, layerId: 'layer-1' },
              { name: 'prop2', alias: 'Property 2', type: AttributeType.STRING, layerId: 'layer-1' },
              { name: 'fid', alias: 'fid', type: AttributeType.STRING, layerId: 'layer-1' },
            ],
          },
          details: getLayerDetailsModel({
            editable: true,
            attributes: [
              { id: 1, type: AttributeType.STRING, name: 'prop', editable: true, nullable: null },
              { id: 2, type: AttributeType.STRING, name: 'prop2', editable: true, nullable: null },
            ],
            form: {
              options: {
                tabs: [],
              },
              fields: [
                { name: 'prop', controlType: FormFieldControlTypeEnum.TEXT, label: 'Property', required: true },
                { name: 'prop2', controlType: FormFieldControlTypeEnum.TEXT, label: 'Property alias', required: true, autoFillUser: true },
              ],
            },
          }),
        } },
      on: { featureAttributeChanged: featureAttributeChanged },
    });
    expect(await screen.findByText('Property')).toBeInTheDocument();
    expect(await screen.findByText('Property alias')).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText('Property'), '123');
    await vi.waitFor(() => expect(featureAttributeChanged).toHaveBeenCalledWith(
      { attribute: 'prop', value: '123', invalid: false },
    ));
    expect(await screen.getByPlaceholderText('Property alias')).toHaveValue("editor");
  });

  test('should render a datetime input for a timestamp attribute', async () => {
    const featureAttributeChanged = vi.fn();
    const feature = getFeatureModel();
    await render(EditFormComponent, {
      providers: [
        AuthenticatedUserTestHelper.provideAuthenticatedUserService(true, ['editors'], 'editor'),
        provideLuxonDateAdapter(),
      ],
      inputs: { input: {
          feature: {
            feature: { ...feature, layerId: 'layer-1', attributes: { ...feature.attributes, ts: '2026-10-21T10:30:00.000Z' } },
            columnMetadata: [{ name: 'ts', alias: 'Timestamp', type: AttributeType.TIMESTAMP, layerId: 'layer-1' }],
          },
          details: getLayerDetailsModel({
            editable: true,
            attributes: [{ id: 1, type: AttributeType.TIMESTAMP, name: 'ts', editable: true, nullable: null }],
          }),
        } },
      on: { featureAttributeChanged: featureAttributeChanged },
    });
    const input = await screen.findByLabelText('Timestamp');
    expect(input).toHaveValue('2026-10-21T10:30');
    // userEvent.type() can't type in a datetime-local input, so set the value as the browser picker would
    fireEvent.input(input, { target: { value: '2026-10-21T14:15' } });
    await vi.waitFor(() => expect(featureAttributeChanged).toHaveBeenCalledWith(
      { attribute: 'ts', value: '2026-10-21T14:15:00.000+00:00', invalid: false },
    ));
  });

  test('shows the error of a required timestamp attribute immediately', async () => {
    const feature = getFeatureModel();
    await render(EditFormComponent, {
      providers: [
        AuthenticatedUserTestHelper.provideAuthenticatedUserService(true, ['editors'], 'editor'),
        provideLuxonDateAdapter(),
      ],
      inputs: { input: {
          feature: {
            feature: { ...feature, layerId: 'layer-1', attributes: { ...feature.attributes, ts: null } },
            columnMetadata: [{ name: 'ts', alias: 'Timestamp', type: AttributeType.TIMESTAMP, layerId: 'layer-1' }],
          },
          details: getLayerDetailsModel({
            editable: true,
            attributes: [{ id: 1, type: AttributeType.TIMESTAMP, name: 'ts', editable: true, nullable: false }],
          }),
        } },
    });
    const input = await screen.findByLabelText(/Timestamp/);
    expect(input).toBeRequired();
    expect(input.closest('mat-form-field')).toHaveClass('mat-form-field-invalid');
  });
});

describe('EditFormComponent with combination lists', () => {

  const attributeNames = [ 'group', 'species', 'behaviour', 'stage', 'material', 'surveyor', 'email', 'remark' ];

  const setup = async (
    values: Record<string, string | null>,
    options?: { required?: string[]; readOnly?: string[] },
  ) => {
    const featureAttributeChanged = vi.fn();
    const feature = getFeatureModel();
    const attributes = Object.fromEntries(attributeNames.map(name => [ name, values[name] ?? null ]));
    const { fixture } = await render(EditFormComponent, {
      providers: [
        AuthenticatedUserTestHelper.provideAuthenticatedUserService(true, ['editors'], 'editor'),
        { provide: UniqueValuesService, useValue: { getUniqueValues$: vi.fn(), createKey: vi.fn() } },
        provideMockStore(),
      ],
      inputs: { input: {
        feature: {
          feature: { ...feature, layerId: 'layer-1', attributes },
          columnMetadata: [],
        },
        details: getLayerDetailsModel({
          editable: true,
          attributes: attributeNames.map((name, index) => ({
            id: index,
            type: AttributeType.STRING,
            name,
            editable: !(options?.readOnly || []).includes(name),
            nullable: !(options?.required || []).includes(name),
          })),
          combinationLists: [ ...groupLists, surveyorEmailList ],
        }),
      } },
      on: { featureAttributeChanged },
    });
    const form = fixture.componentInstance.form;
    return { featureAttributeChanged, form, fixture };
  };

  const getSelect = (name: string) => screen.getByRole('combobox', { name: new RegExp(`^${name}`) });

  const choose = async (name: string, option: string) => {
    await userEvent.click(getSelect(name));
    await userEvent.click(await screen.findByRole('option', { name: option }));
  };

  const getOptionNames = async (name: string) => {
    await userEvent.click(getSelect(name));
    const options = await screen.findAllByRole('option');
    const names = options.map(o => o.textContent?.trim());
    await userEvent.keyboard('{Escape}');
    return names;
  };

  test('clears the fields which no longer fit and disables a field without options', async () => {
    const { featureAttributeChanged, form } = await setup({ group: 'Birds', species: 'Blackbird', behaviour: 'Dead', stage: 'Egg' });
    await choose('group', 'Mammals');
    expect(form.getRawValue()).toEqual(expect.objectContaining({ group: 'Mammals', species: null, behaviour: 'Dead', stage: null }));
    expect(await screen.findByText('Cleared because they do not fit group: species, stage')).toBeInTheDocument();
    await vi.waitFor(() => expect(featureAttributeChanged).toHaveBeenCalledWith(expect.objectContaining({ attribute: 'species', value: null })));
    expect(form.get('stage')?.disabled).toBe(true);
    expect(await getOptionNames('species')).toEqual([ 'None', 'Badger', 'Hedgehog' ]);
  });

  test('a required field without options does not make the form invalid', async () => {
    const { form } = await setup({ surveyor: 'One', email: 'one@example.com' }, { required: [ 'group', 'stage' ] });
    expect(form.valid).toBe(false);
    await choose('group', 'Mammals');
    expect(form.get('stage')?.disabled).toBe(true);
    expect(form.valid).toBe(true);
  });

  test('a filled field after an empty field does not limit the options of the empty field', async () => {
    await setup({ species: 'Badger' });
    expect(await getOptionNames('group')).toEqual([ 'None', 'Birds', 'Mammals', 'Survey' ]);
  });

  test('clearing a field changes nothing else', async () => {
    const { form } = await setup({ group: 'Birds', species: 'Blackbird' });
    await choose('group', 'None');
    expect(form.getRawValue()).toEqual(expect.objectContaining({ group: null, species: 'Blackbird' }));
    expect(screen.queryByText(/Cleared because/)).not.toBeInTheDocument();
  });

  test('fills a required field with one option', async () => {
    const { form } = await setup({}, { required: ['email'] });
    await choose('surveyor', 'One');
    expect(form.getRawValue().email).toBe('one@example.com');
  });

  test('shows an auto-filled value which was not one of the options before', async () => {
    const { form } = await setup({}, { required: ['email'] });
    await choose('surveyor', 'Four');
    await choose('email', 'survey@example.com');
    await choose('surveyor', 'One');
    expect(form.getRawValue().email).toBe('one@example.com');
    expect(getSelect('email')).toHaveTextContent('one@example.com');
  });

  test('does not mention a cleared field which is filled again', async () => {
    await setup({}, { required: ['email'] });
    await choose('surveyor', 'Four');
    await choose('email', 'survey@example.com');
    await choose('surveyor', 'One');
    expect(screen.queryByText(/Cleared because/)).not.toBeInTheDocument();
  });

  test('does not fill a required field with more than one option', async () => {
    const { form } = await setup({}, { required: ['email'] });
    await choose('surveyor', 'Four');
    expect(form.getRawValue().email).toBeNull();
  });

  test('does not fill a field which is not required', async () => {
    const { form } = await setup({});
    await choose('surveyor', 'One');
    expect(form.getRawValue().email).toBeNull();
  });

  test('a filled field can be cleared again', async () => {
    const { form } = await setup({}, { required: ['email'] });
    await choose('surveyor', 'One');
    await choose('email', 'None');
    expect(form.getRawValue().email).toBeNull();
    expect(form.valid).toBe(false);
  });

  test('does not clear a read-only field', async () => {
    const { form } = await setup({ group: 'Birds', species: 'Blackbird' }, { readOnly: ['species'] });
    await choose('group', 'Mammals');
    expect(form.getRawValue()).toEqual(expect.objectContaining({ group: 'Mammals', species: 'Blackbird' }));
  });

  test('opening a feature with values which do not fit clears and fills nothing', async () => {
    const { form, featureAttributeChanged, fixture } = await setup({ group: 'Birds', species: 'Badger', surveyor: 'One' }, { required: ['email'] });
    expect(form.getRawValue()).toEqual(expect.objectContaining({ group: 'Birds', species: 'Badger', email: null }));
    // mat-select updates the selected option asynchronously after the options change
    await fixture.whenStable();
    fixture.detectChanges();
    expect(getSelect('species')).toHaveTextContent('Badger');
    expect(featureAttributeChanged).not.toHaveBeenCalled();
  });

});
