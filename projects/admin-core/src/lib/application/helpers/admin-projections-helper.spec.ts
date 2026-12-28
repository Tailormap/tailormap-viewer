import { describe, test, expect } from 'vitest';
import { ApplicationModel } from '@tailormap-admin/admin-api';
import { BaseComponentTypeEnum, CoordinateLinkWindowConfigModel, MouseCoordinatesConfigModel } from '@tailormap-viewer/api';
import { AdminProjectionsHelper } from './admin-projections-helper';

const getApplication = (overrides: Partial<ApplicationModel>): ApplicationModel =>
  ({ id: '1', name: 'app', initialExtent: null, maxExtent: null, authorizationRules: [], ...overrides });

const getMouseCoordinates = (projections: string[], enabled = true) => {
  const config: MouseCoordinatesConfigModel = {
    enabled, displays: projections.map((projection, idx) => ({ id: `${idx}`, projection, format: 'xy' })),
  };
  return { type: BaseComponentTypeEnum.MOUSE_COORDINATES, config };
};

const getCoordinateLinks = (projections: string[]) => {
  const config: CoordinateLinkWindowConfigModel = {
    enabled: true, urls: projections.map((projection, idx) => ({ id: `${idx}`, projection, url: '', alias: '' })),
  };
  return { type: BaseComponentTypeEnum.COORDINATE_LINK_WINDOW, config };
};

describe('AdminProjectionsHelper.getCrsUsage', () => {

  test('gets the projection of applications and stories', () => {
    const usage = AdminProjectionsHelper.getCrsUsage([
      getApplication({ title: 'App 1', crs: 'EPSG:28992' }),
      getApplication({ name: 'story', crs: 'EPSG:28992', applicationType: 'stories' }),
      getApplication({ name: 'app2', crs: 'EPSG:4326' }),
    ]);
    expect(usage.get('EPSG:28992')).toEqual([ 'App 1', 'story (Stories)' ]);
    expect(usage.get('EPSG:4326')).toEqual(['app2']);
    expect(usage.has('EPSG:3857')).toBe(false);
  });

  test('gets the projections of components once per component', () => {
    const usage = AdminProjectionsHelper.getCrsUsage([getApplication({
      crs: 'EPSG:3857',
      components: [ getMouseCoordinates([ 'map', 'EPSG:28992', 'EPSG:28992' ]), getCoordinateLinks([ '', 'EPSG:28992', 'EPSG:25832' ]) ],
    })]);
    expect(usage.get('EPSG:28992')).toEqual([ 'app - Mouse coordinates', 'app - Coordinate Link Window' ]);
    expect(usage.get('EPSG:25832')).toEqual(['app - Coordinate Link Window']);
  });

  test('includes disabled components', () => {
    const usage = AdminProjectionsHelper.getCrsUsage([getApplication({ components: [getMouseCoordinates(['EPSG:28992'], false)] })]);
    expect(usage.get('EPSG:28992')).toEqual(['app - Mouse coordinates']);
  });

  test('ignores EPSG:4326 in components, because these always offer it', () => {
    const usage = AdminProjectionsHelper.getCrsUsage([
      getApplication({ components: [ getMouseCoordinates(['EPSG:4326']), getCoordinateLinks(['EPSG:4326']) ] }),
    ]);
    expect(usage.has('EPSG:4326')).toBe(false);
  });

  test('handles components without configured projections', () => {
    const usage = AdminProjectionsHelper.getCrsUsage([getApplication({
      components: [{ type: BaseComponentTypeEnum.MOUSE_COORDINATES, config: { enabled: true } }],
    })]);
    expect(usage.size).toBe(0);
  });

});
