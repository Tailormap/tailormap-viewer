import { describe, test, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { ApplicationLayerRefreshService } from './application-layer-refresh.service';
import { selectAutoRefreshableLayers } from '../state/map.selectors';
import { getMapServiceMock } from '../../test-helpers/map-service.mock';
import { ViewerActiveService } from '../../services/viewer-active.service';
import { getAppLayerModel } from '@tailormap-viewer/api';

const setup = () => {
  vi.useFakeTimers();
  const refreshLayer = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideMockStore({
        selectors: [{ selector: selectAutoRefreshableLayers, value: [getAppLayerModel({ id: '1', autoRefreshInSeconds: 3 })] }],
      }),
      getMapServiceMock(null, 'EPSG:4326', { refreshLayer }).provider,
    ],
  });
  TestBed.inject(ApplicationLayerRefreshService);
  return { refreshLayer, viewerActiveService: TestBed.inject(ViewerActiveService), store: TestBed.inject(MockStore) };
};

describe('ApplicationLayerRefreshService', () => {

  test('refreshes layers while the viewer is active, not after it is left', () => {
    const { refreshLayer, viewerActiveService } = setup();
    vi.advanceTimersByTime(3000);
    expect(refreshLayer).toHaveBeenCalledTimes(1);
    expect(refreshLayer).toHaveBeenCalledWith('1');

    viewerActiveService.setActive(false);
    vi.advanceTimersByTime(9000);
    expect(refreshLayer).toHaveBeenCalledTimes(1);

    viewerActiveService.setActive(true);
    vi.advanceTimersByTime(3000);
    expect(refreshLayer).toHaveBeenCalledTimes(2);
  });

  test('does not restart the timers when the layers change without changing what is refreshed', () => {
    const { refreshLayer, store } = setup();
    vi.advanceTimersByTime(2000);
    store.overrideSelector(selectAutoRefreshableLayers, [getAppLayerModel({ id: '1', autoRefreshInSeconds: 3, opacity: 50 })]);
    store.refreshState();
    vi.advanceTimersByTime(1000);
    expect(refreshLayer).toHaveBeenCalledTimes(1);
  });

});
