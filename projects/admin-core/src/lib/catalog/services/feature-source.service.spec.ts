import { describe, test, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideStore, Store } from '@ngrx/store';
import {
  FeatureSourceProtocolEnum, FeatureTypeModel, getFeatureSource, getFeatureType, getFeatureTypeSummary, getGeoServiceLayer, TailormapAdminApiV1Service,
} from '@tailormap-admin/admin-api';
import { LoadingStateEnum } from '@tailormap-viewer/shared';
import { firstValueFrom, throwError } from 'rxjs';
import { FeatureSourceService } from './feature-source.service';
import { CatalogService } from './catalog.service';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { AdminSseService } from '../../shared/services/admin-sse.service';
import { catalogReducer } from '../state/catalog.reducer';
import { catalogStateKey, CatalogState, initialCatalogState } from '../state/catalog.state';
import { loadDraftFeatureSourceSuccess, updateFeatureType } from '../state/catalog.actions';
import { CatalogExtendedTypeEnum } from '../models/catalog-extended.model';
import { ExtendedGeoServiceLayerModel } from '../models/extended-geo-service-layer.model';

const setup = (catalogState: Partial<CatalogState>, adminApiService: Partial<TailormapAdminApiV1Service> = {}, useRealCatalogService = false) => {
  const loadDraftFeatureSource = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideStore({ [catalogStateKey]: catalogReducer }, { initialState: { [catalogStateKey]: { ...initialCatalogState, ...catalogState } } }),
      { provide: TailormapAdminApiV1Service, useValue: adminApiService },
      { provide: AdminSnackbarService, useValue: { showMessage: vi.fn() } },
      { provide: AdminSseService, useValue: {} },
      useRealCatalogService ? CatalogService : { provide: CatalogService, useValue: { loadDraftFeatureSource } },
    ],
  });
  return {
    service: TestBed.inject(FeatureSourceService),
    store: TestBed.inject(Store),
    loadDraftFeatureSource,
  };
};

