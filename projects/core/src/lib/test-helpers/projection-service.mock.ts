import { Injector, Provider } from '@angular/core';
import { throwError } from 'rxjs';
import { TAILORMAP_API_V1_SERVICE, TailormapApiV1ServiceModel } from '@tailormap-viewer/api';
import { ProjectionService } from '../services/projection.service';

// An API that knows no projections, so only the projections registered with proj4 can be used
const noProjectionsApi = {
  getProjectionWKT$: () => throwError(() => new Error('Not found')),
} as unknown as TailormapApiV1ServiceModel;

/**
 * Provides a ProjectionService with an API that knows no projections, for tests that do not provide the API.
 */
export const projectionServiceProvider: Provider = {
  provide: ProjectionService,
  useFactory: () => Injector.create({
    providers: [ ProjectionService, { provide: TAILORMAP_API_V1_SERVICE, useValue: noProjectionsApi }],
  }).get(ProjectionService),
};
