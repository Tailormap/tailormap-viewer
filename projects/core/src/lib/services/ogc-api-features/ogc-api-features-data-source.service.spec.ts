import { describe, expect, test, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { provideMockStore } from '@ngrx/store/testing';
import {
  AppLayerModel, AttributeType, FilterConditionEnum, FeaturesResponseModel, getAppLayerModel, getOgcApiCollection, getOgcApiConformance, getOgcApiFeature,
  getOgcApiFeatureCollection, getPdokGemeentegebiedQueryables, HiddenLayerFunctionality, LayerDetailsModel, OGC_API_CRS84, OGC_API_FEATURES_CONFORMANCE, Sortorder,
} from '@tailormap-viewer/api';
import { OgcApiFeaturesDataSourceService } from './ogc-api-features-data-source.service';
import { DataSourceManagerService } from '../data-source-manager.service';
import { getMapServiceMock } from '../../test-helpers/map-service.mock';
import { selectLayers, selectOrderedVisibleLayersWithServices } from '../../map/state/map.selectors';
import { DataSourceError } from '../../models/data-source-error.model';
import { ExtendedAppLayerModel } from '../../map/models';
import { AttributeListManagerService } from '../../components/attribute-list/services/attribute-list-manager.service';
import { AttributeListSourceModel } from '../../components/attribute-list/models/attribute-list-source.model';
import { getFilterGroup } from '@tailormap-viewer/shared';

const URL = 'https://example.com/ogc/v1';
const RD = 'http://www.opengis.net/def/crs/EPSG/0/28992';

const ogcLayer = getAppLayerModel({
  id: 'ogc-1', title: 'Gemeenten', layerName: 'Gemeentegebied', ogcApiFeatures: { url: URL, collectionId: 'gemeentegebied' },
});

/**
 * @param projectionCode The map projection.
 * @param layers All layers of the application.
 * @param visibleLayers What the visible layers with services selector gives; that selector leaves out user layers.
 */
const setup = (projectionCode = 'EPSG:28992', layers: AppLayerModel[] = [ogcLayer], visibleLayers = layers) => {
  const addAttributeListSource = vi.fn<(source: AttributeListSourceModel) => void>();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideMockStore({
        selectors: [
          { selector: selectLayers, value: layers },
          { selector: selectOrderedVisibleLayersWithServices, value: visibleLayers },
        ],
      }),
      getMapServiceMock(null, projectionCode).provider,
      { provide: AttributeListManagerService, useValue: { addAttributeListSource } },
    ],
  });
  const service = TestBed.inject(OgcApiFeaturesDataSourceService);
  service.init();
  return {
    service,
    attributeListSource: addAttributeListSource.mock.calls[0][0],
    dataSourceManager: TestBed.inject(DataSourceManagerService),
    http: TestBed.inject(HttpTestingController),
  };
};

const featureInfoParams = { applicationId: 'app', layerId: 'ogc-1', layerName: 'Gemeentegebied', x: 155000, y: 463000, distance: 10 };

const flushMetadata = (
  http: HttpTestingController,
  collection = getOgcApiCollection(),
  conformance = getOgcApiConformance(),
  queryables = getPdokGemeentegebiedQueryables(),
) => {
  http.expectOne(`${URL}/conformance`).flush(conformance);
  http.expectOne(`${URL}/collections/gemeentegebied`).flush(collection);
  http.expectOne(`${URL}/collections/gemeentegebied/queryables`).flush(queryables);
};

const pageParams = (page?: number) => ({ applicationId: 'app', layerId: 'ogc-1', layerName: 'Gemeentegebied', page });

/** A case-insensitive "begins with" filter on `naam` for a layer. */
const naamStartsWith = (value: string, layerId = 'ogc-1') => {
  const group = getFilterGroup();
  return {
    ...group,
    id: `${layerId}-${value}`,
    layerIds: [layerId],
    filters: [{ ...group.filters[0], attribute: 'naam', condition: FilterConditionEnum.STRING_STARTS_WITH_KEY, value: [value] }],
  };
};

const conformanceWithout = (...classes: string[]) =>
  getOgcApiConformance({ conformsTo: getOgcApiConformance().conformsTo.filter(c => !classes.includes(c)) });

