import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { SpatialFilterFormComponent } from './spatial-filter-form.component';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { selectIn3dView } from '../../../map/state/map.selectors';
import {
  hasSelectedLayersAndGeometry, selectSelectedFilterGroup, selectSelectedFilterGroupError, selectSelectedFilterGroupId,
  selectSelectedLayers,
  selectSelectedLayersCount, selectSelectedSpatialFilterFeatureId, selectSpatialFilterHasExceededMaxFeatures,
} from '../state/filter-component.selectors';
import { RemoveFilterService } from '../services/remove-filter.service';
import { FilterTypeEnum, SpatialFilterModel } from '@tailormap-viewer/api';
import userEvent from '@testing-library/user-event';
import { TestBed } from '@angular/core/testing';
import { FilterGroupModel } from '@tailormap-viewer/api';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { closeForm } from '../state/filter-component.actions';
import { of } from 'rxjs';
import { SpatialFilterReferenceLayerService } from '../../../filter/services/spatial-filter-reference-layer.service';
import { createMapServiceMockWithDrawingTools } from '../../../test-helpers/map-service.mock';
import { DataSourceLayerModel } from '../../../models';
import { DataSourceManagerService } from '../../../services';

const setup = async (conf: {
  layers?: DataSourceLayerModel[];
  selectedLayers?: boolean;
  selectedLayersAndGeometry?: boolean;
  selectedFilterGroup?: FilterGroupModel<SpatialFilterModel>;
  exceededMax?: boolean;
}) => {
  const store = provideMockStore({
    initialState: {},
    selectors: [
      { selector: selectSelectedLayers, value: conf.selectedLayers ? ['1'] : [] },
      { selector: selectSelectedLayersCount, value: conf.selectedLayers ? 1 : 0 },
      { selector: hasSelectedLayersAndGeometry, value: conf.selectedLayersAndGeometry || false },
      { selector: selectSelectedFilterGroup, value: conf.selectedFilterGroup || null },
      { selector: selectSelectedFilterGroupId, value: conf.selectedFilterGroup?.id || null },
      { selector: selectSelectedFilterGroupError, value: conf.selectedFilterGroup?.error || undefined },
      { selector: selectSelectedSpatialFilterFeatureId, value: null },
      { selector: selectSpatialFilterHasExceededMaxFeatures, value: conf.exceededMax ?? false },
      { selector: selectIn3dView, value: false },
    ],
  });
  const mapServiceMock = createMapServiceMockWithDrawingTools();
  const removeFilterServiceMock = { removeFilter$: vi.fn(() => of(true)) };
  const dataSourceManagerService = {
    filterableLayers$: of(conf.layers || []),
    layersWithAttributes$: of(conf.layers || []),
  };
  const { container } = await render(SpatialFilterFormComponent, {
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    providers: [
      store,
      mapServiceMock.provider,
      { provide: RemoveFilterService, useValue: removeFilterServiceMock },
      { provide: SpatialFilterReferenceLayerService, useValue: { isLoadingGeometryForGroup$: () => of(false) } },
      { provide: DataSourceManagerService, useValue: dataSourceManagerService },
    ],
  });
  const injectedStore = TestBed.inject(MockStore);
  injectedStore.dispatch = vi.fn();
  return {
    dispatch: injectedStore.dispatch,
    removeFilter$: removeFilterServiceMock.removeFilter$,
    container,
  };
};

const layers: DataSourceLayerModel[] = [
  { id: '1', title: 'Layer 1', layerName: 'layer_1', filterable: true, hasAttributes: true },
  { id: '2', title: 'Layer 2', layerName: 'layer_2', filterable: true, hasAttributes: true },
];

const getSpatialFilterGroup = (
  groupOverrides?: Partial<FilterGroupModel<SpatialFilterModel>>,
  filterOverrides?: Partial<SpatialFilterModel>,
): FilterGroupModel<SpatialFilterModel> => ({
  id: 'group1',
  type: FilterTypeEnum.SPATIAL,
  layerIds: [],
  source: 'FILTERFORM',
  operator: 'AND',
  filters: [{
    id: 'filter1',
    type: FilterTypeEnum.SPATIAL,
    geometryColumns: [{ layerId: '1', column: ['geom'] }],
    geometries: [{ id: '1', geometry: 'POINT(0 0)' }],
    baseLayerId: '1',
    projectionCode: 'EPSG:4326',
    ...filterOverrides,
  }],
  ...groupOverrides,
});

describe('SpatialFilterFormComponent', () => {

  test('should render', async () => {
    await setup({});
    expect(await screen.findByText('Add spatial filter'));
    expect(await screen.findByText('No layers available to filter on'));
  });

  test('should close the form with the cancel button without layers', async () => {
    const { dispatch } = await setup({});
    await userEvent.click(await screen.findByText('Cancel'));
    expect(dispatch).toHaveBeenCalledWith(closeForm());
  });

  test('should show layer selector', async () => {
    const { container, dispatch } = await setup({
      layers,
    });
    expect(container.querySelector('tm-spatial-filter-form-select-layers')).toBeInTheDocument();
    expect(await screen.findByText('Cancel')).toBeInTheDocument();
    await userEvent.click(await screen.findByText('Cancel'));
    expect(dispatch).toHaveBeenCalledWith(closeForm());
  });

  test('should show geometry drawing buttons', async () => {
    await setup({
      layers,
      selectedLayers: true,
    });
    expect(await screen.findByText('Draw filter geometry')).toBeInTheDocument();
  });

  test('should show buffer field', async () => {
    await setup({
      layers,
      selectedLayers: true,
      selectedLayersAndGeometry: true,
    });
    expect(await screen.findByText('Optionally you can buffer the geometry')).toBeInTheDocument();
  });

  test('should save/remove buttons', async () => {
    const group = getSpatialFilterGroup();
    const { dispatch, removeFilter$ } = await setup({
      layers,
      selectedFilterGroup: group,
    });
    expect(await screen.findByText('Save')).toBeInTheDocument();
    expect(await screen.findByText('Delete')).toBeInTheDocument();
    await userEvent.click(await screen.findByText('Save'));
    expect(dispatch).toHaveBeenCalledWith(closeForm());
    await userEvent.click(await screen.findByText('Delete'));
    expect(removeFilter$).toHaveBeenCalledWith(group.id);
  });

  test('shows an error message for a filter group', async () => {
    const group = getSpatialFilterGroup({ error: 'This group has some error' });
    await setup({
      layers,
      selectedFilterGroup: group,
    });
    expect(await screen.findByText('This group has some error')).toBeInTheDocument();
  });

  test('shows an error message when the group exceeded max features', async () => {
    const group = getSpatialFilterGroup();
    await setup({
      layers,
      selectedFilterGroup: group,
      exceededMax: true,
    });
    // eslint-disable-next-line max-len
    expect(await screen.findByText('There are more than 250 objects available in the Layer 1 layer. The maximum is 250. Apply filters to narrow down the selection.')).toBeInTheDocument();
    expect(await screen.findByLabelText('Save filter')).toBeInTheDocument();
    expect(await screen.findByLabelText('Save filter')).toBeDisabled();
  });

});
