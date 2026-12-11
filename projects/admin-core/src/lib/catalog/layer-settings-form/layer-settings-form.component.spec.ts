import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { LayerSettingsFormComponent } from './layer-settings-form.component';
import userEvent from '@testing-library/user-event';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { GeoServiceProtocolEnum, TailormapAdminApiV1Service } from '@tailormap-admin/admin-api';
import { TileLayerHiDpiModeEnum } from '@tailormap-viewer/api';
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

  test('should emit a change of only the feature type of a layer with settings', async () => {
    const store = provideMockStore({
      initialState: { [userStateKey]: initialUserState, [catalogStateKey]: initialCatalogState },
    });
    const changedFn = vi.fn();
    const { fixture } = await render(LayerSettingsFormComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        store,
        { provide: TailormapAdminApiV1Service, useValue: { getGroups$: vi.fn(() => of(null)) } },
        AuthenticatedUserTestHelper.provideAuthenticatedUserServiceWithAdminUser(),
      ],
      inputs: {
        isLayerSpecific: true,
        protocol: GeoServiceProtocolEnum.WMS,
        layerName: 'Gemeentegebied',
        layerSettings: {
          title: 'Municipalities',
          hiddenKeywords: [],
          extraKeywords: [],
          authorizationRules: [],
          hiDpiMode: TileLayerHiDpiModeEnum.ShowNextZoomLevel,
          featureType: { featureSourceId: 2, featureTypeName: 'Gemeentegebied' },
        },
      },
      on: { changed: changedFn },
    });
    fixture.componentInstance.updateFeatureTypeSelection({ featureSourceId: 2, featureTypeName: 'gemeentegebied' });
    await vi.waitFor(() => {
      expect(changedFn).toHaveBeenLastCalledWith(expect.objectContaining({
        title: 'Municipalities',
        featureType: { featureSourceId: 2, featureTypeName: 'gemeentegebied' },
      }));
    });
  });

});
