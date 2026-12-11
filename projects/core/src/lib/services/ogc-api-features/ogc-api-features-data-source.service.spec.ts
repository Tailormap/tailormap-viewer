import { describe, expect, test } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { provideMockStore } from '@ngrx/store/testing';
import {
  AppLayerModel, AttributeType, FeaturesResponseModel, getAppLayerModel, getOgcApiCollection, getOgcApiConformance, getOgcApiFeature,
  getOgcApiFeatureCollection, getPdokGemeentegebiedQueryables, HiddenLayerFunctionality, LayerDetailsModel, OGC_API_FEATURES_CONFORMANCE,
} from '@tailormap-viewer/api';
import { OgcApiFeaturesDataSourceService } from './ogc-api-features-data-source.service';
import { DataSourceManagerService } from '../data-source-manager.service';
import { getMapServiceMock } from '../../test-helpers/map-service.mock';
import { selectLayers, selectOrderedVisibleLayersWithServices } from '../../map/state/map.selectors';
import { DataSourceError } from '../../models/data-source-error.model';
import { ExtendedAppLayerModel } from '../../map/models';

const URL = 'https://example.com/ogc/v1';
const RD = 'http://www.opengis.net/def/crs/EPSG/0/28992';

const ogcLayer = getAppLayerModel({
  id: 'ogc-1', title: 'Gemeenten', layerName: 'Gemeentegebied', ogcApiFeatures: { url: URL, collectionId: 'gemeentegebied' },
});

/**
 * @param visibleLayers What the visible layers with services selector gives; that selector leaves out user layers.
 */
const setup = (projectionCode = 'EPSG:28992', layers: AppLayerModel[] = [ogcLayer], visibleLayers = layers) => {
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
    ],
  });
  const service = TestBed.inject(OgcApiFeaturesDataSourceService);
  service.init();
  return {
    service,
    dataSourceManager: TestBed.inject(DataSourceManagerService),
    http: TestBed.inject(HttpTestingController),
  };
};

const featureInfoParams = { applicationId: 'app', layerId: 'ogc-1', layerName: 'Gemeentegebied', x: 155000, y: 463000, distance: 10 };

const flushMetadata = (http: HttpTestingController, collection = getOgcApiCollection(), conformance = getOgcApiConformance()) => {
  http.expectOne(`${URL}/conformance`).flush(conformance);
  http.expectOne(`${URL}/collections/gemeentegebied`).flush(collection);
  http.expectOne(`${URL}/collections/gemeentegebied/queryables`).flush(getPdokGemeentegebiedQueryables());
};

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
    test('requests the features in a bbox around the click in the map CRS', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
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

    test('sends EPSG:4326 as CRS84', () => {
      const { service, http } = setup('EPSG:4326');
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http);
      const req = expectItemsRequest(http);
      expect(req.request.params.get('crs')).toBe('http://www.opengis.net/def/crs/OGC/1.3/CRS84');
      expect(req.request.params.get('bbox-crs')).toBe('http://www.opengis.net/def/crs/OGC/1.3/CRS84');
    });

    test('sends no CRS parameters to a CRS84 service without Part 2 in an EPSG:4326 map', () => {
      const { service, http } = setup('EPSG:4326');
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection({ crs: undefined }), getOgcApiConformance({
        conformsTo: getOgcApiConformance().conformsTo.filter(c => c !== OGC_API_FEATURES_CONFORMANCE.CRS),
      }));
      const req = expectItemsRequest(http);
      expect(req.request.params.has('crs')).toBe(false);
      expect(req.request.params.has('bbox-crs')).toBe(false);
    });

    test('sends the CRS parameters when the collection lists the map CRS, also without the Part 2 conformance class', () => {
      const { service, http } = setup();
      subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection(), getOgcApiConformance({ conformsTo: [] }));
      const req = expectItemsRequest(http);
      expect(req.request.params.get('crs')).toBe(RD);
      expect(req.request.params.get('bbox-crs')).toBe(RD);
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
      expectItemsRequest(http).flush('<html>error</html>', { status: 500, statusText: 'Server Error' });
      expectDataSourceError(outcome.error, 'Failed to load features from the feature service.');
    });

    test('gives the same messages for the layer details', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getLayerDetails$({ applicationId: 'app', layerId: 'ogc-1', layerName: 'Gemeentegebied' }));
      http.expectOne(`${URL}/conformance`).error(new ProgressEvent('error'));
      expectDataSourceError(outcome.error, 'The feature service could not be reached (CORS or network).');
    });
  });

});
