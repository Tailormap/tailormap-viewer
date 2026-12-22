import { inject, Service } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { catchError, map, Observable, of, shareReplay, throwError } from 'rxjs';
import {
  OgcApiCollectionModel, OgcApiCollectionsModel, OgcApiConformanceModel, OgcApiFeatureCollectionModel, OgcApiFeatureModel, OgcApiGetItemsParams,
  OgcApiQueryablesModel,
} from '../models/ogc-api-features';

/**
 * Uses `Accept` headers rather than `f=json`, because the `f` values differ per server. The metadata is cached for as long as the page
 * is open; a failed request isn't cached.
 */
@Service()
export class OgcApiFeaturesService {

  private static readonly JSON = 'application/json';
  private static readonly GEOJSON = 'application/geo+json';
  private static readonly JSON_SCHEMA = 'application/schema+json, application/json';

  private http = inject(HttpClient);
  private cache = new Map<string, Observable<unknown>>();

  public getConformance$(url: string): Observable<OgcApiConformanceModel> {
    return this.getCached$(`${url}/conformance`, OgcApiFeaturesService.JSON);
  }

  public getCollections$(url: string): Observable<OgcApiCollectionsModel> {
    return this.getCached$(`${url}/collections`, OgcApiFeaturesService.JSON);
  }

  public getCollection$(url: string, collectionId: string): Observable<OgcApiCollectionModel> {
    return this.getCached$(OgcApiFeaturesService.getCollectionUrl(url, collectionId), OgcApiFeaturesService.JSON);
  }

  /** Queryables are optional, so a service without the endpoint (404) or a schema without `properties` gives an empty list. */
  public getQueryables$(url: string, collectionId: string): Observable<OgcApiQueryablesModel> {
    const queryablesUrl = `${OgcApiFeaturesService.getCollectionUrl(url, collectionId)}/queryables`;
    return this.getCached$<OgcApiQueryablesModel>(queryablesUrl, OgcApiFeaturesService.JSON_SCHEMA, error => {
      return error instanceof HttpErrorResponse && error.status === 404 ? of({ properties: {} }) : throwError(() => error);
    }).pipe(map(queryables => ({ ...queryables, properties: queryables.properties ?? {} })));
  }

  public getItems$(params: OgcApiGetItemsParams): Observable<OgcApiFeatureCollectionModel> {
    let httpParams = new HttpParams().set('limit', params.limit);
    if (params.crs) {
      httpParams = httpParams.set('crs', params.crs);
    }
    if (params.bbox) {
      httpParams = httpParams.set('bbox', params.bbox.join(','));
      if (params.bboxCrs) {
        httpParams = httpParams.set('bbox-crs', params.bboxCrs);
      }
    }
    if (params.filter) {
      httpParams = httpParams.set('filter', params.filter).set('filter-lang', 'cql2-text');
      if (params.filterCrs) {
        httpParams = httpParams.set('filter-crs', params.filterCrs);
      }
    }
    if (params.sortby) {
      httpParams = httpParams.set('sortby', params.sortby);
    }
    return this.http.get<OgcApiFeatureCollectionModel>(OgcApiFeaturesService.getItemsUrl(params.url, params.collectionId), {
      params: httpParams,
      headers: OgcApiFeaturesService.getHeaders(OgcApiFeaturesService.GEOJSON),
    });
  }

  /** For a link from an earlier response, such as a `next` link. Check the origin of the link before calling this. */
  public getItemsByUrl$(href: string): Observable<OgcApiFeatureCollectionModel> {
    return this.http.get<OgcApiFeatureCollectionModel>(href, { headers: OgcApiFeaturesService.getHeaders(OgcApiFeaturesService.GEOJSON) });
  }

  public getItem$(url: string, collectionId: string, featureId: string, crs?: string): Observable<OgcApiFeatureModel> {
    const itemUrl = `${OgcApiFeaturesService.getCollectionUrl(url, collectionId)}/items/${encodeURIComponent(featureId)}`;
    return this.http.get<OgcApiFeatureModel>(itemUrl, {
      params: crs ? new HttpParams().set('crs', crs) : undefined,
      headers: OgcApiFeaturesService.getHeaders(OgcApiFeaturesService.GEOJSON),
    });
  }

  private getCached$<T>(requestUrl: string, accept: string, handleError?: (error: unknown) => Observable<T>): Observable<T> {
    const cached = this.cache.get(requestUrl);
    if (cached) {
      return cached as Observable<T>;
    }
    let request$ = this.http.get<T>(requestUrl, { headers: OgcApiFeaturesService.getHeaders(accept) });
    if (handleError) {
      request$ = request$.pipe(catchError(handleError));
    }
    const shared$ = request$.pipe(
      catchError(error => {
        this.cache.delete(requestUrl);
        return throwError(() => error);
      }),
      shareReplay(1),
    );
    this.cache.set(requestUrl, shared$);
    return shared$;
  }

  public static getItemsUrl(url: string, collectionId: string): string {
    return `${OgcApiFeaturesService.getCollectionUrl(url, collectionId)}/items`;
  }

  private static getCollectionUrl(url: string, collectionId: string): string {
    return `${url}/collections/${encodeURIComponent(collectionId)}`;
  }

  private static getHeaders(accept: string): HttpHeaders {
    return new HttpHeaders().set('Accept', accept);
  }

}
