import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { MapClickToolConfigModel, MapClickToolModel, MapService, ToolTypeEnum } from '@tailormap-viewer/map';
import { combineLatest, concatMap, EMPTY, filter, map, Observable, Subject, switchMap, takeUntil, tap } from 'rxjs';
import { Store } from '@ngrx/store';
import { featureInfoLoaded } from '../state/feature-info.actions';
import {
  selectCurrentlySelectedFeatureGeometry, selectFeatureInfoFeatures, selectLoadingFeatureInfo,
  selectMapCoordinates,
} from '../state/feature-info.selectors';
import { FeatureStylingHelper } from '../../../shared/helpers/feature-styling.helper';
import { FeatureInfoService } from '../feature-info.service';
import {
  select3dTilesLayers, selectIn3dView, selectVisibleLayersWithAttributes, selectVisibleWMSLayersWithoutAttributes,
} from '../../../map/state/map.selectors';
import { take, withLatestFrom } from 'rxjs/operators';
import { FeatureUpdatedService } from '../../../services';
import { BaseComponentTypeEnum } from '@tailormap-viewer/api';
import { MobileLayoutService } from '../../../services/viewer-layout/mobile-layout.service';
import { MapSpinnerComponent } from '../../../map/components/map-spinner/map-spinner.component';
import { FeatureInfoDialogComponent } from '../feature-info-dialog/feature-info-dialog.component';
import { AsyncPipe } from '@angular/common';

@Component({
    selector: 'tm-feature-info',
    templateUrl: './feature-info.component.html',
    styleUrls: ['./feature-info.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MapSpinnerComponent,
        FeatureInfoDialogComponent,
        AsyncPipe,
    ],
})
export class FeatureInfoComponent implements OnInit, OnDestroy {
  private mapService = inject(MapService);
  private featureInfoService = inject(FeatureInfoService);
  private store$ = inject(Store);
  private featureUpdatedService = inject(FeatureUpdatedService);
  private mobileLayoutService = inject(MobileLayoutService);


  private destroyed = new Subject();

  public loadingFeatureInfo$ = this.store$.select(selectLoadingFeatureInfo);
  public featureInfoCoordinates$ = this.store$.select(selectMapCoordinates);
  public isMobileLayoutEnabled$: Observable<boolean> = this.mobileLayoutService.isMobileLayoutEnabled$;

  private static DEFAULT_ERROR_MESSAGE = $localize `:@@core.feature-info.error-loading-feature-info:Something went wrong while getting feature info, please try again`;
  private static DEFAULT_NO_FEATURES_FOUND_MESSAGE = $localize `:@@core.feature-info.no-features-found:No features found`;
  private tool: string | undefined;

  public ngOnInit(): void {
    this.mapService.createTool$<MapClickToolModel, MapClickToolConfigModel>({
      type: ToolTypeEnum.MapClick,
      autoEnable: true,
      owner: BaseComponentTypeEnum.FEATURE_INFO,
    })
      .pipe(
        takeUntil(this.destroyed),
        tap(({ tool }) => this.tool = tool.id),
        switchMap(({ tool }) => tool?.mapClick$ || EMPTY),
        concatMap(mapClick => this.hasFeatureInfoLayers$().pipe(filter(hasLayers => hasLayers), map(() => mapClick))),
        // A new click cancels the requests of the previous click, so slow responses for an earlier click do not end up in the feature info
        // of the new click. Clicks without layers to query are filtered out before this, so they do not cancel anything.
        switchMap(mapClick => this.featureInfoService.fetchFeatures$(
          mapClick.mapCoordinates, mapClick.mouseCoordinates, mapClick.cesiumFeatureInfo, mapClick.pointerType,
        )),
      )
      .subscribe(response => {
        if (response === null) {
          return;
        }
        this.store$.dispatch(featureInfoLoaded({ featureInfo: response }));
      });

    this.mapService.renderFeatures$(
      'feature-info-highlight-layer',
      this.store$.select(selectCurrentlySelectedFeatureGeometry),
      FeatureStylingHelper.getDefaultHighlightStyle('feature-info-highlight-style'),
    )
      .pipe(takeUntil(this.destroyed))
      .subscribe();

    this.featureUpdatedService.featureUpdated$
      .pipe(
        takeUntil(this.destroyed),
        withLatestFrom(this.store$.select(selectFeatureInfoFeatures)),
      )
      .subscribe(([ updatedFeature, features ]) => {
        const updatedFeatureInFeatureInfo = features.find(f => f.__fid === updatedFeature.featureId);
        if (updatedFeatureInFeatureInfo) {
          this.featureInfoService.updateSingleFeature(updatedFeatureInFeatureInfo.__fid, updatedFeatureInFeatureInfo.layerId);
        }
      });
  }

  public ngOnDestroy() {
    this.destroyed.next(null);
    this.destroyed.complete();
  }

  private hasFeatureInfoLayers$(): Observable<boolean> {
    return combineLatest([
      this.store$.select(selectVisibleLayersWithAttributes),
      this.store$.select(selectVisibleWMSLayersWithoutAttributes),
      this.store$.select(select3dTilesLayers),
      this.store$.select(selectIn3dView),
      this.featureInfoService.getFeatureInfoDataSourceLayers$(),
    ])
      .pipe(
        take(1),
        map(([ layers, wmsLayers, tiles3dLayers, in3DView, dataSourceLayers ]) => {
          const has2dLayers = layers.length > 0 || wmsLayers.length > 0 || dataSourceLayers.length > 0;
          return has2dLayers || (in3DView && tiles3dLayers.length > 0);
        }),
      );
  }

}
