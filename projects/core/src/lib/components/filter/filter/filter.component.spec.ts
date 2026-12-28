import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { TestBed } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { BehaviorSubject, of } from 'rxjs';
import { FilterGroupModel, FilterTypeEnum } from '@tailormap-viewer/api';
import { ConfirmDialogService } from '@tailormap-viewer/shared';
import { FilterComponent } from './filter.component';
import { MenubarService } from '../../menubar';
import { selectSpatialFormVisible } from '../state/filter-component.selectors';
import { createFilter } from '../state/filter-component.actions';
import { selectAllFilterGroupsInConfig, selectVerifiedCurrentFilterGroups } from '../../../state/filter-state/filter.selectors';
import { resetAttributeFilters } from '../../../state/filter-state/filter.actions';
import { DataSourceApiServiceModel, DataSourceLayerModel } from '../../../models';
import { DataSourceManagerService } from '../../../services';
import { SpatialFilterFormComponent } from '../spatial-filter-form/spatial-filter-form.component';
import { FilterListComponent } from '../filter-list/filter-list.component';

const NO_LAYERS = 'No visible layers available to filter on';

const getLayer = (overrides?: Partial<DataSourceLayerModel>): DataSourceLayerModel => ({
  id: '1', title: 'Layer 1', layerName: 'layer_1', filterable: true, hasAttributes: true, ...overrides,
});

const getFilterGroup = (source: FilterGroupModel['source'], disabled?: boolean): FilterGroupModel => ({
  id: 'group1',
  source,
  type: FilterTypeEnum.ATTRIBUTE,
  operator: 'AND',
  disabled,
  layerIds: ['1'],
  filters: [],
});

const setup = async (conf: {
  visible?: boolean;
  layers?: DataSourceLayerModel[];
  filterGroups?: FilterGroupModel[];
  spatialFormVisible?: boolean;
} = {}) => {
  const menubarServiceMock = {
    isComponentVisible$: vi.fn(() => of(conf.visible ?? true)),
    registerComponent: vi.fn(),
    deregisterComponent: vi.fn(),
    setMobilePanelHeight: vi.fn(),
  };
  const confirm$ = vi.fn(() => of(true));
  const layers$ = new BehaviorSubject<DataSourceLayerModel[]>(conf.layers ?? []);
  const { fixture } = await render(FilterComponent, {
    providers: [
      { provide: MenubarService, useValue: menubarServiceMock },
      { provide: ConfirmDialogService, useValue: { confirm$ } },
      provideMockStore({
        selectors: [
          { selector: selectSpatialFormVisible, value: conf.spatialFormVisible ?? false },
          { selector: selectAllFilterGroupsInConfig, value: [getFilterGroup('PRESET')] },
          { selector: selectVerifiedCurrentFilterGroups, value: conf.filterGroups ?? [] },
        ],
      }),
    ],
    configureTestBed: testBed => {
      testBed.overrideComponent(FilterComponent, {
        remove: { imports: [ SpatialFilterFormComponent, FilterListComponent ] },
        add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
      });
      testBed.inject(DataSourceManagerService)
        .addSource({ id: 'test', availableLayers$: layers$, dataLoader: {} as DataSourceApiServiceModel });
    },
  });
  const dispatch = vi.spyOn(TestBed.inject(MockStore), 'dispatch');
  return { fixture, layers$, dispatch, confirm$ };
};

const getSpatialFilterButton = () => screen.getByRole('button', { name: 'Create new spatial filter' });
const getResetButton = () => screen.getByRole('button', { name: 'Reset filters' });

