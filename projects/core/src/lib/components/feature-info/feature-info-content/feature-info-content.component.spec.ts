import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { FeatureInfoContentComponent } from './feature-info-content.component';
import { LoadingStateEnum } from '@tailormap-viewer/shared';
import { FeatureInfoModel } from '../models';
import { getAppLayerModel } from '@tailormap-viewer/api';
import { AttachmentService } from '../../../services';
import { of } from 'rxjs';
import { FeatureSelectionBookmarkService } from '../../../services/application-bookmark/feature-selection-bookmark.service';
import { OgcApiFeaturesLayerMetadataService } from '../../../services/ogc-api-features-layer-metadata.service';
import { provideMockStore } from '@ngrx/store/testing';
import { selectFeatureInfoMetadata } from '../state/feature-info.selectors';
import { selectActiveFilterGroups, selectAllFilterGroupsForLayerId, selectAllFiltersForAttribute } from '../../../state';
import { SimpleAttributeFilterService } from '../../../filter/services/simple-attribute-filter.service';

const getFeatureInfo = (updated?: boolean): FeatureInfoModel => {
  return {
    __fid: '1',
    geometry: null,
    layer: getAppLayerModel(),
    sortedAttachmentsByAttribute: [],
    attachmentCount: 0,
    sortedAttributes: [
      { key: 'prop', attributeValue: 'test', label: 'Property' },
      { key: 'prop2', attributeValue: 'another test', label: 'Property 2' },
      { key: 'fid', attributeValue: updated ? '6' : '1', label: 'fid' },
    ],
  };
};

const setup = async (currentFeature: FeatureInfoModel = getFeatureInfo(), filterableAttributes?: string[]) => {
  const mockAttachmentService = {
    getAttachmentUrl: () => '',
    getAttachmentTooltip: () => '',
  };
  const mockFeatureSelectionBookmarkService = { getFidSelectionUrl$: () => of(null) };
  const mockSimpleAttributeFilterService = { setFilter: vi.fn(), removeFilterById: vi.fn() };
  const metadata = filterableAttributes ? { capabilities: { filterableAttributes } } : null;
  return render(FeatureInfoContentComponent, {
    providers: [
      { provide: OgcApiFeaturesLayerMetadataService, useValue: { getLayerMetadata$: () => of(metadata) } },
      { provide: AttachmentService, useValue: mockAttachmentService },
      { provide: FeatureSelectionBookmarkService, useValue: mockFeatureSelectionBookmarkService },
      { provide: SimpleAttributeFilterService, useValue: mockSimpleAttributeFilterService },
      provideMockStore({
        selectors: [
          { selector: selectFeatureInfoMetadata, value: { columnMetadata: [], attachmentMetadata: [] } },
          { selector: selectAllFilterGroupsForLayerId('1'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'prop'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'prop2'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'fid'), value: [] },
          { selector: selectActiveFilterGroups, value: [] },
        ],
      }),
    ],
    inputs: {
      selectedLayer: { id: '1', title: 'Layer1', loading: LoadingStateEnum.LOADED },
      currentFeature,
      isPrevButtonDisabled: false,
      isNextButtonDisabled: false,
      isEditPossible: true,
    },
  });
};

describe('FeatureInfoContentComponent', () => {

  test('should render', async () => {
    await setup();
    expect((await screen.findByText(/fid/)).nextSibling?.textContent?.trim()).toEqual('1');
    expect((await screen.findByText(/Property 2/)).nextSibling?.textContent?.trim()).toEqual('another test');
  });

  test('offers to share a feature of a layer of the Tailormap API', async () => {
    const { container } = await setup();
    expect(container.querySelector('.share-feature-button')).toBeInTheDocument();
  });

  test('offers to filter on all attributes of a layer of the Tailormap API', async () => {
    const { container } = await setup();
    expect(container.querySelectorAll('.filter-button')).toHaveLength(3);
  });

  test('only offers to filter on the attributes an OGC API - Features service can filter', async () => {
    const { container } = await setup(getFeatureInfo(), ['prop2']);
    const buttons = container.querySelectorAll('.filter-button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute('name', 'Filter on this another test');
  });

  test('does not offer to share a feature of a layer with an OGC API - Features source', async () => {
    const layer = getAppLayerModel({ ogcApiFeatures: { url: 'https://example.com/ogc/v1', collectionId: 'c' } });
    const { container } = await setup({ ...getFeatureInfo(), layer });
    expect(await screen.findByText(/Property 2/)).toBeInTheDocument();
    expect(container.querySelector('.share-feature-button')).not.toBeInTheDocument();
  });

});
