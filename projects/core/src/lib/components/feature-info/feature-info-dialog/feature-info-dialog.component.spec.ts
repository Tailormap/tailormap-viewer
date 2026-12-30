import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { FeatureInfoDialogComponent } from './feature-info-dialog.component';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { featureInfoStateKey, initialFeatureInfoState } from '../state/feature-info.state';
import { LoadingStateEnum } from '@tailormap-viewer/shared';
import {
  selectCurrentlySelectedFeature, selectFeatureInfoDialogVisible, selectFeatureInfoMetadata, selectIsNextButtonDisabled,
  selectIsPrevButtonDisabled, selectSelectedFeatureInfoLayer,
} from '../state/feature-info.selectors';
import { AuthenticatedUserService, getAppLayerModel, TAILORMAP_API_V1_SERVICE, TailormapApiV1MockService } from '@tailormap-viewer/api';
import { TestBed } from '@angular/core/testing';
import { FeatureInfoModel } from '../models/feature-info.model';
import { FeatureInfoLayerModel } from '../models/feature-info-layer.model';
import { showNextFeatureInfoFeature, showPreviousFeatureInfoFeature } from '../state/feature-info.actions';
import { ViewerLayoutService } from '../../../services/viewer-layout/viewer-layout.service';
import { of } from 'rxjs';
import {
  selectActiveFilterGroups,
  selectAllFilterGroupsForLayerId, selectAllFiltersForAttribute, selectComponentsConfig, selectViewerLoadingState,
} from '../../../state';
import { selectIn3dView } from '../../../map/state/map.selectors';
import { MobileLayoutService } from '../../../services/viewer-layout/mobile-layout.service';
import { FeatureSelectionBookmarkService } from '../../../services/application-bookmark/feature-selection-bookmark.service';

const getFeatureInfo = (updated?: boolean): FeatureInfoModel => {
  return {
    __fid: '1',
    geometry: null,
    layer: getAppLayerModel(),
    sortedAttachmentsByAttribute: [],
    attachmentCount: 0,
    sortedAttributes: [
      { key: 'prop', attributeValue: 'test', label: 'Property' },
      { key: 'prop2', attributeValue: updated ? 'another test updated' : 'another test', label: 'Property 2' },
      { key: 'fid', attributeValue: updated ? '6' : '1', label: 'fid' },
    ],
  };
};

const getLayer = (overrides?: Partial<FeatureInfoLayerModel>): FeatureInfoLayerModel => {
  return { id: '1', title: 'test', loading: LoadingStateEnum.LOADED, ...overrides };
};

const setup = async (withState = false, layer = getLayer()) => {
  const mockMobileLayoutService = { isMobileLayoutEnabled$: of(false) };
  const mockFeatureSelectionBookmarkService = { getFidSelectionUrl$: () => of(null) };
  return await render(FeatureInfoDialogComponent, {
    imports: [
      ],
    providers: [
      { provide: ViewerLayoutService, useValue: { setLeftPadding: vi.fn(), setRightPadding: vi.fn() } },
      provideMockStore({
        initialState: { [featureInfoStateKey]: { ...initialFeatureInfoState } },
        selectors: withState ? [
          { selector: selectSelectedFeatureInfoLayer, value: layer },
          { selector: selectCurrentlySelectedFeature, value: getFeatureInfo() },
          { selector: selectFeatureInfoDialogVisible, value: true },
          { selector: selectIsPrevButtonDisabled, value: false },
          { selector: selectIsNextButtonDisabled, value: false },
          { selector: selectViewerLoadingState, value: LoadingStateEnum.LOADED },
          { selector: selectComponentsConfig, value: [] },
          { selector: selectIn3dView, value: false },
          { selector: selectFeatureInfoMetadata, value: { columnMetadata: [], attachmentMetadata: [] } },
          { selector: selectAllFilterGroupsForLayerId('1'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'prop'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'prop2'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'fid'), value: [] },
          { selector: selectActiveFilterGroups, value: [] },
        ] : [
          { selector: selectSelectedFeatureInfoLayer, value: null },
          { selector: selectCurrentlySelectedFeature, value: null },
          { selector: selectFeatureInfoDialogVisible, value: true },
          { selector: selectIsPrevButtonDisabled, value: false },
          { selector: selectIsNextButtonDisabled, value: false },
          { selector: selectViewerLoadingState, value: LoadingStateEnum.LOADED },
          { selector: selectComponentsConfig, value: [] },
          { selector: selectIn3dView, value: false },
          { selector: selectFeatureInfoMetadata, value: { columnMetadata: [], attachmentMetadata: [] } },
          { selector: selectAllFilterGroupsForLayerId('1'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'prop'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'prop2'), value: [] },
          { selector: selectAllFiltersForAttribute('1', 'fid'), value: [] },
          { selector: selectActiveFilterGroups, value: [] },
        ],
      }),
      { provide: AuthenticatedUserService, useValue: { getUserDetails$: () => of({ isAuthenticated: true }) } },
      { provide: TAILORMAP_API_V1_SERVICE, useClass: TailormapApiV1MockService },
      { provide: MobileLayoutService, useValue: mockMobileLayoutService },
      { provide: FeatureSelectionBookmarkService, useValue: mockFeatureSelectionBookmarkService },
    ],
  });
};

