import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { provideMockStore } from '@ngrx/store/testing';
import { AttributeType, ChoiceListSourceEnum, FormFieldControlTypeEnum, UniqueValuesService } from '@tailormap-viewer/api';
import { SelectFieldComponent } from './select-field.component';
import { ViewerEditFormFieldModel } from '../../models/viewer-edit-form-field.model';
import { selectViewerId } from '../../../../state/core.selectors';

const getItem = (overrides?: Partial<ViewerEditFormFieldModel>): ViewerEditFormFieldModel => ({
  name: 'soort',
  label: 'Soort',
  controlType: FormFieldControlTypeEnum.SELECT,
  attributeType: AttributeType.STRING,
  value: 'merel',
  choiceList: { source: ChoiceListSourceEnum.LIST, values: [{ value: 'mus', label: 'Mus' }] },
  ...overrides,
});

const setup = async (item: ViewerEditFormFieldModel, uniqueValues: string[] = [], combinationOptions: string[] | null = null) => {
  const getUniqueValues$ = vi.fn(() => of({ values: uniqueValues, filterApplied: false }));
  const changed = vi.fn();
  const { fixture } = await render(SelectFieldComponent, {
    inputs: { item, layerId: '1', combinationOptions },
    on: { changed },
    providers: [
      provideMockStore({ selectors: [{ selector: selectViewerId, value: 'app/default' }] }),
      { provide: UniqueValuesService, useValue: { getUniqueValues$, createKey: vi.fn() } },
    ],
  });
  fixture.detectChanges();
  await fixture.whenStable();
  return { getUniqueValues$, fixture, changed };
};

const getCombinationItem = (overrides?: Partial<ViewerEditFormFieldModel>) => getItem({ choiceList: undefined, inCombinationList: true, ...overrides });

describe('SelectFieldComponent', () => {

  test('shows the values from the list with their labels', async () => {
    const { getUniqueValues$ } = await setup(getItem({
      value: 'mus',
      choiceList: { source: ChoiceListSourceEnum.LIST, values: [{ value: 'mus', label: 'Mus' }, { value: 'vink' }] },
    }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('option', { name: 'Mus' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'vink' })).toBeInTheDocument();
    expect(getUniqueValues$).not.toHaveBeenCalled();
  });

  test('shows a text input when free input is allowed', async () => {
    await setup(getItem({ choiceList: { source: ChoiceListSourceEnum.LIST, values: [{ value: 'mus' }], allowFreeInput: true } }));
    expect(screen.getByRole('combobox')).toHaveAttribute('type', 'text');
  });

  test('shows a current value that is not one of the choices', async () => {
    await setup(getItem());
    expect(screen.getByRole('combobox')).toHaveTextContent('merel');
    await userEvent.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('option', { name: 'merel' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Mus' })).toBeInTheDocument();
  });

  test('shows a current value when there are no choices', async () => {
    await setup(getItem({ choiceList: undefined }));
    expect(screen.getByRole('combobox')).toHaveTextContent('merel');
  });

  test('does not add the current value twice when it is one of the choices', async () => {
    await setup(getItem({ value: 'mus' }));
    expect(screen.getByRole('combobox')).toHaveTextContent('Mus');
    await userEvent.click(screen.getByRole('combobox'));
    expect(await screen.findAllByRole('option')).toHaveLength(1);
  });

  test('loads the unique values and keeps the current value when it is not one of them', async () => {
    const { getUniqueValues$ } = await setup(
      getItem({ choiceList: { source: ChoiceListSourceEnum.UNIQUE_VALUES, values: [{ value: 'ignored' }] } }),
      [ 'mus', 'vink' ],
    );
    expect(screen.getByRole('combobox')).toHaveTextContent('merel');
    await userEvent.click(screen.getByRole('combobox'));
    expect(getUniqueValues$).toHaveBeenCalledWith({ attribute: 'soort', layerId: '1', applicationId: 'app/default' });
    expect(await screen.findByRole('option', { name: 'vink' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'merel' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'ignored' })).not.toBeInTheDocument();
  });

  describe('with combination options', () => {

    test('shows the combination options and an empty option', async () => {
      await setup(getCombinationItem({ value: 'Blackbird' }), [], [ 'House sparrow', 'Blackbird' ]);
      expect(screen.getByRole('combobox')).toHaveTextContent('Blackbird');
      await userEvent.click(screen.getByRole('combobox'));
      const options = await screen.findAllByRole('option');
      expect(options.map(o => o.textContent?.trim())).toEqual([ 'None', 'House sparrow', 'Blackbird' ]);
    });

    test('shows the new options when the input changes', async () => {
      const { fixture } = await setup(getCombinationItem({ value: undefined }), [], [ 'House sparrow', 'Blackbird' ]);
      fixture.componentRef.setInput('combinationOptions', [ 'Badger', 'Hedgehog' ]);
      fixture.detectChanges();
      await userEvent.click(screen.getByRole('combobox'));
      const options = await screen.findAllByRole('option');
      expect(options.map(o => o.textContent?.trim())).toEqual([ 'None', 'Badger', 'Hedgehog' ]);
    });

    test('keeps showing a current value which is not one of the options', async () => {
      await setup(getCombinationItem({ value: 'Badger' }), [], [ 'House sparrow', 'Blackbird' ]);
      expect(screen.getByRole('combobox')).toHaveTextContent('Badger');
      await userEvent.click(screen.getByRole('combobox'));
      expect(await screen.findByRole('option', { name: 'Badger' })).toBeInTheDocument();
    });

    test('parses the options to the attribute type', async () => {
      const { changed } = await setup(getCombinationItem({ value: 1, attributeType: AttributeType.INTEGER }), [], [ '1', '3' ]);
      await userEvent.click(screen.getByRole('combobox'));
      await userEvent.click(await screen.findByRole('option', { name: '3' }));
      expect(changed).toHaveBeenCalledWith(3);
    });

    test('choosing the empty option clears the value', async () => {
      const { changed } = await setup(getCombinationItem({ value: 'Blackbird' }), [], [ 'House sparrow', 'Blackbird' ]);
      await userEvent.click(screen.getByRole('combobox'));
      await userEvent.click(await screen.findByRole('option', { name: 'None' }));
      expect(changed).toHaveBeenCalledWith(null);
      expect(screen.getByRole('combobox')).not.toHaveTextContent('Blackbird');
    });

    test('accepts a value set from outside which is not one of the options yet', async () => {
      const { fixture, changed } = await setup(getCombinationItem({ value: 'Blackbird' }), [], [ 'House sparrow', 'Blackbird' ]);
      fixture.componentInstance.writeValue('Badger');
      fixture.detectChanges();
      expect(changed).toHaveBeenCalledWith('Badger');
      expect(screen.getByRole('combobox')).toHaveTextContent('Badger');
    });

  });

});
