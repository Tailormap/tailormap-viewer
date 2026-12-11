import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AttributeListFilterComponent, FilterDialogData } from './attribute-list-filter.component';
import { SimpleAttributeFilterService } from '../../../filter/services/simple-attribute-filter.service';
import {
  AttributeType, UniqueValuesService, FilterTypeEnum, FilterConditionEnum, TAILORMAP_API_V1_SERVICE, TailormapApiV1MockService,
} from '@tailormap-viewer/api';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { ATTRIBUTE_LIST_DEFAULT_SOURCE } from '../models/attribute-list-default-source.const';
import { provideMockStore } from '@ngrx/store/testing';
import { selectAttributeListTabs, selectAttributeListVisible } from '../state/attribute-list.selectors';
import { AttributeListManagerService } from '../services/attribute-list-manager.service';
import { AttributeListCapabilitiesModel, DEFAULT_ATTRIBUTE_LIST_CAPABILITIES } from '../models/attribute-list-capabilities.model';

const renderWithCapabilities = async (capabilities: AttributeListCapabilitiesModel) => {
  const dialogData: FilterDialogData = {
    columnName: 'col',
    filter: null,
    layerId: '1',
    columnType: AttributeType.STRING,
    applicationId: '1',
    tabSourceId: 'test-source',
    capabilities,
  };
  const managerService = { getUniqueValues$: vi.fn(() => of({ values: [ 'a', 'b' ], filterApplied: false })) };
  await render(AttributeListFilterComponent, {
    providers: [
      { provide: MatDialogRef, useValue: { close: vi.fn() } },
      { provide: MAT_DIALOG_DATA, useValue: dialogData },
      { provide: SimpleAttributeFilterService, useValue: { setFilter: vi.fn(), removeFilter: vi.fn() } },
      { provide: AttributeListManagerService, useValue: managerService },
    ],
  });
  await userEvent.click(await screen.findByLabelText('Select condition'));
  return { managerService };
};

describe('AttributeListFilterComponent', () => {

  it('should create', async () => {
    const dialogRef = { close: vi.fn() };
    const dialogData: FilterDialogData = {
      columnName: 'col',
      filter: null,
      layerId: '1',
      columnType: AttributeType.STRING,
      applicationId: '1',
      tabSourceId: ATTRIBUTE_LIST_DEFAULT_SOURCE,
      capabilities: DEFAULT_ATTRIBUTE_LIST_CAPABILITIES,
    };
    const attributeFilterService = { setFilter: vi.fn(), removeFilter: vi.fn() };
    const uniqueValuesService = {
      getUniqueValues$: vi.fn(() => of({ values: [] })),
    };
    await render(AttributeListFilterComponent, {
      providers: [
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
        { provide: SimpleAttributeFilterService, useValue: attributeFilterService },
        { provide: UniqueValuesService, useValue: uniqueValuesService },
        provideMockStore({
          selectors: [
            { selector: selectAttributeListTabs, value: [] },
            { selector: selectAttributeListVisible, value: true },
          ],
        }),
        { provide: TAILORMAP_API_V1_SERVICE, useClass: TailormapApiV1MockService },
      ],
    });

    expect(await screen.findByText('Filter on col')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Select condition'));
    await userEvent.click(screen.getByText('Equals'));
    await userEvent.type(await screen.findByRole('textbox'), 'test');
    await new Promise((resolve) => setTimeout(resolve, 300));
    await userEvent.click(await screen.findByRole('button', { name: 'Set' }));
    expect(attributeFilterService.setFilter).toHaveBeenCalledWith('ATTRIBUTE_LIST', '1', {
      attribute: 'col',
      attributeType: AttributeType.STRING,
      caseSensitive: false,
      condition: 'EQUALS',
      invertCondition: false,
      type: FilterTypeEnum.ATTRIBUTE,
      value: ['test'],
    });
    expect(dialogRef.close).toHaveBeenCalled();
  });

  it('stores a case-sensitive filter when the source only filters case-sensitively', async () => {
    const attributeFilterService = { setFilter: vi.fn(), removeFilter: vi.fn() };
    const dialogData: FilterDialogData = {
      columnName: 'col',
      filter: null,
      layerId: '1',
      columnType: AttributeType.STRING,
      applicationId: '1',
      tabSourceId: 'test-source',
      capabilities: { ...DEFAULT_ATTRIBUTE_LIST_CAPABILITIES, caseInsensitiveFilter: false },
    };
    await render(AttributeListFilterComponent, {
      providers: [
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
        { provide: SimpleAttributeFilterService, useValue: attributeFilterService },
        { provide: AttributeListManagerService, useValue: { getUniqueValues$: vi.fn(() => of({ values: [] })) } },
      ],
    });
    const checkbox = screen.getByRole('checkbox', { name: 'Case sensitive' });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    await userEvent.click(screen.getByLabelText('Select condition'));
    await userEvent.click(screen.getByText('Equals'));
    await userEvent.type(await screen.findByRole('textbox'), 'test');
    await new Promise((resolve) => setTimeout(resolve, 300));
    await userEvent.click(await screen.findByRole('button', { name: 'Set' }));
    expect(attributeFilterService.setFilter).toHaveBeenCalledWith('ATTRIBUTE_LIST', '1', expect.objectContaining({
      condition: 'EQUALS',
      value: ['test'],
      caseSensitive: true,
    }));
  });

  it('stores an edited filter as case-sensitive when the source only filters case-sensitively', async () => {
    const attributeFilterService = { setFilter: vi.fn(), removeFilter: vi.fn() };
    const dialogData: FilterDialogData = {
      columnName: 'col',
      filter: {
        id: 'f1',
        type: FilterTypeEnum.ATTRIBUTE,
        attribute: 'col',
        attributeType: AttributeType.STRING,
        condition: FilterConditionEnum.STRING_EQUALS_KEY,
        value: ['test'],
        caseSensitive: false,
        invertCondition: false,
      },
      layerId: '1',
      columnType: AttributeType.STRING,
      applicationId: '1',
      tabSourceId: 'test-source',
      capabilities: { ...DEFAULT_ATTRIBUTE_LIST_CAPABILITIES, caseInsensitiveFilter: false },
    };
    await render(AttributeListFilterComponent, {
      providers: [
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
        { provide: SimpleAttributeFilterService, useValue: attributeFilterService },
        { provide: AttributeListManagerService, useValue: { getUniqueValues$: vi.fn(() => of({ values: [] })) } },
      ],
    });
    expect(screen.getByRole('checkbox', { name: 'Case sensitive' })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Set' }));
    expect(attributeFilterService.setFilter).toHaveBeenCalledWith('ATTRIBUTE_LIST', '1', expect.objectContaining({
      condition: FilterConditionEnum.STRING_EQUALS_KEY,
      caseSensitive: true,
    }));
  });

  it('offers choose values when the source has unique values', async () => {
    await renderWithCapabilities(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
    expect(await screen.findByRole('option', { name: 'Choose values' })).toBeInTheDocument();
  });

  it('does not offer choose values when the source has no unique values', async () => {
    const { managerService } = await renderWithCapabilities({ ...DEFAULT_ATTRIBUTE_LIST_CAPABILITIES, uniqueValues: false });
    expect(await screen.findByRole('option', { name: 'Equals' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Choose values' })).not.toBeInTheDocument();
    expect(managerService.getUniqueValues$).not.toHaveBeenCalled();
  });

});