describe('FilterComponent', () => {

  test('should not render if not visible', async () => {
    await setup({ visible: false, layers: [getLayer()] });
    expect(screen.queryByText('Spatial filter')).not.toBeInTheDocument();
    expect(screen.queryByText(NO_LAYERS)).not.toBeInTheDocument();
  });

  test('shows disabled buttons and a message without layers', async () => {
    await setup();
    expect(screen.getByText(NO_LAYERS)).toBeInTheDocument();
    expect(getSpatialFilterButton()).toHaveAttribute('aria-disabled', 'true');
    expect(getResetButton()).toHaveAttribute('aria-disabled', 'true');
  });

  test.each([
    [ 'has attributes', getLayer({ filterable: false }) ],
    [ 'is only filterable', getLayer({ hasAttributes: false }) ],
  ])('shows the buttons without a message with a layer that %s', async (_description, layer) => {
    await setup({ layers: [layer] });
    expect(getSpatialFilterButton()).toBeInTheDocument();
    expect(getResetButton()).toBeInTheDocument();
    expect(screen.queryByText(NO_LAYERS)).not.toBeInTheDocument();
  });

  test('follows changes in the layers', async () => {
    const { fixture, layers$ } = await setup();
    layers$.next([getLayer({ filterable: false })]);
    fixture.detectChanges();
    expect(screen.queryByText(NO_LAYERS)).not.toBeInTheDocument();
    expect(getSpatialFilterButton()).toHaveAttribute('aria-disabled', 'true');
    layers$.next([getLayer()]);
    fixture.detectChanges();
    expect(getSpatialFilterButton()).not.toHaveAttribute('aria-disabled', 'true');
    layers$.next([]);
    expect(await screen.findByText(NO_LAYERS)).toBeInTheDocument();
    expect(getSpatialFilterButton()).toHaveAttribute('aria-disabled', 'true');
  });

  test('keeps showing an open spatial filter form without layers', async () => {
    const { fixture } = await setup({ spatialFormVisible: true });
    expect(fixture.nativeElement.querySelector('tm-spatial-filter-form')).toBeInTheDocument();
    expect(screen.queryByText(NO_LAYERS)).not.toBeInTheDocument();
  });

  test('disables the spatial filter button with a tooltip without filterable layers', async () => {
    const { dispatch } = await setup({ layers: [getLayer({ filterable: false })] });
    expect(getSpatialFilterButton()).toHaveAttribute('aria-disabled', 'true');
    expect(getSpatialFilterButton()).toHaveAccessibleDescription('No visible layers available for a spatial filter');
    await userEvent.click(getSpatialFilterButton());
    expect(dispatch).not.toHaveBeenCalled();
  });

  test('opens the spatial filter form with a filterable layer', async () => {
    const { dispatch } = await setup({ layers: [getLayer()] });
    expect(getSpatialFilterButton()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(getSpatialFilterButton());
    expect(dispatch).toHaveBeenCalledWith(createFilter({ filterType: FilterTypeEnum.SPATIAL }));
  });

  test.each([
    [ 'without filters', []],
    [ 'with only an unchanged preconfigured filter', [getFilterGroup('PRESET')]],
  ])('disables the reset button %s', async (_description, filterGroups) => {
    const { dispatch, confirm$ } = await setup({ layers: [getLayer()], filterGroups });
    expect(getResetButton()).toHaveAttribute('aria-disabled', 'true');
    expect(getResetButton()).toHaveAccessibleDescription('No filters to reset');
    await userEvent.click(getResetButton());
    expect(dispatch).not.toHaveBeenCalled();
    expect(confirm$).not.toHaveBeenCalled();
  });

  test('resets a changed preconfigured filter without confirmation', async () => {
    const { dispatch, confirm$ } = await setup({ layers: [getLayer()], filterGroups: [getFilterGroup('PRESET', true)] });
    expect(getResetButton()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(getResetButton());
    expect(confirm$).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(resetAttributeFilters());
  });

  test('resets a filter added by the user after confirmation', async () => {
    const { dispatch, confirm$ } = await setup({ layers: [getLayer()], filterGroups: [getFilterGroup('ATTRIBUTE_LIST')] });
    expect(getResetButton()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(getResetButton());
    expect(confirm$).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(resetAttributeFilters());
  });

  test('resets a changed preconfigured filter without confirmation when no layers are visible', async () => {
    const { dispatch, confirm$ } = await setup({ filterGroups: [getFilterGroup('PRESET', true)] });
    expect(getResetButton()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(getResetButton());
    expect(confirm$).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(resetAttributeFilters());
  });

  test('asks for confirmation before removing a filter of the user when no layers are visible', async () => {
    const { dispatch, confirm$ } = await setup({ filterGroups: [ getFilterGroup('PRESET'), getFilterGroup('ATTRIBUTE_LIST') ] });
    confirm$.mockReturnValue(of(false));
    expect(getResetButton()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(getResetButton());
    expect(confirm$).toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

});
