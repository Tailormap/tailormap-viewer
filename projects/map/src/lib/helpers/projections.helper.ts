import { register } from 'ol/proj/proj4.js';
import { Proj4Helper } from './proj4.helper';
import { catchError, forkJoin, map, Observable, of, shareReplay } from 'rxjs';
import { TailormapApiV1ServiceModel } from '@tailormap-viewer/api';

export class ProjectionsHelper {

  private static projectionLookups = new Map<string, Observable<boolean>>();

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
   * fetched from the API and registered. The lookup for a projection is done only once, also when it fails.
   *
   * @returns an observable that emits once the projection is registered, or errors if it is not known to the API
   */
  public static ensureProjection$(projection: string, api: TailormapApiV1ServiceModel): Observable<void> {
    if (Proj4Helper.proj4.defs(projection)) {
      return of(undefined);
    }
    let lookup$ = ProjectionsHelper.projectionLookups.get(projection);
    if (!lookup$) {
      lookup$ = api.getProjectionWKT$(projection).pipe(
        catchError(() => of(null)),
        map(response => {
          if (response?.value) {
            ProjectionsHelper.initProjection(projection, response.value);
          }
          return !!Proj4Helper.proj4.defs(projection);
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      ProjectionsHelper.projectionLookups.set(projection, lookup$);
    }
    return lookup$.pipe(
      map(registered => {
        if (!registered) {
          throw new Error(`Projection "${projection}" is not registered in proj4`);
        }
      }),
    );
  }

  /**
   * Project coordinates, fetching and registering the definitions of the source and target projections from the API when
   * they are not registered yet.
   */
  public static projectCoordinates$(
    coords: [number, number],
    fromProjection: string,
    toProjection: string,
    api: TailormapApiV1ServiceModel,
  ): Observable<[number, number]> {
    return forkJoin([
      ProjectionsHelper.ensureProjection$(fromProjection, api),
      ProjectionsHelper.ensureProjection$(toProjection, api),
    ]).pipe(
      map(() => Proj4Helper.proj4(fromProjection, toProjection, coords)),
    );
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
