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
import {
  AttachmentMetadataModel, AuthenticatedUserService, getAppLayerModel, TAILORMAP_API_V1_SERVICE, TailormapApiV1MockService,
} from '@tailormap-viewer/api';
import { TestBed } from '@angular/core/testing';
import { FeatureInfoModel } from '../models/feature-info.model';
import { FeatureInfoLayerModel } from '../models/feature-info-layer.model';
import { showNextFeatureInfoFeature, showPreviousFeatureInfoFeature } from '../state/feature-info.actions';
import { ViewerLayoutService } from '../../../services/viewer-layout/viewer-layout.service';
import { of } from 'rxjs';
import {
  selectActiveFilterGroups,
  selectAllFilterGroupsForLayerId, selectAllFiltersForAttribute, selectComponentsConfig, selectViewerId, selectViewerLoadingState,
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

interface StateOptions {
  layer?: FeatureInfoLayerModel;
  feature?: FeatureInfoModel;
  mobile?: boolean;
}

const setup = async (withState = false, { layer = getLayer(), feature = getFeatureInfo(), mobile = false }: StateOptions = {}) => {
  const mockMobileLayoutService = { isMobileLayoutEnabled$: of(mobile) };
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
          { selector: selectCurrentlySelectedFeature, value: feature },
          { selector: selectFeatureInfoDialogVisible, value: true },
          { selector: selectViewerId, value: 'viewer' },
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

  test('shows the attributes below a description and toggles them with the keyboard', async () => {
    await setup(true, { layer: getLayer({ template: 'Some description' }) });
    expect(await screen.findByText('Some description')).toBeVisible();
    const toggle = screen.getByRole('button', { name: 'Attributes' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('another test')).toBeVisible();

    toggle.focus();
    await userEvent.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('another test')).not.toBeVisible();

    await userEvent.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('another test')).toBeVisible();
  });

  test('toggles the attachments with the keyboard', async () => {
    const attachment: AttachmentMetadataModel = {
      attachmentId: 'a1',
      attachmentSize: 1024,
      attributeName: 'photos',
      createdAt: '2026-01-01T12:00:00Z',
      createdBy: 'admin',
      description: null,
      fileName: 'photo.jpg',
      mimeType: 'image/jpeg',
    };
    await setup(true, {
      feature: {
        ...getFeatureInfo(),
        attachmentCount: 1,
        sortedAttachmentsByAttribute: [{ attributeName: 'photos', attachments: [attachment] }],
      },
    });
    const toggle = await screen.findByRole('button', { name: /^Attachments\s\(1\)$/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('photo.jpg')).toBeVisible();

    toggle.focus();
    await userEvent.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('photo.jpg')).not.toBeVisible();

    await userEvent.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('photo.jpg')).toBeVisible();
  });

  test('shows the attributes without a toggle for a layer without a description', async () => {
    await setup(true);
    expect(await screen.findByText('another test')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Attributes' })).not.toBeInTheDocument();
  });

  test.each([ false, true ])('starts with collapsed attributes when configured (mobile layout: %s)', async mobile => {
    await setup(true, { layer: getLayer({ template: 'Some description', attributesCollapsed: true }), mobile });
    expect(await screen.findByText('Some description')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Attributes' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('another test')).not.toBeVisible();
  });

  test.each([ undefined, null, ' \n' ])('shows the attributes when they start collapsed but there is no description (%j)', async template => {
    await setup(true, { layer: getLayer({ template, attributesCollapsed: true }) });
    expect(await screen.findByText('another test')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Attributes' })).not.toBeInTheDocument();
  });

  test('keeps the choice of the user for the next feature', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await setup(true, { layer: getLayer({ template: 'Some description', attributesCollapsed: true }) });
    await userEvent.click(await screen.findByRole('button', { name: 'Attributes' }));
    expect(screen.getByText('another test')).toBeVisible();

    const store = TestBed.inject(MockStore);
    store.overrideSelector(selectCurrentlySelectedFeature, getFeatureInfo(true));
    store.refreshState();
    expect(await screen.findByText('another test updated')).toBeVisible();
  });

  test('starts each layer as configured and keeps the choice of the user per layer', async () => {
    const collapsedLayer = getLayer({ id: '1', template: 'First description', attributesCollapsed: true });
    const expandedLayer = getLayer({ id: '2', template: 'Second description', attributesCollapsed: false });
    await setup(true, { layer: collapsedLayer });
    const store = TestBed.inject(MockStore);
    const selectLayer = async (layer: FeatureInfoLayerModel) => {
      store.overrideSelector(selectSelectedFeatureInfoLayer, layer);
      store.refreshState();
      await screen.findByText(layer.template ?? '');
      return screen.getByRole('button', { name: 'Attributes' });
    };

    let toggle = await selectLayer(collapsedLayer);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    toggle = await selectLayer(expandedLayer);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    expect(await selectLayer(collapsedLayer)).toHaveAttribute('aria-expanded', 'true');
    expect(await selectLayer(expandedLayer)).toHaveAttribute('aria-expanded', 'false');
  });

  test('starts as configured again after closing and reopening the panel', async () => {
    const { detectChanges } = await setup(true, { layer: getLayer({ template: 'Some description', attributesCollapsed: true }) });
    const store = TestBed.inject(MockStore);
    await userEvent.click(await screen.findByRole('button', { name: 'Attributes' }));
    expect(screen.getByRole('button', { name: 'Attributes' })).toHaveAttribute('aria-expanded', 'true');

    store.overrideSelector(selectFeatureInfoDialogVisible, false);
    store.refreshState();
    detectChanges();
    expect(screen.queryByRole('button', { name: 'Attributes' })).not.toBeInTheDocument();

    store.overrideSelector(selectFeatureInfoDialogVisible, true);
    store.refreshState();
    expect(await screen.findByRole('button', { name: 'Attributes' })).toHaveAttribute('aria-expanded', 'false');
  });

});