/** A service that can filter, but not on geometry. */
const conformanceWithoutSpatialFunctions = () =>
  conformanceWithout(OGC_API_FEATURES_CONFORMANCE.BASIC_SPATIAL_FUNCTIONS_PLUS, OGC_API_FEATURES_CONFORMANCE.SPATIAL_FUNCTIONS);

/** The start and the closing point of the circle of radius 10 around the click of `featureInfoParams`. */
const CIRCLE_START = 'POLYGON((155010 463000,';
const CIRCLE_END = ',155010 463000))';

const conformanceWithSortby = () =>
  getOgcApiConformance({ conformsTo: [ ...getOgcApiConformance().conformsTo, OGC_API_FEATURES_CONFORMANCE.SORTBY ] });

const ITEMS_URL = `${URL}/collections/gemeentegebied/items`;
const nextLink = (cursor: string, href = `${ITEMS_URL}?cursor=${cursor}`) => ({ rel: 'next', type: 'application/geo+json', href });

/** A page of `count` features with ids `{prefix}.0` and so on. */
const featurePage = (prefix: string, count: number, next?: string, numberMatched?: number) => getOgcApiFeatureCollection({
  features: Array.from({ length: count }, (_, i) => getOgcApiFeature({ id: `${prefix}.${i}` })),
  numberReturned: count,
  numberMatched,
  links: next ? [nextLink(next)] : [],
});

const expectItemsRequest = (http: HttpTestingController): TestRequest =>
  http.expectOne(r => r.url === `${URL}/collections/gemeentegebied/items`);

/** Subscribes and returns a getter for the result or the error. */
const subscribe = <T>(observable$: Observable<T>) => {
  const outcome: { result?: T; error?: unknown } = {};
  observable$.subscribe({ next: r => outcome.result = r, error: e => outcome.error = e });
  return outcome;
};

const expectDataSourceError = (error: unknown, message: string) => {
  expect(error).toBeInstanceOf(DataSourceError);
  expect((error as DataSourceError).message).toBe(message);
};

