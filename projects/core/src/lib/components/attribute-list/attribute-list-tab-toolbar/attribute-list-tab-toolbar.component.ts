import { ChangeDetectionStrategy, Component, OnInit, inject, viewChild, ViewContainerRef, effect, signal, input, computed } from '@angular/core';
import { AttributeListColumnModel } from '../models/attribute-list-column.model';
import { Store } from '@ngrx/store';
import { PopoverComponent, I18nPaginatorIntl, TooltipDirective } from '@tailormap-viewer/shared';
import { Observable, of, switchMap, take, combineLatest, tap } from 'rxjs';
import {
  selectDataForSelectedTab, selectHasNoRowsForSelectedTab, selectLoadingDataSelectedTab,
  selectPagingDataSelectedTab, selectSelectedTab,
} from '../state/attribute-list.selectors';
import { MatPaginatorIntl, PageEvent, MatPaginator } from '@angular/material/paginator';
import { AttributeListStateService } from '../services/attribute-list-state.service';
import { AttributeListDataService } from '../services/attribute-list-data.service';
import { AttributeListPagingDialogComponent } from '../attribute-list-paging-dialog/attribute-list-paging-dialog.component';
import { AttributeListPagingDataType } from '../models/attribute-list-paging-data.type';
import { SimpleAttributeFilterService } from '../../../filter/services/simple-attribute-filter.service';
import { BaseComponentTypeEnum } from '@tailormap-viewer/api';
import { AttributeListFeatureRegistrationService } from '../services/attribute-list-feature-registration.service';
import { MapService } from '@tailormap-viewer/map';
import { selectEnabledFilterGroups, selectViewerId } from '../../../state';
import { AttributeListManagerService } from '../services/attribute-list-manager.service';
import { map } from 'rxjs/operators';
import { MatToolbar } from '@angular/material/toolbar';
import { MatButton } from '@angular/material/button';
import { AttributeListExportButtonComponent } from '../attribute-list-export-button/attribute-list-export-button.component';
import { AsyncPipe } from '@angular/common';
import { AttributeListCapabilitiesModel, DEFAULT_ATTRIBUTE_LIST_CAPABILITIES } from '../models/attribute-list-capabilities.model';


@Component({
    selector: 'tm-attribute-list-tab-toolbar',
    templateUrl: './attribute-list-tab-toolbar.component.html',
    styleUrls: ['./attribute-list-tab-toolbar.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        I18nPaginatorIntl,
        { provide: MatPaginatorIntl, useExisting: I18nPaginatorIntl },
    ],
    imports: [
        MatToolbar,
        MatButton,
        AttributeListExportButtonComponent,
        TooltipDirective,
        MatPaginator,
        AsyncPipe,
        PopoverComponent,
        AttributeListPagingDialogComponent,
    ],
})
export class AttributeListTabToolbarComponent implements OnInit {
  private store$ = inject(Store);
  private attributeListStateService = inject(AttributeListStateService);
  private simpleAttributeFilterService = inject(SimpleAttributeFilterService);
  private attributeListFeatureRegistrationService = inject(AttributeListFeatureRegistrationService);
  private attributeListDataService = inject(AttributeListDataService);
  private mapService = inject(MapService);
  private attributeListApiService = inject(AttributeListManagerService);
  private paginatorIntl = inject(I18nPaginatorIntl);
  private attributeListFeaturesContainer = viewChild('attributeListFeaturesContainer', { read: ViewContainerRef });
  private paginator = viewChild(MatPaginator);

