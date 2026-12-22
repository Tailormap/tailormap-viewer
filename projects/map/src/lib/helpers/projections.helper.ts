import { addProjection, get as getProjection, Projection } from 'ol/proj.js';
import { register } from 'ol/proj/proj4.js';
import { Units } from 'ol/proj/Units.js';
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

  public static isRegistered(projection: string): boolean {
    return !!Proj4Helper.proj4.defs(projection);
  }

  /**
   * Check that a projection is registered. To fetch and register a projection that is not registered yet from the API,
   * use ProjectionService.ensureProjection$() of the core module.
   */
  public static ensureProjection(projection: string) {
    if (!ProjectionsHelper.isRegistered(projection)) {
      throw new Error(`Projection "${projection}" is not registered in proj4`);
    }
  }

  public static projectCoordinates(coords: [number, number], fromProjection: string, toProjection: string): [number, number] {
    ProjectionsHelper.ensureProjection(fromProjection);
    ProjectionsHelper.ensureProjection(toProjection);
    return Proj4Helper.proj4(fromProjection, toProjection, coords);
  }

  /**
   * Whether the axis order of the projection definition puts northing or latitude first, like EPSG:3034 and EPSG:4326. Map
   * coordinates are always easting first, but some protocols (WMS 1.3.0, OGC API - Features Part 2) use the axis order of the
   * definition.
   */
  public static isNorthingFirst(projection: string): boolean {
    return getProjection(projection)?.getAxisOrientation().startsWith('n') ?? false;
  }

  private static registerProjection(projection: string, definition: string) {
    if (Proj4Helper.proj4.defs(projection) || !definition) {
      return;
    }
    Proj4Helper.proj4.defs(projection, definition);
    const def = Proj4Helper.proj4.defs(projection);
    if (def.axis && def.axis !== 'enu') {
      // OpenLayers always uses x = east and y = north for coordinates, like it does for EPSG:4326. Keep the axis order of
      // the definition (e.g. northing first for EPSG:3034) only in the OpenLayers projection, so ImageWMS and TileWMS
      // swap the BBOX for WMS 1.3.0 requests. proj4 would otherwise swap the coordinates of every transformation.
      // register() skips codes that already have an OpenLayers projection, but still adds the transformations.
      const axisOrientation = def.axis;
      // proj4.defs() returns the stored definition: let proj4 transform with x = east and y = north
      def.axis = 'enu';
      addProjection(new Projection({
        code: projection,
        axisOrientation,
        units: def.units as Units | undefined,
        metersPerUnit: def.to_meter,
      }));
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
