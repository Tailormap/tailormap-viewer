import { vi, describe, beforeEach, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Store } from '@ngrx/store';
import { createMockStore } from '@ngrx/store/testing';
import { BehaviorSubject, firstValueFrom, of, throwError } from 'rxjs';
import type { Mock } from 'vitest';
import { AttributeListManagerService } from './attribute-list-manager.service';
import { AttributeListApiService } from './attribute-list-api.service';
import {
  selectAttributeListTabs, selectAttributeListVisible,
} from '../state/attribute-list.selectors';
import { selectVisibleLayersWithAttributes } from '../../../map/state/map.selectors';
import {
  AttributeListApiServiceModel,
  CanExpandRowParams, CheckedRowsChangedParams, DownloadLayerExtractResponse, FeatureDetailsModel,
  GetFeatureDetailsParams,
  GetLayerExtractCapabilitiesParams, GetLayerExtractParams,
  GetUniqueValuesParams,
} from '../models/attribute-list-api-service.model';
import { AttributeListSourceModel } from '../models/attribute-list-source.model';
import {
  FeaturesResponseModel, LayerExtractCapabilitiesModel, LayerExtractResponseModel, UniqueValuesResponseModel,
} from '@tailormap-viewer/api';
import { ATTRIBUTE_LIST_DEFAULT_SOURCE } from '../models/attribute-list-default-source.const';
import { GetFeaturesParams } from '../../../models/get-features-param.model';
import { DEFAULT_ATTRIBUTE_LIST_CAPABILITIES } from '../models/attribute-list-capabilities.model';

