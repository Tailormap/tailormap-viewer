import { beforeEach, describe, expect, test } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OgcApiFeaturesService } from './ogc-api-features.service';
import {
  getOgcApiCollection, getOgcApiConformance, getOgcApiFeature, getOgcApiFeatureCollection, getPdokGemeentegebiedQueryables,
} from '../mock-data/ogc-api-features.mock-data';
import { OGC_API_CRS84 } from '../models/ogc-api-features';

const URL = 'https://example.com/ogc/v1';
const RD = 'http://www.opengis.net/def/crs/EPSG/0/28992';

describe('OgcApiFeaturesService', () => {

  let service: OgcApiFeaturesService;
  let httpController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ provideHttpClient(), provideHttpClientTesting() ],
    });
    service = TestBed.inject(OgcApiFeaturesService);
    httpController = TestBed.inject(HttpTestingController);
  });

  test('gets the conformance with a JSON Accept header and without credentials', () => {
    let result: unknown;
    service.getConformance$(URL).subscribe(r => result = r);
    const req = httpController.expectOne(`${URL}/conformance`);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Accept')).toBe('application/json');
    expect(req.request.withCredentials).toBe(false);
    req.flush(getOgcApiConformance());
    expect(result).toEqual(getOgcApiConformance());
  });

  test('caches the conformance per URL', () => {
    const results: unknown[] = [];
    service.getConformance$(URL).subscribe(r => results.push(r));
    httpController.expectOne(`${URL}/conformance`).flush(getOgcApiConformance());
    service.getConformance$(URL).subscribe(r => results.push(r));
    httpController.expectNone(`${URL}/conformance`);
    expect(results).toHaveLength(2);
    service.getConformance$('https://other.example.com').subscribe();
    httpController.expectOne('https://other.example.com/conformance');
  });

  test('tries a failed request again on the next use', () => {
    let error: unknown;
    service.getConformance$(URL).subscribe({ error: e => error = e });
    httpController.expectOne(`${URL}/conformance`).flush(null, { status: 500, statusText: 'Server error' });
    expect(error).toBeTruthy();
    let result: unknown;
    service.getConformance$(URL).subscribe(r => result = r);
    httpController.expectOne(`${URL}/conformance`).flush(getOgcApiConformance());
    expect(result).toEqual(getOgcApiConformance());
  });

  test('gets the collections, cached', () => {
    service.getCollections$(URL).subscribe();
    const req = httpController.expectOne(`${URL}/collections`);
    expect(req.request.headers.get('Accept')).toBe('application/json');
    req.flush({ collections: [], crs: [OGC_API_CRS84], links: [] });
    service.getCollections$(URL).subscribe();
    httpController.expectNone(`${URL}/collections`);
  });

  test('gets a collection with an encoded collection id, cached', () => {
    service.getCollection$(URL, 'ws:layer').subscribe();
    const req = httpController.expectOne(`${URL}/collections/ws%3Alayer`);
    expect(req.request.headers.get('Accept')).toBe('application/json');
    req.flush(getOgcApiCollection());
    service.getCollection$(URL, 'ws:layer').subscribe();
    httpController.expectNone(`${URL}/collections/ws%3Alayer`);
  });

  test('gets the queryables with a JSON Schema Accept header', () => {
    let result: unknown;
    service.getQueryables$(URL, 'gemeentegebied').subscribe(r => result = r);
    const req = httpController.expectOne(`${URL}/collections/gemeentegebied/queryables`);
    expect(req.request.headers.get('Accept')).toBe('application/schema+json, application/json');
    req.flush(getPdokGemeentegebiedQueryables());
    expect(result).toEqual(getPdokGemeentegebiedQueryables());
  });

  test('gives no queryables when the service has no queryables endpoint', () => {
    let result: unknown;
    service.getQueryables$(URL, 'gemeentegebied').subscribe(r => result = r);
    httpController.expectOne(`${URL}/collections/gemeentegebied/queryables`).flush(null, { status: 404, statusText: 'Not found' });
    expect(result).toEqual({ properties: {} });
  });

  test('passes other queryables errors on', () => {
    let error: unknown;
    service.getQueryables$(URL, 'gemeentegebied').subscribe({ error: e => error = e });
    httpController.expectOne(`${URL}/collections/gemeentegebied/queryables`).flush(null, { status: 500, statusText: 'Server error' });
    expect(error).toBeTruthy();
  });

  test('sends a filter as CQL2 text', () => {
    service.getItems$({ url: URL, collectionId: 'gemeentegebied', limit: 10, filter: 'CASEI(naam) LIKE CASEI(\'Am%\')' }).subscribe();
    const req = httpController.expectOne(r => r.url === `${URL}/collections/gemeentegebied/items`);
    expect(req.request.params.get('filter')).toBe('CASEI(naam) LIKE CASEI(\'Am%\')');
    expect(req.request.params.get('filter-lang')).toBe('cql2-text');
    expect(req.request.params.has('filter-crs')).toBe(false);
    req.flush(getOgcApiFeatureCollection());
  });

  test('sends the sort as sortby', () => {
    service.getItems$({ url: URL, collectionId: 'gemeentegebied', limit: 10, sortby: '-naam' }).subscribe();
    const req = httpController.expectOne(r => r.url === `${URL}/collections/gemeentegebied/items`);
    expect(req.request.params.get('sortby')).toBe('-naam');
    req.flush(getOgcApiFeatureCollection());
  });

  test('gets items in a bbox', () => {
    let result: unknown;
    service.getItems$({ url: URL, collectionId: 'ws:layer', limit: 10, crs: RD, bbox: [ 1, 2, 3, 4 ], bboxCrs: RD })
      .subscribe(r => result = r);
    const req = httpController.expectOne(r => r.url === `${URL}/collections/ws%3Alayer/items`);
    expect(req.request.headers.get('Accept')).toBe('application/geo+json');
    expect(req.request.params.get('limit')).toBe('10');
    expect(req.request.params.get('crs')).toBe(RD);
    expect(req.request.params.get('bbox')).toBe('1,2,3,4');
    expect(req.request.params.get('bbox-crs')).toBe(RD);
    expect(req.request.params.has('filter-crs')).toBe(false);
    expect(req.request.params.has('filter')).toBe(false);
    expect(req.request.params.has('filter-lang')).toBe(false);
    expect(req.request.params.has('sortby')).toBe(false);
    expect(req.request.params.has('f')).toBe(false);
    req.flush(getOgcApiFeatureCollection());
    expect(result).toEqual(getOgcApiFeatureCollection());
  });

  test('does not cache items', () => {
    service.getItems$({ url: URL, collectionId: 'c', limit: 10 }).subscribe();
    httpController.expectOne(r => r.url === `${URL}/collections/c/items`).flush(getOgcApiFeatureCollection());
    service.getItems$({ url: URL, collectionId: 'c', limit: 10 }).subscribe();
    httpController.expectOne(r => r.url === `${URL}/collections/c/items`);
  });

  test('gets a single item', () => {
    let result: unknown;
    service.getItem$(URL, 'ws:layer', 'layer/1', RD).subscribe(r => result = r);
    const req = httpController.expectOne(r => r.url === `${URL}/collections/ws%3Alayer/items/layer%2F1`);
    expect(req.request.headers.get('Accept')).toBe('application/geo+json');
    expect(req.request.params.get('crs')).toBe(RD);
    req.flush(getOgcApiFeature());
    expect(result).toEqual(getOgcApiFeature());
  });

  test('gets items by a link as is, not cached', () => {
    const next = `${URL}/collections/c/items?limit=10&cursor=abc`;
    let result: unknown;
    service.getItemsByUrl$(next).subscribe(r => result = r);
    const req = httpController.expectOne(next);
    expect(req.request.headers.get('Accept')).toBe('application/geo+json');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(getOgcApiFeatureCollection());
    expect(result).toEqual(getOgcApiFeatureCollection());
    service.getItemsByUrl$(next).subscribe();
    httpController.expectOne(next);
  });

});
