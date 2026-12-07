import { Observable } from 'rxjs';
import { Source } from 'ol/source.js';
import { EventsKey } from 'ol/events.js';
import { unByKey } from 'ol/Observable.js';

/**
 * Wait until none of the sources is in the 'loading' state anymore, or until the timeout passes. Emits once and completes. Emits
 * right away when no source is loading.
 *
 * Some sources, such as the OGC API - Tiles source, load their metadata asynchronously and are in the 'loading' state until then. OpenLayers doesn't
 * render the layer of such a source, and the 'rendercomplete' event of the map doesn't wait for it, so wait for it with this function
 * before relying on 'rendercomplete'.
 */
export const waitForSourcesReady$ = (sources: Source[], timeoutMs: number): Observable<void> => {
  return new Observable<void>(subscriber => {
    const isLoading = (source: Source) => source.getState() === 'loading';
    const loadingSources = sources.filter(isLoading);
    if (loadingSources.length === 0) {
      subscriber.next();
      subscriber.complete();
      return;
    }
    const done = () => {
      subscriber.next();
      subscriber.complete();
    };
    const keys: EventsKey[] = loadingSources.map(source => source.on('change', () => {
      if (!loadingSources.some(isLoading)) {
        done();
      }
    }));
    const timeout = window.setTimeout(done, timeoutMs);
    return () => {
      unByKey(keys);
      window.clearTimeout(timeout);
    };
  });
};
