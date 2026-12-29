import { describe, test, expect } from 'vitest';
import { get as getProjection, transform } from 'ol/proj.js';
import { ImageWMS } from 'ol/source.js';
import { ProjectionsHelper, registerProjection } from './projections.helper';

describe('ensureProjection', () => {

  test('accepts a built-in proj4 projection', () => {
    expect(() => ProjectionsHelper.ensureProjection('EPSG:4326')).not.toThrow();
  });

  test('accepts a registered projection and alias', () => {
    ProjectionsHelper.initProjection('TEST:ensure-projection', '+proj=longlat +datum=WGS84', ['TEST:ensure-alias']);
    expect(() => ProjectionsHelper.ensureProjection('TEST:ensure-projection')).not.toThrow();
    expect(() => ProjectionsHelper.ensureProjection('TEST:ensure-alias')).not.toThrow();
  });

  test('throws an informative error for an unregistered projection', () => {
    expect(() => ProjectionsHelper.ensureProjection('TEST:missing-projection'))
      .toThrow('Projection "TEST:missing-projection" is not registered in proj4');
  });

});

describe('registerProjection', () => {

  test('registers a WKT definition so OpenLayers can transform with it', () => {
    // eslint-disable-next-line max-len
    const wkt = 'PROJCS["ETRS89 / UTM zone 31N",GEOGCS["ETRS89",DATUM["European_Terrestrial_Reference_System_1989",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",3],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",0],UNIT["metre",1]]';
    registerProjection('EPSG:25831', wkt);
    expect(getProjection('EPSG:25831')).not.toBeNull();
    const [ x, y ] = transform([ 3, 0 ], 'EPSG:4326', 'EPSG:25831');
    expect(x).toBeCloseTo(500000, 0);
    expect(y).toBeCloseTo(0, 0);
  });

});

describe('registerProjection with northing first axis order', () => {

  // eslint-disable-next-line max-len
  const wkt3034 = 'PROJCS["ETRS89-extended / LCC Europe", GEOGCS["ETRS89", DATUM["European Terrestrial Reference System 1989", SPHEROID["GRS 1980", 6378137.0, 298.257222101, AUTHORITY["EPSG","7019"]], TOWGS84[0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0], AUTHORITY["EPSG","6258"]], PRIMEM["Greenwich", 0.0, AUTHORITY["EPSG","8901"]], UNIT["degree", 0.017453292519943295], AXIS["Geodetic latitude", NORTH], AXIS["Geodetic longitude", EAST], AUTHORITY["EPSG","4258"]], PROJECTION["Lambert_Conformal_Conic_2SP", AUTHORITY["EPSG","9802"]], PARAMETER["central_meridian", 10.0], PARAMETER["latitude_of_origin", 52.0], PARAMETER["standard_parallel_1", 65.0], PARAMETER["false_easting", 4000000.0], PARAMETER["false_northing", 2800000.0], PARAMETER["scale_factor", 1.0], PARAMETER["standard_parallel_2", 35.0], UNIT["m", 1.0], AXIS["Northing", NORTH], AXIS["Easting", EAST], AUTHORITY["EPSG","3034"]]';
  registerProjection('EPSG:3034', wkt3034);

  const getBbox = (version: string) => {
    const source = new ImageWMS({ url: 'https://example.com/wms', params: { LAYERS: 'test', VERSION: version } });
    const url = source.getFeatureInfoUrl([ 4000000, 2800000 ], 1, 'EPSG:3034', { INFO_FORMAT: 'application/json' });
    const bbox = new URL(url || '').searchParams.get('BBOX')?.split(',').map(Number) || [];
    // The center of the BBOX, in the axis order of the request
    return [ (bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2 ];
  };

  test('keeps the axis order in the OpenLayers projection', () => {
    expect(getProjection('EPSG:3034')?.getAxisOrientation()).toBe('neu');
  });

  test('isNorthingFirst()', () => {
    expect(ProjectionsHelper.isNorthingFirst('EPSG:3034')).toBe(true);
    expect(ProjectionsHelper.isNorthingFirst('EPSG:3857')).toBe(false);
  });

  test('transforms with x = easting and y = northing', () => {
    const [ x, y ] = transform([ 10, 52 ], 'EPSG:4326', 'EPSG:3034');
    expect(x).toBeCloseTo(4000000, 0);
    expect(y).toBeCloseTo(2800000, 0);
    const [ rx, ry ] = ProjectionsHelper.projectCoordinates([ 10, 52 ], 'EPSG:4326', 'EPSG:3034');
    expect(rx).toBeCloseTo(4000000, 0);
    expect(ry).toBeCloseTo(2800000, 0);
  });

  test('puts northing first in the BBOX of a WMS 1.3.0 request', () => {
    const [ y, x ] = getBbox('1.3.0');
    expect(y).toBeCloseTo(2800000, 0);
    expect(x).toBeCloseTo(4000000, 0);
  });

  test('puts easting first in the BBOX of a WMS 1.1.1 request', () => {
    const [ x, y ] = getBbox('1.1.1');
    expect(x).toBeCloseTo(4000000, 0);
    expect(y).toBeCloseTo(2800000, 0);
  });

});

describe('projectCoordinates', () => {

  test('projects to a known target projection that is not the map projection', () => {
    // eslint-disable-next-line max-len
    const wkt = 'PROJCS["Amersfoort / RD New", GEOGCS["Amersfoort", DATUM["Amersfoort", SPHEROID["Bessel 1841", 6377397.155, 299.1528128, AUTHORITY["EPSG","7004"]], TOWGS84[565.2369, 50.0087, 465.658, -0.40685733032239757, 0.3507326765425626, -1.8703473836067956, 4.0812], AUTHORITY["EPSG","6289"]], PRIMEM["Greenwich", 0.0, AUTHORITY["EPSG","8901"]], UNIT["degree", 0.017453292519943295], AXIS["Geodetic latitude", NORTH], AXIS["Geodetic longitude", EAST], AUTHORITY["EPSG","4289"]], PROJECTION["Oblique_Stereographic", AUTHORITY["EPSG","9809"]], PARAMETER["central_meridian", 5.387638888888891], PARAMETER["latitude_of_origin", 52.15616055555556], PARAMETER["scale_factor", 0.9999079], PARAMETER["false_easting", 155000.0], PARAMETER["false_northing", 463000.0], UNIT["m", 1.0], AXIS["Easting", EAST], AXIS["Northing", NORTH], AUTHORITY["EPSG","28992"]]';
    registerProjection('EPSG:28992', wkt);
    const rdCoordinates = ProjectionsHelper.projectCoordinates(
      [ 5.38720621, 52.1551744 ],
      'EPSG:4326',
      'EPSG:28992',
    );

    expect(Math.abs(rdCoordinates[0] - 155000)).toBeLessThan(1);
    expect(Math.abs(rdCoordinates[1] - 463000)).toBeLessThan(1);
  });

  test('reports an unregistered source or target projection', () => {
    expect(() => ProjectionsHelper.projectCoordinates([ 0, 0 ], 'TEST:missing-source', 'EPSG:4326'))
      .toThrow('Projection "TEST:missing-source" is not registered in proj4');
    expect(() => ProjectionsHelper.projectCoordinates([ 0, 0 ], 'EPSG:4326', 'TEST:missing-target'))
      .toThrow('Projection "TEST:missing-target" is not registered in proj4');
  });

});
