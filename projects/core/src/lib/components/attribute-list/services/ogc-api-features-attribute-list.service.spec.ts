import { describe, expect, test, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import {
  FeaturesResponseModel, getAppLayerModel, getOgcApiCollection, getOgcApiFeature, getOgcApiFeatureCollection, HiddenLayerFunctionality,
  OGC_API_CRS84, OGC_API_FEATURES_CONFORMANCE, Sortorder,
} from '@tailormap-viewer/api';
import { OgcApiFeaturesAttributeListService } from './ogc-api-features-attribute-list.service';
import { DataSourceError } from '../../../models/data-source-error.model';
import { AttributeListManagerService } from './attribute-list-manager.service';
import { AttributeListSourceModel } from '../models/attribute-list-source.model';
import {
  conformanceWithout, conformanceWithSortby, expectDataSourceError, expectItemsRequest, flushMetadata, getOgcApiFeaturesTestProviders, ITEMS_URL,
  naamStartsWith, ogcLayer, RD, SERVICE_URL, subscribe,
} from '../../../test-helpers/ogc-api-features.mock';

const setup = (...args: Parameters<typeof getOgcApiFeaturesTestProviders>) => {
  const addAttributeListSource = vi.fn<(source: AttributeListSourceModel) => void>();
  TestBed.configureTestingModule({
    providers: [
      ...getOgcApiFeaturesTestProviders(...args),
      { provide: AttributeListManagerService, useValue: { addAttributeListSource } },
    ],
  });
  const service = TestBed.inject(OgcApiFeaturesAttributeListService);
  service.init();
  return {
    service,
    attributeListSource: addAttributeListSource.mock.calls[0][0],
    http: TestBed.inject(HttpTestingController),
  };
};

const pageParams = (page?: number) => ({ applicationId: 'app', layerId: 'ogc-1', layerName: 'Gemeentegebied', page });

const nextLink = (cursor: string, href = `${ITEMS_URL}?cursor=${cursor}`) => ({ rel: 'next', type: 'application/geo+json', href });

/** A page of `count` features with ids `{prefix}.0` and so on. */
const featurePage = (prefix: string, count: number, next?: string, numberMatched?: number) => getOgcApiFeatureCollection({
  features: Array.from({ length: count }, (_, i) => getOgcApiFeature({ id: `${prefix}.${i}` })),
  numberReturned: count,
  numberMatched,
  links: next ? [nextLink(next)] : [],
});

describe('OgcApiFeaturesAttributeListService', () => {

  test('gives a tab for each visible layer with an OGC API Features source, unless the attribute list is hidden for it', async () => {
    const hiddenLayer = getAppLayerModel({
      id: 'ogc-2', ogcApiFeatures: { url: SERVICE_URL, collectionId: 'c' }, hiddenFunctionality: [HiddenLayerFunctionality.attributeList],
    });
    const { attributeListSource } = setup('EPSG:28992', [ ogcLayer, getAppLayerModel({ id: 'wms-1' }), hiddenLayer ]);
    expect(attributeListSource.id).toBe('tm-ogc-api-features');
    expect(await firstValueFrom(attributeListSource.tabs$)).toEqual([{ id: 'ogc-1', label: 'Gemeenten' }]);
  });

  describe('paging', () => {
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
  });

  describe('filter and sort', () => {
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
  });

  describe('single feature', () => {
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
  });

  describe('capabilities', () => {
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
