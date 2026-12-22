import { expect } from 'vitest';
import { EnvironmentProviders, Provider } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Observable } from 'rxjs';
import { provideMockStore } from '@ngrx/store/testing';
import {
  AppLayerModel, FilterConditionEnum, getAppLayerModel, getOgcApiCollection, getOgcApiConformance, getPdokGemeentegebiedQueryables,
  OGC_API_FEATURES_CONFORMANCE,
} from '@tailormap-viewer/api';
import { getFilterGroup } from '@tailormap-viewer/shared';
import { getMapServiceMock } from './map-service.mock';
import { selectLayers, selectOrderedVisibleLayersWithServices } from '../map/state/map.selectors';
import { DataSourceError } from '../models/data-source-error.model';

export const SERVICE_URL = 'https://example.com/ogc/v1';
export const ITEMS_URL = `${SERVICE_URL}/collections/gemeentegebied/items`;
export const RD = 'http://www.opengis.net/def/crs/EPSG/0/28992';

export const ogcLayer = getAppLayerModel({
  id: 'ogc-1', title: 'Gemeenten', layerName: 'Gemeentegebied', ogcApiFeatures: { url: SERVICE_URL, collectionId: 'gemeentegebied' },
});

/**
 * @param projectionCode The map projection.
 * @param layers All layers of the application.
 * @param visibleLayers What the visible layers with services selector gives; that selector leaves out user layers.
 */
export const getOgcApiFeaturesTestProviders = (
  projectionCode = 'EPSG:28992',
  layers: AppLayerModel[] = [ogcLayer],
  visibleLayers = layers,
): Array<Provider | EnvironmentProviders> => [
  provideHttpClient(),
  provideHttpClientTesting(),
  provideMockStore({
    selectors: [
      { selector: selectLayers, value: layers },
      { selector: selectOrderedVisibleLayersWithServices, value: visibleLayers },
    ],
  }),
  getMapServiceMock(null, projectionCode).provider,
];

export const flushMetadata = (
  http: HttpTestingController,
  collection = getOgcApiCollection(),
  conformance = getOgcApiConformance(),
  queryables = getPdokGemeentegebiedQueryables(),
) => {
  http.expectOne(`${SERVICE_URL}/conformance`).flush(conformance);
  http.expectOne(`${SERVICE_URL}/collections/gemeentegebied`).flush(collection);
  http.expectOne(`${SERVICE_URL}/collections/gemeentegebied/queryables`).flush(queryables);
};

export const conformanceWithout = (...classes: string[]) =>
  getOgcApiConformance({ conformsTo: getOgcApiConformance().conformsTo.filter(c => !classes.includes(c)) });

export const conformanceWithSortby = () =>
  getOgcApiConformance({ conformsTo: [ ...getOgcApiConformance().conformsTo, OGC_API_FEATURES_CONFORMANCE.SORTBY ] });

/** A case-insensitive "begins with" filter on `naam` for a layer. */
export const naamStartsWith = (value: string, layerId = 'ogc-1') => {
  const group = getFilterGroup();
  return {
    ...group,
    id: `${layerId}-${value}`,
    layerIds: [layerId],
    filters: [{ ...group.filters[0], attribute: 'naam', condition: FilterConditionEnum.STRING_STARTS_WITH_KEY, value: [value] }],
  };
};

export const expectItemsRequest = (http: HttpTestingController): TestRequest =>
  http.expectOne(r => r.url === ITEMS_URL);

/** Subscribes and returns a getter for the result or the error. */
export const subscribe = <T>(observable$: Observable<T>) => {
  const outcome: { result?: T; error?: unknown } = {};
  observable$.subscribe({ next: r => outcome.result = r, error: e => outcome.error = e });
  return outcome;
};

export const expectDataSourceError = (error: unknown, message: string) => {
  expect(error).toBeInstanceOf(DataSourceError);
  expect((error as DataSourceError).message).toBe(message);
};
