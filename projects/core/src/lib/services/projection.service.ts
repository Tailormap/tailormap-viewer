import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, shareReplay } from 'rxjs';
import { TAILORMAP_API_V1_SERVICE } from '@tailormap-viewer/api';
import { ProjectionsHelper } from '@tailormap-viewer/map';

/**
 * Projects coordinates, fetching the definitions of projections that are not registered yet from the API.
 */
@Injectable({
  providedIn: 'root',
})
export class ProjectionService {

  private api = inject(TAILORMAP_API_V1_SERVICE);

  private projectionLookups = new Map<string, Observable<void>>();

  /**
   * Make sure a projection is registered with proj4 and OpenLayers. If it is not registered yet, the WKT definition is
   * fetched from the API and registered. The lookup for a projection is done only once, also when it fails.
   *
   * @returns an observable that emits once the projection is registered, or errors if it is not known to the API
   */
  public ensureProjection$(projection: string): Observable<void> {
    if (ProjectionsHelper.isRegistered(projection)) {
      return of(undefined);
    }
    let lookup$ = this.projectionLookups.get(projection);
    if (!lookup$) {
      lookup$ = this.api.getProjectionWKT$(projection).pipe(
        catchError(() => of(null)),
        map(response => {
          if (response?.value) {
            ProjectionsHelper.initProjection(projection, response.value);
          }
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.projectionLookups.set(projection, lookup$);
    }
    return lookup$.pipe(
      map(() => ProjectionsHelper.ensureProjection(projection)),
    );
  }

  /**
   * Project coordinates, fetching and registering the definitions of the source and target projections from the API when
   * they are not registered yet.
   */
  public projectCoordinates$(
    coords: [number, number],
    fromProjection: string,
    toProjection: string,
  ): Observable<[number, number]> {
    return forkJoin([
      this.ensureProjection$(fromProjection),
      this.ensureProjection$(toProjection),
    ]).pipe(
      map(() => ProjectionsHelper.projectCoordinates(coords, fromProjection, toProjection)),
    );
  }

}
