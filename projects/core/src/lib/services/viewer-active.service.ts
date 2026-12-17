import { Service } from '@angular/core';
import { BehaviorSubject, distinctUntilChanged } from 'rxjs';

/**
 * Whether the viewer is shown. Viewer services are root-provided and outlive the routed viewer
 * (`ViewerAppComponent`): after navigating to another route (such as the admin) they must stop work
 * that only makes sense in the viewer, such as updating the URL, refreshing layers or playing
 * animations.
 *
 * Active by default: only `ViewerAppComponent` sets it to inactive when the viewer route is left. A
 * viewer instance in its own injector (not routed) stays active for its lifetime.
 */
@Service()
export class ViewerActiveService {

  private active = new BehaviorSubject(true);

  public readonly active$ = this.active.asObservable().pipe(distinctUntilChanged());

  public isActive(): boolean {
    return this.active.value;
  }

  public setActive(active: boolean) {
    this.active.next(active);
  }

}