describe('AttributeListManagerService', () => {
  let managerService: AttributeListManagerService;
  let mockApiService: Record<keyof AttributeListApiServiceModel, Mock>;

  const setup = () => {
    const store = createMockStore({
      selectors: [
        { selector: selectAttributeListVisible, value: false },
        { selector: selectAttributeListTabs, value: [] },
        { selector: selectVisibleLayersWithAttributes, value: [] },
      ],
    }) as Store;

    mockApiService = {
      getFeatures$: vi.fn(),
      getLayerExtractCapabilities$: vi.fn(),
      startLayerExtract$: vi.fn(),
      getUniqueValues$: vi.fn(),
      canExpandRow$: vi.fn(),
      getFeatureDetails$: vi.fn(),
    } as Record<keyof AttributeListApiServiceModel, Mock>;

    TestBed.configureTestingModule({
      providers: [
        AttributeListManagerService,
        { provide: Store, useValue: store },
        { provide: AttributeListApiService, useValue: mockApiService },
      ],
    });

    managerService = TestBed.inject(AttributeListManagerService);
    return { service: managerService, store, mockApiService };
  };

  beforeEach(() => {
    const { service } = setup();
    managerService = service;
  });

  it('should be created', () => {
    expect(managerService).toBeTruthy();
  });

  describe('canExpandRow', () => {
    it('should return false when source is not found', async () => {
      const params: CanExpandRowParams = {
        applicationId: '1',
        layerId: '1',
      };

      const result = await firstValueFrom(managerService.canExpandRow$('non-existent-source', params));
      expect(result).toBe(false);
    });

    it('should return false when source dataLoader does not have canExpandRow method', async () => {
      const params: CanExpandRowParams = {
        applicationId: '1',
        layerId: '1',
      };

      const dataLoaderWithoutMethod: AttributeListApiServiceModel = {
        getFeatures$: vi.fn(),
        getLayerExportCapabilities$: vi.fn(),
        getLayerExport$: vi.fn(),
        getUniqueValues$: vi.fn(),
      } as any;

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: dataLoaderWithoutMethod,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.canExpandRow$('test-source', params));
      expect(result).toBe(false);
    });

    it('should return result from dataLoader canExpandRow when available', async () => {
      const params: CanExpandRowParams = {
        applicationId: '1',
        layerId: '1',
      };

      mockApiService.canExpandRow$.mockReturnValue(of(true));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.canExpandRow$('test-source', params));
      expect(result).toBe(true);
      expect(mockApiService.canExpandRow$).toHaveBeenCalledWith(params);
    });

    it('should return false from dataLoader canExpandRow when it returns false', async () => {
      const params: CanExpandRowParams = {
        applicationId: '1',
        layerId: '1',
      };

      mockApiService.canExpandRow$.mockReturnValue(of(false));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.canExpandRow$('test-source', params));
      expect(result).toBe(false);
      expect(mockApiService.canExpandRow$).toHaveBeenCalledWith(params);
    });
  });

  describe('getFeatureDetails$', () => {
    it('should return null when source is not found', async () => {
      const params: GetFeatureDetailsParams = {
        applicationId: '1',
        layerId: '1',
        __fid: 'feature-1',
      };

      const result = await firstValueFrom(managerService.getFeatureDetails$('non-existent-source', params));
      expect(result).toBeNull();
    });

    it('should return null when source dataLoader does not have getFeatureDetails$ method', async () => {
      const params: GetFeatureDetailsParams = {
        applicationId: '1',
        layerId: '1',
        __fid: 'feature-1',
      };

      const dataLoaderWithoutMethod: AttributeListApiServiceModel = {
        getFeatures$: vi.fn(),
        getLayerExportCapabilities$: vi.fn(),
        getLayerExport$: vi.fn(),
        getUniqueValues$: vi.fn(),
      } as any;

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: dataLoaderWithoutMethod,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.getFeatureDetails$('test-source', params));
      expect(result).toBeNull();
    });

    it('should return feature details from dataLoader when available', async () => {
      const params: GetFeatureDetailsParams = {
        applicationId: '1',
        layerId: '1',
        __fid: 'feature-1',
      };

      const featureDetails: FeatureDetailsModel = {
        __fid: 'feature-1',
        details: [
          {
            name: 'Related Data',
            columns: [
              { label: 'Name', key: 'name' },
              { label: 'Value', key: 'value' },
            ],
            attributes: [
              { name: 'Item 1', value: 'Value 1' },
              { name: 'Item 2', value: 'Value 2' },
            ],
          },
        ],
      };

      mockApiService.getFeatureDetails$.mockReturnValue(of(featureDetails));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.getFeatureDetails$('test-source', params));
      expect(result).toEqual(featureDetails);
      expect(mockApiService.getFeatureDetails$).toHaveBeenCalledWith(params);
    });

    it('should return null from dataLoader when feature is not found', async () => {
      const params: GetFeatureDetailsParams = {
        applicationId: '1',
        layerId: '1',
        __fid: 'non-existent-feature',
      };

      mockApiService.getFeatureDetails$.mockReturnValue(of(null));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.getFeatureDetails$('test-source', params));
      expect(result).toBeNull();
      expect(mockApiService.getFeatureDetails$).toHaveBeenCalledWith(params);
    });
  });

  describe('getFeatures$', () => {
    it('should return empty response when source is not found', async () => {
      const params: GetFeaturesParams = {
        applicationId: '1',
        layerId: '1',
        layerName: 'layer1',
      };

      const result = await firstValueFrom(managerService.getFeatures$('non-existent-source', params));
      expect(result).toEqual({ features: [], columnMetadata: [], total: null, page: null, pageSize: null, template: null });
    });

    it('should return features from dataLoader when source is found', async () => {
      const params: GetFeaturesParams = {
        applicationId: '1',
        layerId: '1',
        layerName: 'layer1',
        page: 0,
      };

      const featuresResponse: FeaturesResponseModel = {
        features: [{ __fid: 'f1', attributes: { name: 'Test' } }],
        columnMetadata: [],
        total: 1,
        page: 0,
        pageSize: 100,
        template: null,
      };

      mockApiService.getFeatures$.mockReturnValue(of(featuresResponse));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.getFeatures$('test-source', params));
      expect(result).toEqual(featuresResponse);
      expect(mockApiService.getFeatures$).toHaveBeenCalledWith(params);
    });
  });

  describe('getLayerExtractCapabilities$', () => {
    it('should return empty capabilities when source is not found', async () => {
      const params: GetLayerExtractCapabilitiesParams = {
        applicationId: '1',
        layerId: '1',
      };

      const result = await firstValueFrom(managerService.getLayerExtractCapabilities$('non-existent-source', params));
      expect(result).toEqual({ outputFormats: [] });
    });

    it('should return export capabilities from dataLoader when source is found', async () => {
      const params: GetLayerExtractCapabilitiesParams = {
        applicationId: '1',
        layerId: '1',
      };

      const capabilities: LayerExtractCapabilitiesModel = {
        outputFormats: [ 'csv', 'shape', 'geojson' ],
      };

      mockApiService.getLayerExtractCapabilities$.mockReturnValue(of(capabilities));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.getLayerExtractCapabilities$('test-source', params));
      expect(result).toEqual(capabilities);
      expect(mockApiService.getLayerExtractCapabilities$).toHaveBeenCalledWith(params);
    });
  });

  describe('startLayerExtract$', () => {
    it('should return null when source is not found', async () => {
      const params:  GetLayerExtractParams = {
        clientId: 'test',
        applicationId: '1',
        layerId: '1',
        outputFormat: 'csv',
      };

      const result = await firstValueFrom(managerService.startLayerExtract$('non-existent-source', params));
      expect(result).toBeNull();
    });

    it('should return export response from dataLoader when source is found', async () => {
      const params: GetLayerExtractParams = {
        clientId: 'test',
        applicationId: '1',
        layerId: '1',
        outputFormat: 'csv',
      };

      const exportResponse: LayerExtractResponseModel = {
        downloadId: 'test_extract.csv',
        message: 'Extract accepted',
      };

      mockApiService.startLayerExtract$.mockReturnValue(of(exportResponse));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.startLayerExtract$('test-source', params));
      expect(result).toEqual(exportResponse);
      expect(mockApiService.startLayerExtract$).toHaveBeenCalledWith(params);
    });

    it('should return export response from dataLoader when source is found - direct download', async () => {
      const params: GetLayerExtractParams = {
        clientId: 'test',
        applicationId: '1',
        layerId: '1',
        outputFormat: 'csv',
      };

      const exportResponse: DownloadLayerExtractResponse = {
        file: new Blob(['id,name\n1,Test'], { type: 'text/csv' }),
        fileName: 'test_extract.csv',
      };

      mockApiService.startLayerExtract$.mockReturnValue(of(exportResponse));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.startLayerExtract$('test-source', params));
      expect(result).toEqual(exportResponse);
      expect(mockApiService.startLayerExtract$).toHaveBeenCalledWith(params);
    });
  });

  describe('getUniqueValues$', () => {
    it('should return empty response when source is not found', async () => {
      const params: GetUniqueValuesParams = {
        applicationId: '1',
        layerId: '1',
        attribute: 'status',
      };

      const result = await firstValueFrom(managerService.getUniqueValues$('non-existent-source', params));
      expect(result).toEqual({ values: [], filterApplied: false });
    });

    it('should return unique values from dataLoader when source is found', async () => {
      const params: GetUniqueValuesParams = {
        applicationId: '1',
        layerId: '1',
        attribute: 'status',
      };

      const uniqueValuesResponse: UniqueValuesResponseModel = {
        values: [ 'active', 'inactive', 'pending' ],
        filterApplied: true,
      };

      mockApiService.getUniqueValues$.mockReturnValue(of(uniqueValuesResponse));

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.getUniqueValues$('test-source', params));
      expect(result).toEqual(uniqueValuesResponse);
      expect(mockApiService.getUniqueValues$).toHaveBeenCalledWith(params);
    });
  });

  describe('getCapabilities$', () => {
    it('allows everything when the source is not found', async () => {
      const result = await firstValueFrom(managerService.getCapabilities$('non-existent-source', '1'));
      expect(result).toEqual(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
    });

    it('allows everything when the source has no getCapabilities$', async () => {
      managerService.addAttributeListSource({ id: 'test-source', tabs$: of([]), dataLoader: mockApiService });
      const result = await firstValueFrom(managerService.getCapabilities$('test-source', '1'));
      expect(result).toEqual(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
    });

    it('returns the capabilities of the source for the layer', async () => {
      const capabilities = {
        sortableAttributes: ['name'],
        filterableAttributes: [],
        caseInsensitiveFilter: false,
        jumpToPage: false,
        uniqueValues: false,
      };
      const getCapabilities$ = vi.fn(() => of(capabilities));
      managerService.addAttributeListSource({ id: 'test-source', tabs$: of([]), dataLoader: { ...mockApiService, getCapabilities$ } });
      const result = await firstValueFrom(managerService.getCapabilities$('test-source', 'layer-1'));
      expect(result).toEqual(capabilities);
      expect(getCapabilities$).toHaveBeenCalledWith('layer-1');
    });

    it('allows everything when the source fails to give its capabilities', async () => {
      const getCapabilities$ = vi.fn(() => throwError(() => new Error('failed')));
      managerService.addAttributeListSource({ id: 'test-source', tabs$: of([]), dataLoader: { ...mockApiService, getCapabilities$ } });
      const result = await firstValueFrom(managerService.getCapabilities$('test-source', 'layer-1'));
      expect(result).toEqual(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
    });
  });

  describe('notifyCheckedRowsChanged', () => {
    const params: CheckedRowsChangedParams = {
      applicationId: '1',
      layerId: '1',
      checkedRows: [{ __fid: '1' }, { __fid: '2' }],
    };

    it('should do nothing when source is not found', () => {
      expect(() => managerService.notifyCheckedRowsChanged('non-existent-source', params)).not.toThrow();
    });

    it('should do nothing when dataLoader does not implement onCheckedRowsChanged', () => {
      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source);

      expect(() => managerService.notifyCheckedRowsChanged('test-source', params)).not.toThrow();
    });

    it('should call onCheckedRowsChanged on the dataLoader when available', () => {
      const onCheckedRowsChanged = vi.fn();
      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([]),
        dataLoader: { ...mockApiService, onCheckedRowsChanged },
      };

      managerService.addAttributeListSource(source);
      managerService.notifyCheckedRowsChanged('test-source', params);

      expect(onCheckedRowsChanged).toHaveBeenCalledTimes(1);
      expect(onCheckedRowsChanged).toHaveBeenCalledWith(params);
    });
  });

  describe('addAttributeListSource', () => {
    it('should add a new source to the sources list', () => {
      const source1: AttributeListSourceModel = {
        id: 'source-1',
        tabs$: of([{ id: 'layer-1', label: 'Layer 1' }]),
        dataLoader: mockApiService,
      };

      const source2: AttributeListSourceModel = {
        id: 'source-2',
        tabs$: of([{ id: 'layer-2', label: 'Layer 2' }]),
        dataLoader: mockApiService,
      };

      managerService.addAttributeListSource(source1);
      managerService.addAttributeListSource(source2);

      // Verify both sources are accessible by testing getFeatures$ on each
      const params: GetFeaturesParams = { applicationId: '1', layerId: '1', layerName: 'layer1' };
      const featuresResponse: FeaturesResponseModel = {
        features: [],
        columnMetadata: [],
        total: 0,
        page: 0,
        pageSize: 100,
        template: null,
      };

      mockApiService.getFeatures$.mockReturnValue(of(featuresResponse));

      let source1Found = false;
      let source2Found = false;

      managerService.getFeatures$('source-1', params).subscribe(result => {
        source1Found = result === featuresResponse;
      });

      managerService.getFeatures$('source-2', params).subscribe(result => {
        source2Found = result === featuresResponse;
      });

      expect(source1Found).toBe(true);
      expect(source2Found).toBe(true);
    });
  });

  describe('initDefaultAttributeListSource', () => {
    it('should add default attribute list source', () => {
      managerService.addAttributeListSource({
        id: ATTRIBUTE_LIST_DEFAULT_SOURCE,
        tabs$: of([]),
        // For is loading we just check if there are layers with attributes.
        // We assume here that the data for the tab is loading when there are layers/tabs with attributes,
        // since this property is only checked when there is no data yet.
        isLoadingTabs$: of(false),
        dataLoader: TestBed.inject(AttributeListApiService),
      });

      // Verify the default source is added by checking that it can be accessed
      // Since the default source uses the mock API service, we can test getFeatures$
      const params: GetFeaturesParams = { applicationId: '1', layerId: '1', layerName: 'layer1' };
      const featuresResponse: FeaturesResponseModel = {
        features: [],
        columnMetadata: [],
        total: 0,
        page: 0,
        pageSize: 100,
        template: null,
      };

      mockApiService.getFeatures$.mockReturnValue(of(featuresResponse));

      let sourceFound = false;
      managerService.getFeatures$(ATTRIBUTE_LIST_DEFAULT_SOURCE, params).subscribe(result => {
        sourceFound = result === featuresResponse;
      });

      expect(sourceFound).toBe(true);
    });
  });

  describe('isLoadingTabs$', () => {
    it('should return false when there are no sources', async () => {
      const result = await firstValueFrom(managerService.isLoadingTabs$());
      expect(result).toBe(false);
    });

    it('should return false when single source is not loading', async () => {
      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([{ id: 'layer-1', label: 'Layer 1' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(false),
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.isLoadingTabs$());
      expect(result).toBe(false);
    });

    it('should return true when single source is loading', async () => {
      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([{ id: 'layer-1', label: 'Layer 1' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(true),
      };

      managerService.addAttributeListSource(source);

      const result = await firstValueFrom(managerService.isLoadingTabs$());
      expect(result).toBe(true);
    });

    it('should return false when multiple sources are all not loading', async () => {
      const source1: AttributeListSourceModel = {
        id: 'source-1',
        tabs$: of([{ id: 'layer-1', label: 'Layer 1' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(false),
      };

      const source2: AttributeListSourceModel = {
        id: 'source-2',
        tabs$: of([{ id: 'layer-2', label: 'Layer 2' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(false),
      };

      managerService.addAttributeListSource(source1);
      managerService.addAttributeListSource(source2);

      const result = await firstValueFrom(managerService.isLoadingTabs$());
      expect(result).toBe(false);
    });

    it('should return true when one of multiple sources is loading', async () => {
      const source1: AttributeListSourceModel = {
        id: 'source-1',
        tabs$: of([{ id: 'layer-1', label: 'Layer 1' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(false),
      };

      const source2: AttributeListSourceModel = {
        id: 'source-2',
        tabs$: of([{ id: 'layer-2', label: 'Layer 2' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(true),
      };

      managerService.addAttributeListSource(source1);
      managerService.addAttributeListSource(source2);

      const result = await firstValueFrom(managerService.isLoadingTabs$());
      expect(result).toBe(true);
    });

    it('should return true when all sources are loading', async () => {
      const source1: AttributeListSourceModel = {
        id: 'source-1',
        tabs$: of([{ id: 'layer-1', label: 'Layer 1' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(true),
      };

      const source2: AttributeListSourceModel = {
        id: 'source-2',
        tabs$: of([{ id: 'layer-2', label: 'Layer 2' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(true),
      };

      managerService.addAttributeListSource(source1);
      managerService.addAttributeListSource(source2);

      const result = await firstValueFrom(managerService.isLoadingTabs$());
      expect(result).toBe(true);
    });

    it('should handle sources without isLoadingTabs$ property (defaults to false)', async () => {
      const source1: AttributeListSourceModel = {
        id: 'source-1',
        tabs$: of([{ id: 'layer-1', label: 'Layer 1' }]),
        dataLoader: mockApiService,
        // No isLoadingTabs$ property
      };

      const source2: AttributeListSourceModel = {
        id: 'source-2',
        tabs$: of([{ id: 'layer-2', label: 'Layer 2' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: of(true),
      };

      managerService.addAttributeListSource(source1);
      managerService.addAttributeListSource(source2);

      // Should be true because source2 is loading, and source1 defaults to false
      const result = await firstValueFrom(managerService.isLoadingTabs$());
      expect(result).toBe(true);
    });

    it('should reactively update when source loading state changes', async () => {
      const loadingState$ = new BehaviorSubject<boolean>(false);

      const source: AttributeListSourceModel = {
        id: 'test-source',
        tabs$: of([{ id: 'layer-1', label: 'Layer 1' }]),
        dataLoader: mockApiService,
        isLoadingTabs$: loadingState$.asObservable(),
      };

      managerService.addAttributeListSource(source);

      const results: boolean[] = [];
      await new Promise<void>(resolve => {
        managerService.isLoadingTabs$().subscribe(result => {
          results.push(result);

          if (results.length === 1) {
            // First emission should be false
            expect(result).toBe(false);
            // Change loading state to true
            loadingState$.next(true);
          } else if (results.length === 2) {
            // Second emission should be true
            expect(result).toBe(true);
            resolve();
          }
        });
      });
    });
  });

  describe('static properties', () => {
    it('should have correct EMPTY_ATTRIBUTE_LIST_TAB structure', () => {
      expect(AttributeListManagerService.EMPTY_ATTRIBUTE_LIST_TAB).toEqual({
        id: '',
        label: '',
        layerId: '',
        selectedDataId: '',
        initialDataId: '',
        initialDataLoaded: false,
        loadingData: false,
        tabSourceId: '',
      });
    });

    it('should have correct EMPTY_ATTRIBUTE_LIST_DATA structure', () => {
      expect(AttributeListManagerService.EMPTY_ATTRIBUTE_LIST_DATA).toEqual({
        id: '',
        tabId: '',
        columns: [],
        rows: [],
        checkedRows: [],
        pageIndex: 1,
        pageSize: 100,
        totalCount: null,
        sortDirection: '',
      });
    });
  });
});
