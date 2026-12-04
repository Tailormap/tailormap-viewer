import { describe, test, expect, vi } from 'vitest';
import { get as getProjection, transform } from 'ol/proj.js';
import { firstValueFrom, of, throwError } from 'rxjs';
import { TailormapApiV1ServiceModel } from '@tailormap-viewer/api';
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

describe('ensureProjection$', () => {

  // eslint-disable-next-line max-len
  const utm32Wkt = 'PROJCS["ETRS89 / UTM zone 32N",GEOGCS["ETRS89",DATUM["European_Terrestrial_Reference_System_1989",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",9],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",0],UNIT["metre",1]]';

  const createApi = (getProjectionWKT$: TailormapApiV1ServiceModel['getProjectionWKT$']) =>
    ({ getProjectionWKT$: vi.fn(getProjectionWKT$) }) as unknown as TailormapApiV1ServiceModel & { getProjectionWKT$: ReturnType<typeof vi.fn> };

  test('does not call the API for a registered projection', async () => {
    const api = createApi(() => of({ key: 'EPSG:4326', value: '', object: '' }));
    expect(await firstValueFrom(ProjectionsHelper.ensureProjection$('EPSG:4326', api))).toBe(true);
    expect(api.getProjectionWKT$).not.toHaveBeenCalled();
  });

  test('fetches and registers an unknown projection once', async () => {
    const api = createApi(code => of({ key: code, value: utm32Wkt, object: utm32Wkt }));
    const [ first, second ] = await Promise.all([
      firstValueFrom(ProjectionsHelper.ensureProjection$('TEST:fetched-utm32', api)),
      firstValueFrom(ProjectionsHelper.ensureProjection$('TEST:fetched-utm32', api)),
    ]);
    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(api.getProjectionWKT$).toHaveBeenCalledTimes(1);
    expect(api.getProjectionWKT$).toHaveBeenCalledWith('TEST:fetched-utm32');
    expect(() => ProjectionsHelper.ensureProjection('TEST:fetched-utm32')).not.toThrow();
    const [ x, y ] = ProjectionsHelper.projectCoordinates([ 9, 0 ], 'EPSG:4326', 'TEST:fetched-utm32');
    expect(x).toBeCloseTo(500000, 0);
    expect(y).toBeCloseTo(0, 0);
  });

  test('emits false when the API call fails', async () => {
    const api = createApi(() => throwError(() => new Error('404')));
    expect(await firstValueFrom(ProjectionsHelper.ensureProjection$('TEST:unknown-remote', api))).toBe(false);
    expect(() => ProjectionsHelper.ensureProjection('TEST:unknown-remote')).toThrow();
  });

});