describe('FeatureInfoDialogComponent', () => {

  test('runs without feature info', async () => {
    const { container } = await setup();
    expect(container.querySelector('.feature-info')).toBeNull();
  });

  test('shows feature info', async () => {
    await setup(true);
    expect((await screen.findByText(/fid/)).nextSibling?.textContent?.trim()).toEqual('1');
    expect((await screen.findByText(/Property 2/)).nextSibling?.textContent?.trim()).toEqual('another test');
    const store = TestBed.inject(MockStore);
    store.dispatch = vi.fn();
    (await screen.findByText(/Next/)).click();
    expect(store.dispatch).toHaveBeenCalledWith({ type: showNextFeatureInfoFeature.type });
    (await screen.findByText(/Previous/)).click();
    expect(store.dispatch).toHaveBeenCalledWith({ type: showPreviousFeatureInfoFeature.type });
  });

  test('updates feature info when state changes', async () => {
    // Silence the console wanings for:
    // NG0956: The configured tracking expression (track by identity) caused re-creation of the entire collection of size 3.
    //   This is an expensive operation requiring destruction and subsequent creation of DOM nodes, directives, components etc.
    //   Please review the "track expression" and make sure that it uniquely identifies items in a collection.
    //   Find more at https://angular.dev/errors/NG0956
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await setup(true);
    expect((await screen.findByText(/fid/)).nextSibling?.textContent?.trim()).toEqual('1');
    const store = TestBed.inject(MockStore);
    store.overrideSelector(selectCurrentlySelectedFeature, getFeatureInfo(true));
    store.refreshState();
    expect(await screen.findByText('another test updated')).toBeInTheDocument();
    expect((screen.getByText(/fid/)).nextSibling?.textContent?.trim()).toEqual('6');
  });

  test('shows the attributes when they start collapsed but the description is blank', async () => {
    await setup(true, getLayer({ template: ' \n', attributesCollapsed: true }));
    expect(await screen.findByText('another test')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Attributes' })).not.toBeInTheDocument();
  });

  test('keeps the choice of the user per layer', async () => {
    const firstLayer = getLayer({ id: '1', template: 'First description', attributesCollapsed: true });
    const secondLayer = getLayer({ id: '2', template: 'Second description', attributesCollapsed: true });
    await setup(true, firstLayer);
    const store = TestBed.inject(MockStore);
    const selectLayer = async (layer: FeatureInfoLayerModel) => {
      store.overrideSelector(selectSelectedFeatureInfoLayer, layer);
      store.refreshState();
      await screen.findByText(layer.template ?? '');
    };

    await userEvent.click(await screen.findByRole('button', { name: 'Attributes' }));
    await selectLayer(secondLayer);
    expect(screen.getByText('another test')).not.toBeVisible();
    await selectLayer(firstLayer);
    expect(screen.getByText('another test')).toBeVisible();
  });

  test('starts with collapsed attributes when configured, also after reopening the panel', async () => {
    const { detectChanges } = await setup(true, getLayer({ template: 'Some description', attributesCollapsed: true }));
    const store = TestBed.inject(MockStore);
    const toggle = await screen.findByRole('button', { name: 'Attributes' });
    expect(screen.getByText('another test')).not.toBeVisible();
    await userEvent.click(toggle);
    expect(screen.getByText('another test')).toBeVisible();

    store.overrideSelector(selectFeatureInfoDialogVisible, false);
    store.refreshState();
    detectChanges();
    store.overrideSelector(selectFeatureInfoDialogVisible, true);
    store.refreshState();
    expect(await screen.findByText('another test')).not.toBeVisible();
  });

});
