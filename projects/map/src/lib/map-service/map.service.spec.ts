import { describe, beforeEach, afterEach, test, expect, vi } from 'vitest';
import { MapService } from './map.service';
import { TestBed } from '@angular/core/testing';
import { NgZone } from '@angular/core';
import { HttpXsrfTokenExtractor } from '@angular/common/http';
import { firstValueFrom, of } from 'rxjs';
import { OpenLayersMap } from '../openlayers-map/openlayers-map';
import { Vector as VectorLayer } from 'ol/layer';
import { Vector as VectorSource } from 'ol/source';
import { Point } from 'ol/geom';
import { fromLonLat, get as getProjection } from 'ol/proj';
import { TAILORMAP_API_V1_SERVICE, TailormapApiV1MockService } from '@tailormap-viewer/api';

// Note: `vi.mock` on relative imports is not supported by the Angular unit-test builder
// ("Please use Angular TestBed for mocking dependencies"), so OpenLayersMap is stubbed via
// vi.spyOn on its prototype instead of mocking the module.
const ngHttpXsrfTokenExtractor = {} as HttpXsrfTokenExtractor;

describe('MapService', () => {

  let initMapSpy: ReturnType<typeof vi.spyOn>;
  let renderSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    initMapSpy = vi.spyOn(OpenLayersMap.prototype, 'initMap').mockImplementation(() => {});
    renderSpy = vi.spyOn(OpenLayersMap.prototype, 'render').mockImplementation(() => {});
    vi.spyOn(OpenLayersMap.prototype, 'getLayerManager$').mockReturnValue(of({ refreshLayer: vi.fn() } as any));

    TestBed.configureTestingModule({
      providers: [
        { provide: NgZone, useFactory: () => new NgZone({}) },
        { provide: HttpXsrfTokenExtractor, useValue: ngHttpXsrfTokenExtractor },
        { provide: TAILORMAP_API_V1_SERVICE, useClass: TailormapApiV1MockService },
        MapService,
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('should be created', () => {
    const service = TestBed.inject(MapService);
    expect(service).toBeTruthy();
  });

  test('calls methods on map', async () => {
    const service = TestBed.inject(MapService);
    service.initMap({ maxExtent: [], projectionDefinition: 'DEF', projection: 'PROJ' });
    expect(initMapSpy).toHaveBeenCalledWith({ maxExtent: [], projectionDefinition: 'DEF', projection: 'PROJ' }, undefined);
    const el = document.createElement('div');
    service.render(el);
    expect(renderSpy).toHaveBeenCalledWith(el);
    const manager = await firstValueFrom(service.getLayerManager$());
    expect(manager).toBeDefined();
    expect(typeof manager.refreshLayer).toBe('function');
  });

  describe('renderFeatures$', () => {

    const renderFeature = async (geometry: string, crs?: string) => {
      const vectorLayer = new VectorLayer({ source: new VectorSource() });
      vi.spyOn(OpenLayersMap.prototype, 'getLayerManager$').mockReturnValue(of({ addLayer: () => vectorLayer, removeLayer: vi.fn() } as any));
      vi.spyOn(OpenLayersMap.prototype, 'getProjection$').mockReturnValue(of(getProjection('EPSG:3857')!));
      const service = TestBed.inject(MapService);
      await firstValueFrom(service.renderFeatures$('test-layer', of({ __fid: '1', attributes: {}, geometry, crs })));
      return (vectorLayer.getSource()?.getFeatures()[0]?.getGeometry() as Point).getCoordinates();
    };

    test('converts a feature with a crs to the projection of the map', async () => {
      const [ x, y ] = await renderFeature('POINT(5 52)', 'EPSG:4326');
      const [ expectedX, expectedY ] = fromLonLat([ 5, 52 ]);
      expect(x).toBeCloseTo(expectedX);
      expect(y).toBeCloseTo(expectedY);
    });

    test('leaves a feature without a crs in the projection of the map', async () => {
      expect(await renderFeature('POINT(556597 6800125)')).toEqual([ 556597, 6800125 ]);
    });

  });

});
