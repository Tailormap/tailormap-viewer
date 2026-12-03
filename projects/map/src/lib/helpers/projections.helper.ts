import { register } from 'ol/proj/proj4.js';
import { Proj4Helper } from './proj4.helper';

export class ProjectionsHelper {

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

  public static ensureProjection(projection: string) {
    if (!Proj4Helper.proj4.defs(projection)) {
      // TODO this can call out to the API to fetch the definition for a projection and register it if it is not registered,
      //      but for now we just throw an error.
      //      The API will be created as part of https://b3partners.atlassian.net/browse/HTM-2456 after the API is
      //      built, see https://b3partners.atlassian.net/browse/HTM-2455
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
