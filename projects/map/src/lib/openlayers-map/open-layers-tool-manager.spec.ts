import { describe, test, expect, vi } from 'vitest';
import { OpenLayersToolManager } from './open-layers-tool-manager';
import { MapClickToolModel, ToolTypeEnum } from '../models';
import { OpenLayersEventManager } from './open-layers-event-manager';
import { TailormapApiV1ServiceModel } from '@tailormap-viewer/api';
import { CesiumEventManager } from './cesium-map/cesium-event-manager';
import { OpenLayersSnappingManager } from './openlayers-snapping-manager';
import { firstValueFrom } from 'rxjs';
import { getMapClickMock } from './map-click.mock';

const mockNgZone = { run: (cb: () => void) => cb() } as any;

describe('OpenLayersToolManager', () => {

  test('creates a tool', () => {
    const onClick = vi.fn();
    const tool = { type: ToolTypeEnum.MapClick, owner: 'owner', onClick };
    const manager = new OpenLayersToolManager(
      {} as any, mockNgZone, new OpenLayersEventManager(), new CesiumEventManager({} as TailormapApiV1ServiceModel), new OpenLayersSnappingManager(),
    );
    const mapTool = manager.addTool(tool);
    expect(mapTool?.id).toMatch(/mapclick-\d+/);
  });

  test('enables and disables a tool', async () => {
    const eventManager = new OpenLayersEventManager();
    // @ts-expect-error overwriting this prop in test is allowed
    eventManager.onMapClick$ = getMapClickMock();
    const tool = { type: ToolTypeEnum.MapClick, owner: 'owner' };
    const manager = new OpenLayersToolManager({} as any, mockNgZone, eventManager, new CesiumEventManager({} as TailormapApiV1ServiceModel), new OpenLayersSnappingManager());
    const mapTool = manager.addTool(tool);
    expect(eventManager.onMapClick$).not.toHaveBeenCalled();
    const clickEventPromise = firstValueFrom(manager.getTool<MapClickToolModel>(mapTool?.id || '')!.mapClick$);
    manager.enableTool(mapTool?.id || '');
    expect(eventManager.onMapClick$).toHaveBeenCalled();
    const clickEvt = await clickEventPromise;
    expect(clickEvt).toEqual({
      mapCoordinates: [ 1, 2 ],
      mouseCoordinates: [ 2, 3 ],
      resolution: 0.1,
      scale: 714.2857142857143,
      pointerType: 'mouse',
    });
    manager.disableTool(mapTool?.id || '');
  });

  test('handles destroy', () => {
    const eventManager = new OpenLayersEventManager();
    const onMapClickFn = getMapClickMock();
    // @ts-expect-error overwriting this prop in test is allowed
    eventManager.onMapClick$ = onMapClickFn;
    const tool = { type: ToolTypeEnum.MapClick, owner: 'owner' };
    const manager = new OpenLayersToolManager({} as any, mockNgZone, eventManager, new CesiumEventManager({} as TailormapApiV1ServiceModel), new OpenLayersSnappingManager());
    const mapTool = manager.addTool(tool);

    manager.enableTool(mapTool?.id || '');
    expect(onMapClickFn).toHaveBeenCalled();
    manager.destroy();
    onMapClickFn.mockClear();
    manager.enableTool(mapTool?.id || '');
    expect(onMapClickFn).not.toHaveBeenCalled();
  });

});
