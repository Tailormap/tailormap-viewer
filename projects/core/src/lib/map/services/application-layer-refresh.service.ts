import { DestroyRef, Injectable, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { selectAutoRefreshableLayers } from '../state/map.selectors';
import { combineLatest, distinctUntilChanged, map, merge, switchMap, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MapService } from '@tailormap-viewer/map';
import { deepEqual } from 'fast-equals';
import { ViewerActiveService } from '../../services/viewer-active.service';

/**
 * Refreshes the visible layers that have an auto refresh interval, while the viewer is shown.
 */
@Injectable({
  providedIn: 'root',
})
export class ApplicationLayerRefreshService {
  private store$ = inject(Store);
  private destroyRef = inject(DestroyRef);
  private mapService = inject(MapService);
  private viewerActiveService = inject(ViewerActiveService);

  constructor() {
    combineLatest([ this.viewerActiveService.active$, this.store$.select(selectAutoRefreshableLayers) ])
      .pipe(
        map(([ viewerActive, layers ]) => viewerActive
          ? layers.map(layer => ({ id: layer.id, interval: (layer.autoRefreshInSeconds ?? 0) * 1000 }))
          : []),
        // The selector emits on any layer change (such as opacity), only restart the timers when the refreshed layers change
        distinctUntilChanged(deepEqual),
        switchMap(layers => merge(...layers.map(layer => timer(layer.interval, layer.interval).pipe(map(() => layer.id))))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(layerId => this.mapService.refreshLayer(layerId));
  }

}
