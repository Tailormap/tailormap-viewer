import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { LayerSettingsFormComponent } from './layer-settings-form.component';
import userEvent from '@testing-library/user-event';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { GeoServiceProtocolEnum, TailormapAdminApiV1Service } from '@tailormap-admin/admin-api';
import { of } from 'rxjs';
import { provideMockStore } from '@ngrx/store/testing';
import { initialUserState, userStateKey } from '../../user/state/user.state';
import { AuthenticatedUserTestHelper } from '../../test-helpers/authenticated-user-test.helper';
import { catalogStateKey, initialCatalogState } from '../state/catalog.state';

describe('LayerSettingsFormComponent', () => {

  test('should render', async () => {
    const store = provideMockStore({
      initialState: { [userStateKey]: initialUserState, [catalogStateKey]: initialCatalogState },
    });

    const changedFn = vi.fn();
    await render(LayerSettingsFormComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        store,
        { provide: TailormapAdminApiV1Service, useValue: { getGroups$: vi.fn(() => of(null)) } },
        AuthenticatedUserTestHelper.provideAuthenticatedUserServiceWithAdminUser(),
      ],
      inputs: { isLayerSpecific: true, protocol: GeoServiceProtocolEnum.WMTS },
      on: { changed: changedFn },
    });
    await userEvent.type(await screen.findByPlaceholderText('Title'), 'Some title');
    await vi.waitFor(() => {
      expect(changedFn).toHaveBeenCalledTimes(1);
      expect(changedFn).toHaveBeenCalledWith({
        attribution: undefined,
        authorizationRules: [],
        description: undefined,
        extraKeywords: [],
        featureType: undefined,
        hiDpiDisabled: undefined,
        hiDpiMode: undefined,
        tilingDisabled: undefined,
        tilingGutter: undefined,
        hiDpiSubstituteLayer: undefined,
        hiddenKeywords: [],
        legendImageId: undefined,
        title: 'Some title',
      });
    });
    await userEvent.click(await screen.findByText('Disabled'));
    await vi.waitFor(() => {
      expect(changedFn).toHaveBeenCalledTimes(2);
      expect(changedFn).toHaveBeenNthCalledWith(2, {
        attribution: undefined,
        authorizationRules: [],
        description: undefined,
        extraKeywords: [],
        featureType: undefined,
        hiDpiDisabled: true,
        hiDpiMode: undefined,
        tilingDisabled: undefined,
        tilingGutter: undefined,
        hiDpiSubstituteLayer: undefined,
        hiddenKeywords: [],
        legendImageId: undefined,
        title: 'Some title',
      });
    });
  });

  const renderForProtocol = async (protocol: GeoServiceProtocolEnum, isLayerSpecific: boolean) => {
    const store = provideMockStore({
      initialState: { [userStateKey]: initialUserState, [catalogStateKey]: initialCatalogState },
    });
    await render(LayerSettingsFormComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        store,
        { provide: TailormapAdminApiV1Service, useValue: { getGroups$: vi.fn(() => of(null)) } },
        AuthenticatedUserTestHelper.provideAuthenticatedUserServiceWithAdminUser(),
      ],
      inputs: { isLayerSpecific, protocol },
    });
  };

  test('shows the feature source selector and no high-DPI settings for an OGC API - Tiles layer', async () => {
    await renderForProtocol(GeoServiceProtocolEnum.OGCAPITILES, true);
    expect(await screen.findByText('Connected feature source and type')).toBeInTheDocument();
    expect(screen.queryByText('High-DPI settings')).not.toBeInTheDocument();
    expect(screen.queryByText('High-DPI mode')).not.toBeInTheDocument();
  });

  test('shows the high-DPI toggle in the service defaults for WMS', async () => {
    await renderForProtocol(GeoServiceProtocolEnum.WMS, false);
    expect(await screen.findByText('High-DPI enabled')).toBeInTheDocument();
  });

  test('shows no high-DPI toggle in the service defaults for OGC API - Tiles', async () => {
    await renderForProtocol(GeoServiceProtocolEnum.OGCAPITILES, false);
    expect(screen.queryByText('High-DPI enabled')).not.toBeInTheDocument();
  });

});
