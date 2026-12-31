import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { FeatureInfoContentComponent } from './feature-info-content.component';
import { getFilterGroup, LoadingStateEnum } from '@tailormap-viewer/shared';
import { FeatureInfoColumnMetadataModel, FeatureInfoModel } from '../models';
import {
  AttributeFilterModel, AttributeType, FilterConditionEnum, FilterGroupModel, FilterTypeEnum, getAppLayerModel,
} from '@tailormap-viewer/api';
import { AttachmentService } from '../../../services';
import { of } from 'rxjs';
import { FeatureSelectionBookmarkService } from '../../../services/application-bookmark/feature-selection-bookmark.service';
import { provideMockStore } from '@ngrx/store/testing';
import { selectFeatureInfoMetadata } from '../state/feature-info.selectors';
import { selectActiveFilterGroups } from '../../../state';
import { SimpleAttributeFilterService } from '../../../filter/services/simple-attribute-filter.service';

const getFeatureInfo = (
  updated?: boolean,
  sortedAttributes?: FeatureInfoModel['sortedAttributes'],
): FeatureInfoModel => {
  return {
    __fid: '1',
    geometry: null,
    layer: getAppLayerModel(),
    sortedAttachmentsByAttribute: [],
    attachmentCount: 0,
    sortedAttributes: sortedAttributes ?? [
      { key: 'prop', attributeValue: 'test', label: 'Property' },
      { key: 'prop2', attributeValue: 'another test', label: 'Property 2' },
      { key: 'fid', attributeValue: updated ? '6' : '1', label: 'fid' },
    ],
  };
};

const getAttributeFilter = (overrides: Partial<AttributeFilterModel>): AttributeFilterModel => ({
  id: 'filter-1',
  type: FilterTypeEnum.ATTRIBUTE,
  caseSensitive: true,
  invertCondition: false,
  attribute: 'prop',
  attributeType: AttributeType.STRING,
  condition: FilterConditionEnum.STRING_EQUALS_KEY,
  value: ['test'],
  ...overrides,
});

const renderComponent = async (options?: {
  feature?: FeatureInfoModel;
  columnMetadata?: FeatureInfoColumnMetadataModel[];
  filterGroups?: FilterGroupModel[];
}) => {
  const mockAttachmentService = {
    getAttachmentUrl: () => '',
    getAttachmentTooltip: () => '',
  };
  const mockFeatureSelectionBookmarkService = { getFidSelectionUrl$: () => of(null) };
  const simpleAttributeFilterService = { setFilter: vi.fn(), removeFilterById: vi.fn() };
  await render(FeatureInfoContentComponent, {
    providers: [
      { provide: AttachmentService, useValue: mockAttachmentService },
      { provide: FeatureSelectionBookmarkService, useValue: mockFeatureSelectionBookmarkService },
      { provide: SimpleAttributeFilterService, useValue: simpleAttributeFilterService },
      provideMockStore({
        selectors: [
          { selector: selectFeatureInfoMetadata, value: { columnMetadata: options?.columnMetadata ?? [], attachmentMetadata: [] } },
          { selector: selectActiveFilterGroups, value: options?.filterGroups ?? [] },
        ],
      }),
    ],
    inputs: {
      selectedLayer: { id: '1', title: 'Layer1', loading: LoadingStateEnum.LOADED },
      currentFeature: options?.feature ?? getFeatureInfo(),
      isPrevButtonDisabled: false,
      isNextButtonDisabled: false,
      isEditPossible: true,
    },
  });
  return { simpleAttributeFilterService };
};

const numericFeature = getFeatureInfo(false, [{ key: 'id', attributeValue: 697, label: 'ID' }]);
const numericColumn: FeatureInfoColumnMetadataModel = { layerId: '1', name: 'id', type: AttributeType.INTEGER };
const numericFilter = (value: string) => getAttributeFilter({
  attribute: 'id',
  attributeType: AttributeType.INTEGER,
  condition: FilterConditionEnum.NUMBER_EQUALS_KEY,
  value: [value],
});

describe('FeatureInfoContentComponent', () => {

  test('should render', async () => {
    await renderComponent();
    expect((await screen.findByText(/fid/)).nextSibling?.textContent?.trim()).toEqual('1');
    expect((await screen.findByText(/Property 2/)).nextSibling?.textContent?.trim()).toEqual('another test');
  });

  test('removes its own filter on a numeric attribute', async () => {
    const { simpleAttributeFilterService } = await renderComponent({
      feature: numericFeature,
      columnMetadata: [numericColumn],
      filterGroups: [getFilterGroup([numericFilter('697')])],
    });
    const button = await screen.findByRole('button', { name: 'Remove filter for 697' });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(simpleAttributeFilterService.removeFilterById).toHaveBeenCalledWith('ATTRIBUTE_LIST', '1', 'filter-1');
  });

  test('disables the filter button, but keeps it focusable, when there is another filter on the attribute', async () => {
    const { simpleAttributeFilterService } = await renderComponent({
      feature: numericFeature,
      columnMetadata: [numericColumn],
      filterGroups: [getFilterGroup([numericFilter('698')])],
    });
    const button = await screen.findByRole('button', { name: 'There is another filter for id' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await userEvent.tab();
    expect(button).toHaveFocus();
    expect(await screen.findByText('There is another filter for id')).toBeInTheDocument();
    await userEvent.click(button);
    expect(simpleAttributeFilterService.setFilter).not.toHaveBeenCalled();
    expect(simpleAttributeFilterService.removeFilterById).not.toHaveBeenCalled();
  });

  test('creates a filter on a numeric attribute', async () => {
    const { simpleAttributeFilterService } = await renderComponent({
      feature: numericFeature,
      columnMetadata: [numericColumn],
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Filter on this 697' }));
    expect(simpleAttributeFilterService.setFilter).toHaveBeenCalledWith('ATTRIBUTE_LIST', '1', expect.objectContaining({
      attribute: 'id',
      attributeType: AttributeType.INTEGER,
      condition: FilterConditionEnum.NUMBER_EQUALS_KEY,
      value: ['697'],
    }));
  });

  test('removes its own filter on a boolean attribute', async () => {
    const { simpleAttributeFilterService } = await renderComponent({
      feature: getFeatureInfo(false, [{ key: 'active', attributeValue: true, label: 'Active' }]),
      columnMetadata: [{ layerId: '1', name: 'active', type: AttributeType.BOOLEAN }],
      filterGroups: [getFilterGroup([getAttributeFilter({
        attribute: 'active',
        attributeType: AttributeType.BOOLEAN,
        condition: FilterConditionEnum.BOOLEAN_TRUE_KEY,
        value: [''],
      })])],
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Remove filter for true' }));
    expect(simpleAttributeFilterService.removeFilterById).toHaveBeenCalledWith('ATTRIBUTE_LIST', '1', 'filter-1');
  });

  test('shows no filter button for an attribute without a value', async () => {
    await renderComponent({
      feature: getFeatureInfo(false, [
        { key: 'name', attributeValue: 'test', label: 'Name' },
        { key: 'description', attributeValue: null, label: 'Description' },
      ]),
    });
    expect(await screen.findByRole('button', { name: 'Filter on this test' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Filter on this null' })).not.toBeInTheDocument();
  });

});
