import { register } from 'ol/proj/proj4.js';
import { Proj4Helper } from './proj4.helper';
import { catchError, finalize, map, Observable, of, shareReplay } from 'rxjs';
import { TailormapApiV1ServiceModel } from '@tailormap-viewer/api';

export class ProjectionsHelper {

  private static pendingProjectionRequests = new Map<string, Observable<boolean>>();

  public static initProjection(
    projection: string,
    definition: string,
    projectionAliases?: string[],
  ) {
    ProjectionsHelper.registerProjection(projection, definition);
    (projectionAliases || []).forEach(alias => {
      ProjectionsHelper.registerProjection(alias, definition);
    });
    register(Proj4Helper.proj4);
  }

  /**
   * Make sure a projection is registered with proj4 and OpenLayers. If it is not registered yet, the WKT definition is
   * fetched from the API and registered. Concurrent requests for the same projection share a single API call.
   *
   * @returns an observable emitting true when the projection is (now) registered, false if it could not be fetched
   */
  public static ensureProjection$(projection: string, api: TailormapApiV1ServiceModel): Observable<boolean> {
    if (Proj4Helper.proj4.defs(projection)) {
      return of(true);
    }
    const pending = ProjectionsHelper.pendingProjectionRequests.get(projection);
    if (pending) {
      return pending;
    }
    const request$ = api.getProjectionWKT$(projection).pipe(
      map(response => {
        if (!response?.value) {
          return false;
        }
        ProjectionsHelper.initProjection(projection, response.value);
        return !!Proj4Helper.proj4.defs(projection);
      }),
      catchError(() => of(false)),
      finalize(() => ProjectionsHelper.pendingProjectionRequests.delete(projection)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    ProjectionsHelper.pendingProjectionRequests.set(projection, request$);
    return request$;
  }

  /**
   * Synchronously check a projection is registered. Use ensureProjection$() first to fetch and register an unknown
   * projection from the API.
   */
  public static ensureProjection(projection: string) {
    if (!Proj4Helper.proj4.defs(projection)) {
      throw new Error(`Projection "${projection}" is not registered in proj4`);
    }
  }

  public static projectCoordinates(coords: [number, number], fromProjection: string, toProjection: string): [number, number] {
    ProjectionsHelper.ensureProjection(fromProjection);
    ProjectionsHelper.ensureProjection(toProjection);
    return Proj4Helper.proj4(fromProjection, toProjection, coords);
  }

  private static registerProjection(projection: string, definition: string) {
    if (!Proj4Helper.proj4.defs(projection) && !!definition) {
      Proj4Helper.proj4.defs(projection, definition);
    }
  }

  public static needsSphericalMeasurements(projection: string) {
    const def = Proj4Helper.proj4.defs(projection);
    if (!def) {
      return false;
    }
    return (def.sphere || def.projName === 'longlat' || def.projName === 'merc');
  }

}

/**
 * Register a projection definition (proj4 string or WKT) with proj4 and OpenLayers, so features can be transformed from and to it.
 * An already registered code keeps its existing definition.
 */
export const registerProjection = (code: string, definition: string) => ProjectionsHelper.initProjection(code, definition);
