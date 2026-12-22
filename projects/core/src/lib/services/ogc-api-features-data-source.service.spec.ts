import { describe, expect, test } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import {
  AttributeType, FeaturesResponseModel, getAppLayerModel, getOgcApiCollection, getOgcApiConformance, getOgcApiFeature, getOgcApiFeatureCollection,
  HiddenLayerFunctionality, LayerDetailsModel, OGC_API_CRS84, OGC_API_FEATURES_CONFORMANCE,
} from '@tailormap-viewer/api';
import { registerProjection } from '@tailormap-viewer/map';
import { OgcApiFeaturesDataSourceService } from './ogc-api-features-data-source.service';
import { DataSourceManagerService } from './data-source-manager.service';
import {
  conformanceWithout, expectDataSourceError, expectItemsRequest, flushMetadata, getOgcApiFeaturesTestProviders, naamStartsWith, ogcLayer, RD,
  SERVICE_URL, subscribe,
} from '../test-helpers/ogc-api-features.mock';

const setup = (...args: Parameters<typeof getOgcApiFeaturesTestProviders>) => {
  TestBed.configureTestingModule({ providers: getOgcApiFeaturesTestProviders(...args) });
  const service = TestBed.inject(OgcApiFeaturesDataSourceService);
  service.init();
  return {
    service,
    dataSourceManager: TestBed.inject(DataSourceManagerService),
    http: TestBed.inject(HttpTestingController),
  };
};

const featureInfoParams = { applicationId: 'app', layerId: 'ogc-1', layerName: 'Gemeentegebied', x: 155000, y: 463000, distance: 10 };

/** A service that can filter, but not on geometry. */
const conformanceWithoutSpatialFunctions = () =>
  conformanceWithout(OGC_API_FEATURES_CONFORMANCE.BASIC_SPATIAL_FUNCTIONS_PLUS, OGC_API_FEATURES_CONFORMANCE.SPATIAL_FUNCTIONS);

/** The start and the closing point of the circle of radius 10 around the click of `featureInfoParams`. */
const CIRCLE_START = 'POLYGON((155010 463000,';
const CIRCLE_END = ',155010 463000))';

describe('OgcApiFeaturesDataSourceService', () => {

  describe('layers', () => {
    test('gives visible layers with an OGC API Features source as feature info layers without attributes', async () => {
      const otherLayer = getAppLayerModel({ id: 'wms-1' });
      const hiddenLayer = getAppLayerModel({
        id: 'ogc-2', ogcApiFeatures: { url: SERVICE_URL, collectionId: 'c' }, hiddenFunctionality: [HiddenLayerFunctionality.featureInfo],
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

    test('swaps the coordinates of the click and of the features for a CRS with northing first', () => {
      registerProjection('EPSG:3034',
        '+proj=lcc +lat_1=35 +lat_2=65 +lat_0=52 +lon_0=10 +x_0=4000000 +y_0=2800000 +ellps=GRS80 +units=m +axis=neu');
      const { service, http } = setup('EPSG:3034');
      const outcome = subscribe(service.getFeatures$({ ...featureInfoParams, x: 4000000, y: 2800000 }));
      flushMetadata(http, getOgcApiCollection({ crs: ['http://www.opengis.net/def/crs/EPSG/0/3034'] }));
      const req = expectItemsRequest(http);
      expect(req.request.params.get('filter')).toContain('S_INTERSECTS(geometry,POLYGON((2800010 4000000,');
      req.flush(getOgcApiFeatureCollection({
        features: [getOgcApiFeature({ geometry: { type: 'Point', coordinates: [ 2800000, 4000000 ] } })],
      }));
      expect(outcome.result?.features[0].geometry).toBe('POINT(4000000 2800000)');
    });

    test('accepts a map CRS from the global CRS list when the collection lists #/crs', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection({ crs: [ '#/crs', OGC_API_CRS84 ] }));
      http.expectOne(`${SERVICE_URL}/collections`).flush({ collections: [], crs: [RD], links: [] });
      const req = expectItemsRequest(http);
      expect(req.request.params.get('crs')).toBe(RD);
      req.flush(getOgcApiFeatureCollection());
      expect(outcome.error).toBeUndefined();
    });

    test('refuses a map CRS that is neither in the collection nor in the global CRS list', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      flushMetadata(http, getOgcApiCollection({ crs: ['#/crs'] }));
      http.expectOne(`${SERVICE_URL}/collections`).flush({ collections: [], crs: [OGC_API_CRS84], links: [] });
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
      http.expectOne(`${SERVICE_URL}/conformance`).error(new ProgressEvent('error'));
      expectDataSourceError(outcome.error, 'The feature service could not be reached (CORS or network).');
    });

    test('gives a message when the collection is not found', () => {
      const { service, http } = setup();
      const outcome = subscribe(service.getFeatures$(featureInfoParams));
      http.expectOne(`${SERVICE_URL}/conformance`).flush(getOgcApiConformance());
      http.expectOne(`${SERVICE_URL}/collections/gemeentegebied`).flush({ status: 404, title: 'Not Found' }, { status: 404, statusText: 'Not Found' });
      http.expectOne(`${SERVICE_URL}/collections/gemeentegebied/queryables`).flush(null, { status: 404, statusText: 'Not Found' });
      expectDataSourceError(outcome.error, 'Collection gemeentegebied not found.');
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
      http.expectOne(`${SERVICE_URL}/conformance`).error(new ProgressEvent('error'));
      expectDataSourceError(outcome.error, 'The feature service could not be reached (CORS or network).');
    });
  });

});