  public columns: AttributeListColumnModel[] = [];
  /** What the source supports. By default everything is allowed. */
  public capabilities = input<AttributeListCapabilitiesModel>(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
  /**
   * A source that can't jump to a page (for example one that pages by links) only offers the next, previous and first page, also when
   * the total is known.
   */
  public canJumpToPage = computed(() => this.capabilities().jumpToPage);

  public pagingPopoverOrigin = signal<HTMLElement | null>(null);
  public loadingData$: Observable<boolean> = of(false);
  public pagingData$: Observable<AttributeListPagingDataType | null> = of(null);
  public hasFilters$: Observable<boolean> = of(false);
  public hasFiltersForOtherFeatureTypes$: Observable<boolean> = of(false);
  public showZoomToButton$ = combineLatest([
    this.store$.select(selectHasNoRowsForSelectedTab),
    this.store$.select(selectSelectedTab),
  ]).pipe(map(([ noRows, selectedTab ]) => {
    return !!selectedTab && this.attributeListApiService.canZoomToBounds(selectedTab.tabSourceId) && !selectedTab.loadingError && !noRows;
  }));

  constructor() {
    effect(() => {
      const components = this.attributeListFeatureRegistrationService.registeredAdditionalFeatures();
      const attributeListFeaturesContainer = this.attributeListFeaturesContainer();
      if (!attributeListFeaturesContainer) {
        return;
      }
      attributeListFeaturesContainer.clear();
      components.forEach(component => {
        attributeListFeaturesContainer.createComponent(component.component);
      });
    });
  }

  public ngOnInit() {
    this.loadingData$ = this.store$.select(selectLoadingDataSelectedTab);
    this.pagingData$ = this.store$.select(selectPagingDataSelectedTab)
      .pipe(tap(pagingData => this.paginatorIntl.setTotalUnknown(pagingData.knownTotalCount === null)));
    this.hasFilters$ = combineLatest([
      this.store$.select(selectSelectedTab),
      this.store$.select(selectDataForSelectedTab),
    ])
      .pipe(
        switchMap(([ tab, data ]) => {
          if (!tab?.layerId) {
            return of(false);
          }
          return this.simpleAttributeFilterService.hasFilter$(BaseComponentTypeEnum.ATTRIBUTE_LIST, tab.layerId, data?.featureType);
        }),
      );
    this.hasFiltersForOtherFeatureTypes$ = combineLatest([
      this.store$.select(selectSelectedTab),
      this.store$.select(selectDataForSelectedTab),
    ])
      .pipe(
        switchMap(([ tab, data ]) => {
          if (!tab?.layerId) {
            return of(false);
          }
          return this.simpleAttributeFilterService.hasFiltersForOtherFeatureTypes$(BaseComponentTypeEnum.ATTRIBUTE_LIST, tab.layerId, data?.featureType);
        }),
      );
  }

  public onPageChange($event: PageEvent): void {
    // The paginator already changed its page index, but it should show the page the rows are from until the requested page is
    // loaded. The page index input does not change while loading, so it does not reset the paginator: set it back here.
    const paginator = this.paginator();
    if (paginator) {
      paginator.pageIndex = $event.previousPageIndex ?? paginator.pageIndex;
    }
    this.attributeListStateService.executeActionForCurrentData(dataId => {
      this.attributeListDataService.updatePage(dataId, $event.pageIndex + 1);
    });
  }

  public showJumpToPage($event: MouseEvent) {
    if (!this.canJumpToPage()) {
      return;
    }
    if (!$event.target || !($event.target instanceof HTMLElement)) {
      return;
    }
    if ($event.target.className.indexOf('paginator-range-label') !== -1) {
      this.pagingPopoverOrigin.set(this.pagingPopoverOrigin() ? null : $event.target);
    }
  }

  public clearAllFilters() {
    this.store$.select(selectSelectedTab)
      .pipe(take(1))
      .subscribe(tab => {
        if (!tab?.layerId) {
          return;
        }
        this.simpleAttributeFilterService.removeAllFiltersForLayer(BaseComponentTypeEnum.ATTRIBUTE_LIST, tab.layerId);
      });
  }

  public clearFilters() {
    combineLatest([
      this.store$.select(selectSelectedTab),
      this.store$.select(selectDataForSelectedTab),
    ])
      .pipe(take(1))
      .subscribe(([ tab, data ]) => {
        if (!tab?.layerId) {
          return;
        }
        this.simpleAttributeFilterService.removeFiltersForLayer(BaseComponentTypeEnum.ATTRIBUTE_LIST, tab.layerId, data?.featureType);
      });
  }

  public zoomToDataBounds() {
    combineLatest([
      this.store$.select(selectSelectedTab),
      this.store$.select(selectViewerId),
      this.store$.select(selectEnabledFilterGroups),
    ])
      .pipe(
        take(1),
        switchMap(([ tab, applicationId, filterGroups ]) => {
          if (!tab?.layerId || !applicationId) {
            return of(null);
          }
          return this.attributeListApiService.retrieveZoomToExtentBounds$(tab.tabSourceId, { applicationId, layerId: tab.layerId, filterGroups });
      }))
      .subscribe(bounds => {
        if (!bounds) {
          return;
        }
        this.mapService.zoomToBounds(bounds);
      });
  }
}
