import { describe, expect, test } from 'vitest';
import { CoordinateHelper } from './coordinate.helper';
import { registerProjection } from './projections.helper';

describe('CoordinateHelper', () => {

  test('projects to a known target projection that is not the map projection', () => {
    // eslint-disable-next-line max-len
    const wkt = 'PROJCS["Amersfoort / RD New", GEOGCS["Amersfoort", DATUM["Amersfoort", SPHEROID["Bessel 1841", 6377397.155, 299.1528128, AUTHORITY["EPSG","7004"]], TOWGS84[565.2369, 50.0087, 465.658, -0.40685733032239757, 0.3507326765425626, -1.8703473836067956, 4.0812], AUTHORITY["EPSG","6289"]], PRIMEM["Greenwich", 0.0, AUTHORITY["EPSG","8901"]], UNIT["degree", 0.017453292519943295], AXIS["Geodetic latitude", NORTH], AXIS["Geodetic longitude", EAST], AUTHORITY["EPSG","4289"]], PROJECTION["Oblique_Stereographic", AUTHORITY["EPSG","9809"]], PARAMETER["central_meridian", 5.387638888888891], PARAMETER["latitude_of_origin", 52.15616055555556], PARAMETER["scale_factor", 0.9999079], PARAMETER["false_easting", 155000.0], PARAMETER["false_northing", 463000.0], UNIT["m", 1.0], AXIS["Easting", EAST], AXIS["Northing", NORTH], AUTHORITY["EPSG","28992"]]';
    registerProjection('EPSG:28992', wkt);
    const rdCoordinates = CoordinateHelper.projectCoordinates(
      [ 5.38720621, 52.1551744 ],
      'EPSG:4326',
      'EPSG:28992',
    );

    expect(Math.abs(rdCoordinates[0] - 155000)).toBeLessThan(1);
    expect(Math.abs(rdCoordinates[1] - 463000)).toBeLessThan(1);
  });

  test('reports an unregistered source or target projection', () => {
    expect(() => CoordinateHelper.projectCoordinates([ 0, 0 ], 'TEST:missing-source', 'EPSG:4326'))
      .toThrow('Projection "TEST:missing-source" is not registered in proj4');
    expect(() => CoordinateHelper.projectCoordinates([ 0, 0 ], 'EPSG:4326', 'TEST:missing-target'))
      .toThrow('Projection "TEST:missing-target" is not registered in proj4');
  });

});
