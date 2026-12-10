import { describe, test, expect, vi } from 'vitest';
import { firstValueFrom, of, throwError } from 'rxjs';
import { Injector } from '@angular/core';
import { TAILORMAP_API_V1_SERVICE, TailormapApiV1ServiceModel } from '@tailormap-viewer/api';
import { ProjectionsHelper, registerProjection } from '@tailormap-viewer/map';
import { ProjectionService } from './projection.service';

type ApiMock = TailormapApiV1ServiceModel & { getProjectionWKT$: ReturnType<typeof vi.fn> };

const createApi = (getProjectionWKT$: TailormapApiV1ServiceModel['getProjectionWKT$']) =>
  ({ getProjectionWKT$: vi.fn(getProjectionWKT$) }) as unknown as ApiMock;

const notFoundApi = () => createApi(() => throwError(() => new Error('404')));

const createService = (api: TailormapApiV1ServiceModel) => Injector.create({
  providers: [ ProjectionService, { provide: TAILORMAP_API_V1_SERVICE, useValue: api }],
}).get(ProjectionService);

describe('ensureProjection$', () => {

  // eslint-disable-next-line max-len
  const utm32Wkt = 'PROJCS["ETRS89 / UTM zone 32N",GEOGCS["ETRS89",DATUM["European_Terrestrial_Reference_System_1989",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",9],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",0],UNIT["metre",1]]';

  test('does not call the API for a built-in projection', async () => {
    const api = notFoundApi();
    const service = createService(api);
    await expect(firstValueFrom(service.ensureProjection$('EPSG:4326'))).resolves.toBeUndefined();
    expect(api.getProjectionWKT$).not.toHaveBeenCalled();
  });

  test('fetches and registers an unknown projection once', async () => {
    const api = createApi(code => of({ key: code, value: utm32Wkt, object: utm32Wkt }));
    const service = createService(api);
    const [ first, second ] = await Promise.all([
      firstValueFrom(service.ensureProjection$('TEST:fetched-utm32')),
      firstValueFrom(service.ensureProjection$('TEST:fetched-utm32')),
    ]);
    expect(first).toBeUndefined();
    expect(second).toBeUndefined();
    expect(api.getProjectionWKT$).toHaveBeenCalledTimes(1);
    expect(api.getProjectionWKT$).toHaveBeenCalledWith('TEST:fetched-utm32');
    const [ x, y ] = await firstValueFrom(service.projectCoordinates$([ 9, 0 ], 'EPSG:4326', 'TEST:fetched-utm32'));
    expect(x).toBeCloseTo(500000, 0);
    expect(y).toBeCloseTo(0, 0);
  });

  test('accepts a registered projection and alias without calling the API', async () => {
    ProjectionsHelper.initProjection('TEST:ensure-projection', '+proj=longlat +datum=WGS84', ['TEST:ensure-alias']);
    const api = notFoundApi();
    const service = createService(api);
    await expect(firstValueFrom(service.ensureProjection$('TEST:ensure-projection'))).resolves.toBeUndefined();
    await expect(firstValueFrom(service.ensureProjection$('TEST:ensure-alias'))).resolves.toBeUndefined();
    expect(api.getProjectionWKT$).not.toHaveBeenCalled();
  });

  test('errors for a projection the API does not know, and does not ask the API again', async () => {
    const api = notFoundApi();
    const service = createService(api);
    await expect(firstValueFrom(service.ensureProjection$('TEST:unknown-remote')))
      .rejects.toThrow('Projection "TEST:unknown-remote" is not registered in proj4');
    await expect(firstValueFrom(service.ensureProjection$('TEST:unknown-remote')))
      .rejects.toThrow('Projection "TEST:unknown-remote" is not registered in proj4');
    expect(api.getProjectionWKT$).toHaveBeenCalledTimes(1);
  });

});

describe('projectCoordinates$', () => {

  test('projects to a known target projection that is not the map projection', async () => {
    // eslint-disable-next-line max-len
    const wkt = 'PROJCS["Amersfoort / RD New", GEOGCS["Amersfoort", DATUM["Amersfoort", SPHEROID["Bessel 1841", 6377397.155, 299.1528128, AUTHORITY["EPSG","7004"]], TOWGS84[565.2369, 50.0087, 465.658, -0.40685733032239757, 0.3507326765425626, -1.8703473836067956, 4.0812], AUTHORITY["EPSG","6289"]], PRIMEM["Greenwich", 0.0, AUTHORITY["EPSG","8901"]], UNIT["degree", 0.017453292519943295], AXIS["Geodetic latitude", NORTH], AXIS["Geodetic longitude", EAST], AUTHORITY["EPSG","4289"]], PROJECTION["Oblique_Stereographic", AUTHORITY["EPSG","9809"]], PARAMETER["central_meridian", 5.387638888888891], PARAMETER["latitude_of_origin", 52.15616055555556], PARAMETER["scale_factor", 0.9999079], PARAMETER["false_easting", 155000.0], PARAMETER["false_northing", 463000.0], UNIT["m", 1.0], AXIS["Easting", EAST], AXIS["Northing", NORTH], AUTHORITY["EPSG","28992"]]';
    registerProjection('EPSG:28992', wkt);
    const rdCoordinates = await firstValueFrom(createService(notFoundApi()).projectCoordinates$(
      [ 5.38720621, 52.1551744 ],
      'EPSG:4326',
      'EPSG:28992',
    ));

    expect(Math.abs(rdCoordinates[0] - 155000)).toBeLessThan(1);
    expect(Math.abs(rdCoordinates[1] - 463000)).toBeLessThan(1);
  });

  test('reports an unregistered source or target projection', async () => {
    await expect(firstValueFrom(createService(notFoundApi()).projectCoordinates$([ 0, 0 ], 'TEST:missing-source', 'EPSG:4326')))
      .rejects.toThrow('Projection "TEST:missing-source" is not registered in proj4');
    await expect(firstValueFrom(createService(notFoundApi()).projectCoordinates$([ 0, 0 ], 'EPSG:4326', 'TEST:missing-target')))
      .rejects.toThrow('Projection "TEST:missing-target" is not registered in proj4');
  });

});