describe('FeatureSourceService', () => {

  test('getDraftFeatureTypeByName$ emits updated feature type after settings change', () => {
    const featureType = getFeatureType({ id: '2', name: 'table2', settings: { editableAttributes: [] } });
    const { service, store, loadDraftFeatureSource } = setup({
      draftFeatureSourceId: '1',
      draftFeatureSource: getFeatureSource({ id: '1', featureTypes: [ getFeatureType(), featureType ] }),
      draftFeatureSourceLoadStatus: LoadingStateEnum.LOADED,
    });
    const emitted: Array<FeatureTypeModel | null> = [];
    const subscription = service.getDraftFeatureTypeByName$('table2', '1').subscribe(ft => emitted.push(ft));
    expect(loadDraftFeatureSource).not.toHaveBeenCalled();
    expect(emitted).toEqual([featureType]);

    const updatedFeatureType = { ...featureType, settings: { editableAttributes: ['attr1'] } };
    store.dispatch(updateFeatureType({ featureType: updatedFeatureType }));
    expect(emitted).toEqual([ featureType, updatedFeatureType ]);
    subscription.unsubscribe();
  });

  test('getDraftFeatureTypeByName$ loads draft feature source when another one is loaded', () => {
    const { service, loadDraftFeatureSource } = setup({
      draftFeatureSourceId: '5',
      draftFeatureSource: getFeatureSource({ id: '5' }),
      draftFeatureSourceLoadStatus: LoadingStateEnum.LOADED,
    });
    const emitted: Array<FeatureTypeModel | null> = [];
    const subscription = service.getDraftFeatureTypeByName$('table1', '1').subscribe(ft => emitted.push(ft));
    expect(loadDraftFeatureSource).toHaveBeenCalledWith('1');
    expect(emitted).toEqual([]);
    subscription.unsubscribe();
  });

  test('getDraftFeatureType$ does not emit from a previously loaded draft feature source with another id', () => {
    const featureType = getFeatureType({ id: '7', name: 'table7' });
    const { service, store, loadDraftFeatureSource } = setup({
      draftFeatureSourceId: '5',
      draftFeatureSource: getFeatureSource({ id: '5', featureTypes: [getFeatureType()] }),
      draftFeatureSourceLoadStatus: LoadingStateEnum.LOADED,
    });
    const emitted: Array<FeatureTypeModel | null> = [];
    const subscription = service.getDraftFeatureType$('7', '1').subscribe(ft => emitted.push(ft));
    expect(loadDraftFeatureSource).toHaveBeenCalledWith('1');
    expect(emitted).toEqual([]);
    store.dispatch(loadDraftFeatureSourceSuccess({ featureSource: getFeatureSource({ id: '1', featureTypes: [featureType] }) }));
    expect(emitted).toEqual([featureType]);
    subscription.unsubscribe();
  });

  test('getDraftFeatureTypeByName$ emits null when loading failed', () => {
    const { service } = setup({
      draftFeatureSourceId: '1',
      draftFeatureSourceLoadStatus: LoadingStateEnum.FAILED,
    });
    const emitted: Array<FeatureTypeModel | null> = [];
    const subscription = service.getDraftFeatureTypeByName$('table1', '1').subscribe(ft => emitted.push(ft));
    expect(emitted).toEqual([null]);
    subscription.unsubscribe();
  });

  test('getDraftFeatureTypeByName$ does not emit null for a failed load of another feature source', () => {
    const { service, loadDraftFeatureSource } = setup({
      draftFeatureSourceId: '5',
      draftFeatureSourceLoadStatus: LoadingStateEnum.FAILED,
    });
    const emitted: Array<FeatureTypeModel | null> = [];
    const subscription = service.getDraftFeatureTypeByName$('table1', '1').subscribe(ft => emitted.push(ft));
    expect(loadDraftFeatureSource).toHaveBeenCalledWith('1');
    expect(emitted).toEqual([]);
    subscription.unsubscribe();
  });

  test('getDraftFeatureTypeByName$ does not retry a failed load', () => {
    const getFeatureSource$ = vi.fn(() => throwError(() => new Error('not found')));
    const { service } = setup({}, { getFeatureSource$ }, true);
    const emitted: Array<FeatureTypeModel | null> = [];
    const subscription = service.getDraftFeatureTypeByName$('table1', '1').subscribe(ft => emitted.push(ft));
    expect(getFeatureSource$).toHaveBeenCalledTimes(1);
    expect(emitted).toEqual([null]);
    subscription.unsubscribe();
  });

  test.each([
    { protocol: FeatureSourceProtocolEnum.OGC_API_FEATURES, expected: [ 'known', 'unknown' ] },
    { protocol: FeatureSourceProtocolEnum.WFS, expected: ['known'] },
  ])('getGeoServiceLayersUsingFeatureSource$ gives the layers $expected for a $protocol source', async ({ protocol, expected }) => {
    const getLayer = (id: string, featureSourceId: number, featureTypeName: string): ExtendedGeoServiceLayerModel => ({
      ...getGeoServiceLayer({ id }),
      type: CatalogExtendedTypeEnum.SERVICE_LAYER_TYPE,
      originalId: id,
      layerTitle: id,
      catalogNodeId: '',
      serviceId: 's1',
      layerSettings: { featureType: { featureSourceId, featureTypeName } },
    });
    const { service } = setup({
      featureSources: [{
        ...getFeatureSource({ id: '1', protocol }),
        type: CatalogExtendedTypeEnum.FEATURE_SOURCE_TYPE,
        catalogNodeId: '',
        featureTypesIds: [],
        featureTypeOriginalIds: [],
      }],
      // An OGC API - Features source has no feature types
      featureTypes: protocol === FeatureSourceProtocolEnum.OGC_API_FEATURES ? [] : [{
        ...getFeatureTypeSummary({ name: 'ft_1' }),
        id: '1_ft_1',
        originalId: 'ft_1',
        type: CatalogExtendedTypeEnum.FEATURE_TYPE_TYPE,
        catalogNodeId: '',
        featureSourceId: '1',
        featureSourceProtocol: protocol,
      }],
      geoServiceLayers: [ getLayer('known', 1, 'ft_1'), getLayer('unknown', 1, 'ft_2'), getLayer('other-source', 2, 'ft_1') ],
    });
    const layers = await firstValueFrom(service.getGeoServiceLayersUsingFeatureSource$('1'));
    expect(layers.map(l => l.id)).toEqual(expected);
  });

});
