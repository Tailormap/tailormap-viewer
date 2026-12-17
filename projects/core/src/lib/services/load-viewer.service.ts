import { Injectable, inject } from '@angular/core';
import { ViewerResponseModel, TAILORMAP_API_V1_SERVICE, FilterGroupModel, AttributeFilterModel } from '@tailormap-viewer/api';
import { catchError, map, of, take } from 'rxjs';
import { Store } from '@ngrx/store';
import { loadViewer, loadViewerFailed, loadViewerSuccess } from '../state/core.actions';
import { FeaturesFilterHelper } from '../filter';
import { addAllFilterGroupsInConfig } from '../state/filter-state/filter.actions';
import { UrlHelper } from '@tailormap-viewer/shared';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { LoadMapService } from '../map/services/load-map.service';
import { VIEWER_ROUTE_SYNC_ENABLED } from '../viewer-instance/viewer-route-sync.token';
import { ViewerActiveService } from './viewer-active.service';

interface LoadViewerResponse {
  success: boolean;
  error?: string;
  result?: {
    viewer: ViewerResponseModel;
  };
}

@Injectable({
  providedIn: 'root',
})
export class LoadViewerService {

  private apiService = inject(TAILORMAP_API_V1_SERVICE);
  private store$ = inject(Store);
  private location = inject(Location, { optional: true });
  private router = inject(Router, { optional: true });
  private loadMapService = inject(LoadMapService);
  private routeSyncEnabled = inject(VIEWER_ROUTE_SYNC_ENABLED);
  private viewerActiveService = inject(ViewerActiveService);

  private static LOAD_VIEWER_ERROR = $localize `:@@core.common.error-loading-viewer:Could not find or load the requested viewer`;

  public loadViewer(id?: string) {
    this.store$.dispatch(loadViewer({ id }));
    this.apiService.getViewer$(id)
      .pipe(
        take(1),
        catchError(() => {
          return of(LoadViewerService.LOAD_VIEWER_ERROR);
        }),
        map(LoadViewerService.parseResponse),
      )
      .subscribe(response => {
        if (!this.viewerActiveService.isActive()) {
          // The viewer was left before the response arrived: don't navigate back into it
          return;
        }
        if (!response.success || !response.result) {
          this.store$.dispatch(loadViewerFailed({ error: response.error }));
          return;
        }
        const viewer = response.result.viewer;
        const viewerId = `${viewer.kind}/${viewer.name}`;
        this.store$.dispatch(loadViewerSuccess({
          viewer: { ...viewer, id: viewerId },
        }));
        this.addFilterGroups(viewer.filterGroups);
        this.updateRoute(viewerId);
        this.loadMapService.loadMap(viewerId);
      });
  }

  private static parseResponse(
    response: string | ViewerResponseModel,
  ): LoadViewerResponse {
    if (typeof response === 'string') {
      return { success: false, error: response };
    }
    return {
      success: true,
      result: {
        viewer: response,
      },
    };
  }

  private addFilterGroups(filterGroupsResponse?: FilterGroupModel<AttributeFilterModel>[] | undefined) {
    const filterGroups = FeaturesFilterHelper.separateSubstringFiltersInCheckboxFilters(filterGroupsResponse || []);
    this.store$.dispatch(addAllFilterGroupsInConfig({ filterGroups }));
  }

  private updateRoute(id: string) {
    if (!id || !this.routeSyncEnabled) {
      return;
    }
    const paths = id.split('/').map(UrlHelper.getUrlSafeParam);
    if(this.location?.path() !== '/' + paths.join('/')) {
      this.router?.navigate(paths, { preserveFragment: true, skipLocationChange: true });
    }
  }

}