describe('OgcApiFeaturesDataSourceService', () => {

  describe('layers', () => {
    test('gives visible layers with an OGC API Features source as feature info layers without attributes', async () => {
      const otherLayer = getAppLayerModel({ id: 'wms-1' });
      const hiddenLayer = getAppLayerModel({
        id: 'ogc-2', ogcApiFeatures: { url: URL, collectionId: 'c' }, hiddenFunctionality: [HiddenLayerFunctionality.featureInfo],
      });
      const { dataSourceManager } = setup('EPSG:28992', [ ogcLayer, otherLayer, hiddenLayer ]);
      const layers = await firstValueFrom(dataSourceManager.featureInfoLayers$);
      expect(layers).toEqual([{
        id: 'ogc-1', layerName: 'Gemeentegebied', title: 'Gemeenten', hasAttributes: false, filterable: false, featureInfo: true,
        isDefaultSource: false,
      }]);
      expect(await firstValueFrom(dataSourceManager.layersWithAttributes$)).toEqual([]);
      expect(await firstValueFrom(dataSourceManager.filterableLayers$)).toEqual([]);
    });

    test('takes the layers from the visible layers with services, so user layers are left out and the scale is not checked', async () => {
      const userLayer: ExtendedAppLayerModel = { ...ogcLayer, id: 'user-1', origin: 'user' };
      const { dataSourceManager } = setup('EPSG:28992', [ ogcLayer, userLayer ], [{ ...ogcLayer, minScale: 1, maxScale: 2 }]);
      const layers = await firstValueFrom(dataSourceManager.featureInfoLayers$);
      expect(layers.map(l => l.id)).toEqual(['ogc-1']);
    });
  });

  describe('feature info', () => {
    test('requests the features whose geometry intersects a circle around the click, in the map CRS', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
      const req = expectItemsRequest(http);
      const filter = req.request.params.get('filter') ?? '';
      expect(filter.startsWith(`S_INTERSECTS(geometry,${CIRCLE_START}`)).toBe(true);
      expect(filter.endsWith(`${CIRCLE_END})`)).toBe(true);
      expect(req.request.params.get('filter-lang')).toBe('cql2-text');
      expect(req.request.params.get('filter-crs')).toBe(RD);
      expect(req.request.params.get('crs')).toBe(RD);
      expect(req.request.params.has('bbox')).toBe(false);
      expect(req.request.params.has('bbox-crs')).toBe(false);
    });

    test('requests the features in a bbox around the click in the map CRS when the service cannot filter on geometry', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection(), conformanceWithoutSpatialFunctions());
      const req = expectItemsRequest(http);
      expect(req.request.params.get('bbox')).toBe('154990,462990,155010,463010');
      expect(req.request.params.get('bbox-crs')).toBe(RD);
      expect(req.request.params.get('crs')).toBe(RD);
      expect(req.request.params.get('limit')).toBe('10');
      expect(req.request.params.has('filter')).toBe(false);
      req.flush(getOgcApiFeatureCollection({
        features: [
          getOgcApiFeature({ properties: { naam: 'Amersfoort', code: '0307' }, geometry: { type: 'Point', coordinates: [ 155000, 463000 ] } }),
          getOgcApiFeature({ id: undefined, properties: { naam: 'Leusden' }, geometry: null }),
        ],
      }));
      const response = outcome.result as FeaturesResponseModel;
      expect(response.features).toEqual([
        { __fid: 'gemeentegebied.1', attributes: { naam: 'Amersfoort', code: '0307' }, geometry: 'POINT(155000 463000)', crs: 'EPSG:28992' },
        { __fid: 'gemeentegebied.1.1', attributes: { naam: 'Leusden' }, crs: 'EPSG:28992' },
      ]);
      expect(response.columnMetadata.map(c => [ c.name, c.type ])).toEqual([
        [ 'geometry', AttributeType.MULTIPOLYGON ],
        [ 'identificatie', AttributeType.STRING ],
        [ 'ligt_in_provincie_naam', AttributeType.STRING ],
        [ 'naam', AttributeType.STRING ],
        [ 'code', AttributeType.STRING ],
      ]);
      http.verify();
    });

    test('combines the circle with the CQL2 filter of this layer only', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$({ ...featureInfoParams, filterGroups: [ naamStartsWith('Am'), naamStartsWith('Le', 'other-layer') ] }));
      flushMetadata(http);
      const req = expectItemsRequest(http);
      const filter = req.request.params.get('filter') ?? '';
      expect(filter.startsWith(`S_INTERSECTS(geometry,${CIRCLE_START}`)).toBe(true);
      expect(filter.endsWith(`${CIRCLE_END}) AND ((CASEI(naam) LIKE CASEI('Am%')))`)).toBe(true);
      expect(req.request.params.get('filter-crs')).toBe(RD);
      expect(req.request.params.has('bbox')).toBe(false);
    });

    test('intersects the circle when the service lists spatial-functions but not basic-spatial-functions-plus, like GeoServer', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection(), conformanceWithout(OGC_API_FEATURES_CONFORMANCE.BASIC_SPATIAL_FUNCTIONS_PLUS));
      const req = expectItemsRequest(http);
      expect(req.request.params.get('filter')).toContain(`S_INTERSECTS(geometry,${CIRCLE_START}`);
      expect(req.request.params.has('bbox')).toBe(false);
    });

    test('sends the CQL2 filter of this layer with the bbox when the service cannot filter on geometry', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$({ ...featureInfoParams, filterGroups: [ naamStartsWith('Am'), naamStartsWith('Le', 'other-layer') ] }));
      flushMetadata(http, getOgcApiCollection(), conformanceWithoutSpatialFunctions());
      const req = expectItemsRequest(http);
      expect(req.request.params.get('filter')).toBe('(CASEI(naam) LIKE CASEI(\'Am%\'))');
      expect(req.request.params.get('filter-lang')).toBe('cql2-text');
      expect(req.request.params.has('filter-crs')).toBe(false);
      expect(req.request.params.get('bbox')).toBe('154990,462990,155010,463010');
    });

    test('sends no filter but a bbox when the service does not support CQL2 text filters', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$({ ...featureInfoParams, filterGroups: [naamStartsWith('Am')] }));
      flushMetadata(http, getOgcApiCollection(), conformanceWithout(OGC_API_FEATURES_CONFORMANCE.CQL2_TEXT));
      const req = expectItemsRequest(http);
      expect(req.request.params.has('filter')).toBe(false);
      expect(req.request.params.get('bbox')).toBe('154990,462990,155010,463010');
    });

    test('sends a bbox when the geometry is not a queryable', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(featureInfoParams));
      const properties = Object.fromEntries(Object.entries(getPdokGemeentegebiedQueryables().properties).filter(([name]) => name !== 'geometry'));
      flushMetadata(http, getOgcApiCollection(), getOgcApiConformance(), { properties });
      const req = expectItemsRequest(http);
      expect(req.request.params.has('filter')).toBe(false);
      expect(req.request.params.get('bbox')).toBe('154990,462990,155010,463010');
    });

    test('sends EPSG:4326 as CRS84', () => {
      const { service, http } = setup('EPSG:4326');
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
      const req = expectItemsRequest(http);
      expect(req.request.params.get('crs')).toBe('http://www.opengis.net/def/crs/OGC/1.3/CRS84');
      expect(req.request.params.get('filter-crs')).toBe('http://www.opengis.net/def/crs/OGC/1.3/CRS84');
    });

    test('sends no CRS parameters to a CRS84 service without Part 2 in an EPSG:4326 map', () => {
      const { service, http } = setup('EPSG:4326');
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection({ crs: undefined }), getOgcApiConformance({
        conformsTo: getOgcApiConformance().conformsTo.filter(c => c !== OGC_API_FEATURES_CONFORMANCE.CRS),
      }));
      const req = expectItemsRequest(http);
      expect(req.request.params.has('crs')).toBe(false);
      expect(req.request.params.get('filter')).toContain('S_INTERSECTS(');
      expect(req.request.params.has('filter-crs')).toBe(false);
    });

    test('sends the CRS parameters when the collection lists the map CRS, also without the Part 2 conformance class', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection(), getOgcApiConformance({ conformsTo: [] }));
      const req = expectItemsRequest(http);
      expect(req.request.params.get('crs')).toBe(RD);
      expect(req.request.params.get('bbox-crs')).toBe(RD);
    });

    test('accepts a map CRS from the global CRS list when the collection lists #/crs', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection({ crs: [ '#/crs', OGC_API_CRS84 ] }));
      http.expectOne(`${URL}/collections`).flush({ collections: [], crs: [RD], links: [] });
      const req = expectItemsRequest(http);
      expect(req.request.params.get('crs')).toBe(RD);
      req.flush(getOgcApiFeatureCollection());
      expect(outcome.error).toBeUndefined();
    });

    test('refuses a map CRS that is neither in the collection nor in the global CRS list', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection({ crs: ['#/crs'] }));
      http.expectOne(`${URL}/collections`).flush({ collections: [], crs: [OGC_API_CRS84], links: [] });
      http.expectNone(r => r.url.endsWith('/items'));
      expectDataSourceError(outcome.error, 'This layer\'s feature service doesn\'t support the map projection.');
    });

    test('makes no metadata requests after the first click', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
      expectItemsRequest(http).flush(getOgcApiFeatureCollection());
      subscribe(service.getFeatures$(featureInfoParams));
      expectItemsRequest(http).flush(getOgcApiFeatureCollection());
      http.verify();
    });
  });

  describe('layer details', () => {
    test('gives the layer details from the queryables', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getLayerDetails$({ applicationId: 'app', layerId: 'ogc-1', layerName: 'Gemeentegebied' }));
      flushMetadata(http);
      const details = outcome.result as LayerDetailsModel;
      expect(details.featureTypeName).toBe('gemeentegebied');
      expect(details.geometryAttribute).toBe('geometry');
      expect(details.attributes.map(a => a.name)).toEqual([ 'geometry', 'identificatie', 'ligt_in_provincie_naam', 'naam' ]);
    });
  });

  describe('errors', () => {
    test('gives the detail of an OGC API error response', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
      expectItemsRequest(http).flush({ status: 400, title: 'Bad Request', detail: 'bbox is invalid' }, { status: 400, statusText: 'Bad Request' });
      expectDataSourceError(outcome.error, 'bbox is invalid');
    });

    test('gives the first line of the title of an error response without detail', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
      expectItemsRequest(http).flush(
        { type: 'InvalidParameterValue', title: 'Unable to support srsName\norg.geoserver.wfs.WFSException\n\tat GetFeature.java' },
        { status: 400, statusText: 'Bad Request' },
      );
      expectDataSourceError(outcome.error, 'Unable to support srsName');
    });

    test('gives a CORS or network message for status 0', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      http.expectOne(`${URL}/conformance`).error(new ProgressEvent('error'));
      expectDataSourceError(outcome.error, 'The feature service could not be reached (CORS or network).');
    });

    test('gives a message when the collection is not found', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      http.expectOne(`${URL}/conformance`).flush(getOgcApiConformance());
      http.expectOne(`${URL}/collections/gemeentegebied`).flush({ status: 404, title: 'Not Found' }, { status: 404, statusText: 'Not Found' });
      http.expectOne(`${URL}/collections/gemeentegebied/queryables`).flush(null, { status: 404, statusText: 'Not Found' });
      expectDataSourceError(outcome.error, 'Collection gemeentegebied not found.');
    });

    test('refuses a map CRS the collection does not list, without requesting features', () => {
      const { service, http } = setup('EPSG:3035');
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
      http.expectNone(r => r.url.endsWith('/items'));
      expectDataSourceError(outcome.error, 'This layer\'s feature service doesn\'t support the map projection.');
    });

    test('refuses a non-CRS84 map CRS for a service without Part 2', () => {
      const { service, http } = setup('EPSG:28992');
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection({ crs: undefined }), getOgcApiConformance({ conformsTo: [] }));
      expectDataSourceError(outcome.error, 'This layer\'s feature service doesn\'t support the map projection.');
    });

    test('gives a general message for other failures', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
      expectItemsRequest(http).flush('<html lang="">error</html>', { status: 500, statusText: 'Server Error' });
      expectDataSourceError(outcome.error, 'Failed to load features from the feature service.');
    });

    test('gives the same messages for the layer details', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getLayerDetails$({ applicationId: 'app', layerId: 'ogc-1', layerName: 'Gemeentegebied' }));
      http.expectOne(`${URL}/conformance`).error(new ProgressEvent('error'));
      expectDataSourceError(outcome.error, 'The feature service could not be reached (CORS or network).');
    });
  });

  describe('attribute list', () => {
    test('gives a tab for each visible layer with an OGC API Features source, unless the attribute list is hidden for it', async () => {
      const hiddenLayer = getAppLayerModel({
        id: 'ogc-2', ogcApiFeatures: { url: URL, collectionId: 'c' }, hiddenFunctionality: [HiddenLayerFunctionality.attributeList],
      });
      const { attributeListSource } = setup('EPSG:28992', [ ogcLayer, getAppLayerModel({ id: 'wms-1' }), hiddenLayer ]);
      expect(attributeListSource.id).toBe('tm-ogc-api-features');
      expect(await firstValueFrom(attributeListSource.tabs$)).toEqual([{ id: 'ogc-1', label: 'Gemeenten' }]);
    });

    test('requests the first page with 100 features in the map CRS', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(pageParams()));
      flushMetadata(http);
      const req = expectItemsRequest(http);
      expect(req.request.params.get('limit')).toBe('100');
      expect(req.request.params.get('crs')).toBe(RD);
      expect(req.request.params.has('bbox')).toBe(false);
      req.flush(featurePage('a', 100, 'p2'));
      const response = outcome.result as FeaturesResponseModel;
      expect(response.features.length).toBe(100);
      expect(response.features[0]).toEqual(expect.objectContaining({ __fid: 'a.0', geometry: 'POINT(155000 463000)', crs: 'EPSG:28992' }));
      expect(response.page).toBe(1);
      expect(response.pageSize).toBe(100);
      expect(response.total).toBeNull();
    });

    test('uses the given page size', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$({ ...pageParams(1), pageSize: 20 }));
      flushMetadata(http);
      expect(expectItemsRequest(http).request.params.get('limit')).toBe('20');
    });

    test('gives numberMatched as the total', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2', 250));
      expect(outcome.result?.total).toBe(250);
    });

    test('follows the next link for the next page, and goes back to earlier pages', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2'));

      const page2 = subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush(featurePage('b', 100, 'p3'));
      expect(page2.result?.page).toBe(2);
      expect(page2.result?.features[0].__fid).toBe('b.0');

      const page3 = subscribe(service.getFeatures$(pageParams(3)));
      http.expectOne(`${ITEMS_URL}?cursor=p3`).flush(featurePage('c', 30));
      expect(page3.result?.features.length).toBe(30);
      expect(page3.result?.pageSize).toBe(100);

      const back = subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush(featurePage('b', 100, 'p3'));
      expect(back.result?.features[0].__fid).toBe('b.0');

      const first = subscribe(service.getFeatures$(pageParams(1)));
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2'));
      expect(first.result?.features[0].__fid).toBe('a.0');
      http.verify();
    });

    test('sends the filter, case-sensitive when the service does not support case-insensitive comparison', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$({ ...pageParams(1), filterGroups: [naamStartsWith('Am')] }));
      flushMetadata(http, getOgcApiCollection(), conformanceWithout(OGC_API_FEATURES_CONFORMANCE.CASE_INSENSITIVE_COMPARISON));
      const req = expectItemsRequest(http);
      expect(req.request.params.get('filter')).toBe('(naam LIKE \'Am%\')');
      expect(req.request.params.has('filter-crs')).toBe(false);
    });

    test.each([
      [ Sortorder.ASC, 'naam' ],
      [ Sortorder.DESC, '-naam' ],
    ])('sends a sort %s as sortby %s when the service supports it', (sortOrder, sortby) => {
      const { service, http } = setup();
      subscribe(service.getFeatures$({ ...pageParams(1), sortBy: 'naam', sortOrder }));
      flushMetadata(http, getOgcApiCollection(), conformanceWithSortby());
      expect(expectItemsRequest(http).request.params.get('sortby')).toBe(sortby);
    });

    test('sends no sortby when the service does not support it', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$({ ...pageParams(1), sortBy: 'naam', sortOrder: Sortorder.ASC }));
      flushMetadata(http);
      expect(expectItemsRequest(http).request.params.has('sortby')).toBe(false);
    });

    test('sends no sortby for an attribute that is not a queryable', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$({ ...pageParams(1), sortBy: 'code', sortOrder: Sortorder.ASC }));
      flushMetadata(http, getOgcApiCollection(), conformanceWithSortby());
      expect(expectItemsRequest(http).request.params.has('sortby')).toBe(false);
    });

    test('forgets the next links when the filter changes', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2'));

      const filtered = { ...pageParams(1), filterGroups: [naamStartsWith('Am')] };
      const outOfDate = subscribe(service.getFeatures$({ ...filtered, page: 2 }));
      expect(outOfDate.error).toBeInstanceOf(DataSourceError);
      http.verify();

      subscribe(service.getFeatures$(filtered));
      const req = expectItemsRequest(http);
      expect(req.request.params.get('filter')).toBe('(CASEI(naam) LIKE CASEI(\'Am%\'))');
      req.flush(featurePage('f', 100, 'f2'));
      subscribe(service.getFeatures$({ ...filtered, page: 2 }));
      http.expectOne(`${ITEMS_URL}?cursor=f2`);
      http.verify();
    });

    test('forgets the next links when the sort changes', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http, getOgcApiCollection(), conformanceWithSortby());
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2'));

      const sorted = { ...pageParams(1), sortBy: 'naam', sortOrder: Sortorder.DESC };
      const outOfDate = subscribe(service.getFeatures$({ ...sorted, page: 2 }));
      expect(outOfDate.error).toBeInstanceOf(DataSourceError);
      http.verify();

      subscribe(service.getFeatures$(sorted));
      const req = expectItemsRequest(http);
      expect(req.request.params.get('sortby')).toBe('-naam');
      req.flush(featurePage('s', 100, 's2'));
      subscribe(service.getFeatures$({ ...sorted, page: 2 }));
      http.expectOne(`${ITEMS_URL}?cursor=s2`);
      http.verify();
    });

    test('gives the number of features as the page size of a short page with a next link, so it still has a next page', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 50, 'p2'));
      expect(outcome.result?.pageSize).toBe(50);
    });

    test('gives the total after a full last page without numberMatched, so the list has no next page', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2'));
      const page2 = subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush(featurePage('b', 100));
      expect(page2.result?.total).toBe(200);
      expect(page2.result?.pageSize).toBe(100);
    });

    test('counts the total from the pages loaded when the service returns fewer features than the limit', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 10, 'p2'));
      const page2 = subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush(featurePage('b', 10, 'p3'));
      expect(page2.result?.pageSize).toBe(10);
      expect(page2.result?.total).toBeNull();
      const page3 = subscribe(service.getFeatures$(pageParams(3)));
      http.expectOne(`${ITEMS_URL}?cursor=p3`).flush(featurePage('c', 5));
      expect(page3.result?.total).toBe(25);
      expect(page3.result?.pageSize).toBe(10);
    });

    test('gives the last page the size of the page before it when the service returns fewer features than the limit', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 10, 'p2', 20));
      const page2 = subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush(featurePage('b', 10, undefined, 20));
      expect(page2.result?.total).toBe(20);
      expect(page2.result?.pageSize).toBe(10);
    });

    test('counts the total again after going back to an earlier page', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 10, 'p2'));
      subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush(featurePage('b', 10, 'p3'));
      subscribe(service.getFeatures$(pageParams(1)));
      expectItemsRequest(http).flush(featurePage('a', 10, 'p2'));
      const page2 = subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush(featurePage('b', 7));
      expect(page2.result?.total).toBe(17);
    });

    test('gives an error for a page after the last known page, without a request', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2'));
      const outcome = subscribe(service.getFeatures$(pageParams(5)));
      expect(outcome.error).toBeInstanceOf(DataSourceError);
      http.verify();
    });

    test.each([
      [ 'another origin', 'https://other.example.com/ogc/v1/collections/gemeentegebied/items?cursor=p2' ],
      [ 'http instead of https', 'http://example.com/ogc/v1/collections/gemeentegebied/items?cursor=p2' ],
    ])('refuses a next link with %s without a request', (_, href) => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(getOgcApiFeatureCollection({ links: [nextLink('p2', href)] }));
      const outcome = subscribe(service.getFeatures$(pageParams(2)));
      expectDataSourceError(outcome.error,
        'The feature service returned a link to another address. Check the \'Proxy Base URL\' of the service.');
      http.verify();
    });

    test('gives an error for a failed next link, while the first page still works', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2'));
      const page2 = subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush({ title: 'Bad Request', detail: 'Cursor expired' }, { status: 400, statusText: 'Bad Request' });
      expectDataSourceError(page2.error, 'Cursor expired');
      const first = subscribe(service.getFeatures$(pageParams(1)));
      expectItemsRequest(http).flush(featurePage('a', 100, 'p2'));
      expect(first.result?.features.length).toBe(100);
    });

    test('keeps the columns of the first page while paging', () => {
      const { service, http } = setup();
      const page1 = subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(getOgcApiFeatureCollection({
        features: [getOgcApiFeature({ properties: { naam: 'Amersfoort', code: '0307' } })], links: [nextLink('p2')],
      }));
      const page2 = subscribe(service.getFeatures$(pageParams(2)));
      http.expectOne(`${ITEMS_URL}?cursor=p2`).flush(getOgcApiFeatureCollection({
        features: [getOgcApiFeature({ id: 'x', properties: { naam: 'Leusden', extra: 'x' } })],
      }));
      const expectedColumns = [ 'geometry', 'identificatie', 'ligt_in_provincie_naam', 'naam', 'code' ];
      expect(page1.result?.columnMetadata.map(c => c.name)).toEqual(expectedColumns);
      expect(page2.result?.columnMetadata.map(c => c.name)).toEqual(expectedColumns);
      expect(page2.result?.features[0].attributes).toEqual({ naam: 'Leusden', extra: 'x' });
    });

    test('finds a feature by __fid in the current page without a request', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(pageParams(1)));
      flushMetadata(http);
      expectItemsRequest(http).flush(getOgcApiFeatureCollection({
        features: [ getOgcApiFeature({ id: 'a.0' }), getOgcApiFeature({ id: undefined }) ],
      }));
      const outcome = subscribe(service.getFeatures$({ ...pageParams(), __fid: 'gemeentegebied.1.1' }));
      expect(outcome.result?.features).toEqual([
        expect.objectContaining({ __fid: 'gemeentegebied.1.1', geometry: 'POINT(155000 463000)' }),
      ]);
      http.verify();
    });

    test('fetches a feature by __fid that is not in the current page', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$({ ...pageParams(), __fid: 'a/1' }));
      flushMetadata(http);
      const req = http.expectOne(r => r.url === `${ITEMS_URL}/a%2F1`);
      expect(req.request.params.get('crs')).toBe(RD);
      req.flush(getOgcApiFeature({ id: 'a/1' }));
      expect(outcome.result?.features).toEqual([
        expect.objectContaining({ __fid: 'a/1', geometry: 'POINT(155000 463000)', crs: 'EPSG:28992' }),
      ]);
    });

    test('can filter the queryables, case-insensitive, and supports no sorting, jumping to a page or unique values', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getCapabilities$('ogc-1'));
      flushMetadata(http);
      expect(outcome.result).toEqual({
        sortableAttributes: [],
        filterableAttributes: [ 'identificatie', 'ligt_in_provincie_naam', 'naam' ],
        caseInsensitiveFilter: true,
        jumpToPage: false,
        uniqueValues: false,
      });
    });

    test('can sort the queryables except the geometry when the service supports sortby', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getCapabilities$('ogc-1'));
      flushMetadata(http, getOgcApiCollection(), conformanceWithSortby());
      expect(outcome.result?.sortableAttributes).toEqual([ 'identificatie', 'ligt_in_provincie_naam', 'naam' ]);
    });

    test.each([
      OGC_API_FEATURES_CONFORMANCE.FILTER,
      OGC_API_FEATURES_CONFORMANCE.FEATURES_FILTER,
      OGC_API_FEATURES_CONFORMANCE.CQL2_TEXT,
      OGC_API_FEATURES_CONFORMANCE.BASIC_CQL2,
    ])('can filter nothing without %s', conformanceClass => {
      const { service, http } = setup();
      const outcome = subscribe(service.getCapabilities$('ogc-1'));
      flushMetadata(http, getOgcApiCollection(), conformanceWithout(conformanceClass));
      expect(outcome.result?.filterableAttributes).toEqual([]);
    });

    test('filters case-sensitive only without case-insensitive comparison', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getCapabilities$('ogc-1'));
      flushMetadata(http, getOgcApiCollection(), conformanceWithout(OGC_API_FEATURES_CONFORMANCE.CASE_INSENSITIVE_COMPARISON));
      expect(outcome.result?.caseInsensitiveFilter).toBe(false);
      expect(outcome.result?.filterableAttributes).toEqual([ 'identificatie', 'ligt_in_provincie_naam', 'naam' ]);
    });

    test('can filter nothing when the metadata fails to load', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getCapabilities$('ogc-1'));
      flushMetadata(http, getOgcApiCollection({ crs: [OGC_API_CRS84] }));
      expect(outcome.error).toBeUndefined();
      expect(outcome.result?.filterableAttributes).toEqual([]);
    });

    test('offers no export formats and no unique values', async () => {
      const { service } = setup();
      expect(await firstValueFrom(service.getLayerExtractCapabilities$({ applicationId: 'app', layerId: 'ogc-1' })))
        .toEqual({ outputFormats: [] });
      expect(await firstValueFrom(service.getUniqueValues$({ applicationId: 'app', layerId: 'ogc-1', attribute: 'naam' })))
        .toEqual({ values: [], filterApplied: false });
    });
  });

});
