import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DOCUMENT, inject, OnDestroy, OnInit } from '@angular/core';
import { distinctUntilChanged, map, Observable, of, Subject, takeUntil } from 'rxjs';
import { ActivatedRoute, UrlSegment } from '@angular/router';
import { Store } from '@ngrx/store';
import { selectViewerErrorMessage, selectViewerLoadingState, selectViewerTitle } from '../../state/core.selectors';
import { LoadingStateEnum, ErrorMessageComponent } from '@tailormap-viewer/shared';
import { ApplicationStyleService } from '../../services/application-style.service';
import { ApplicationBookmarkService } from '../../services/application-bookmark/application-bookmark.service';
import { MobileLayoutService } from '../../services/viewer-layout/mobile-layout.service';
import { LoadViewerService } from '../../services/load-viewer.service';
import { ViewerActiveService } from '../../services/viewer-active.service';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { EmbeddedLayoutComponent } from '../../layout/embedded-layout/embedded-layout.component';
import { MobileLayoutComponent } from '../../layout/mobile-layout/mobile-layout.component';
import { BaseLayoutComponent } from '../../layout/base-layout/base-layout.component';
import { AsyncPipe } from '@angular/common';
import { WindowTitleService } from '../../services/window-title.service';

@Component({
    selector: 'tm-viewer-app',
    templateUrl: './viewer-app.component.html',
    styleUrls: ['./viewer-app.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatIcon,
        ErrorMessageComponent,
        MatProgressSpinner,
        EmbeddedLayoutComponent,
        MobileLayoutComponent,
        BaseLayoutComponent,
        AsyncPipe,
    ],
})
export class ViewerAppComponent implements OnInit, OnDestroy {
  private store$ = inject(Store);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);
  private applicationBookmarkService = inject(ApplicationBookmarkService);
  private appStyleService = inject(ApplicationStyleService);
  private document = inject<Document>(DOCUMENT);
  private mobileLayoutService = inject(MobileLayoutService);
  private loadViewerService = inject(LoadViewerService);
  private viewerActiveService = inject(ViewerActiveService);
  private windowTitleService = inject(WindowTitleService);

  private destroyed = new Subject();
  public isLoading = false;
  public loadingFailed = false;
  public isLoaded = false;
  public errorMessage$: Observable<string | undefined> = of(undefined);
  public isEmbedded$: Observable<boolean> = of(false);
  public isMobileLayoutEnabled$ = this.mobileLayoutService.isMobileLayoutEnabled$;


  public ngOnInit(): void {
    this.viewerActiveService.setActive(true);
    this.route.url
      .pipe(
        takeUntil(this.destroyed),
        map((urls: UrlSegment[]) => {
          if (urls.length === 2) {
            const kind = urls[0].path;
            const name = urls[1].path;
            if ([ 'app', 'service' ].includes(kind)) {
              return { id: `${kind}/${name}` };
            }
          }
          return undefined;
        }),
        distinctUntilChanged((v1, v2) => v1 === v2 || v1?.id === v2?.id),
      )
      .subscribe(loadViewerParams => {
        this.appStyleService.resetStyling();
        this.loadViewerService.loadViewer(loadViewerParams?.id);
      });

    this.errorMessage$ = this.store$.select(selectViewerErrorMessage);
    this.store$.select(selectViewerLoadingState)
      .pipe(takeUntil(this.destroyed))
      .subscribe(loadingState => {
        this.isLoaded = loadingState === LoadingStateEnum.LOADED;
        this.isLoading = loadingState === LoadingStateEnum.LOADING;
        this.loadingFailed = loadingState === LoadingStateEnum.FAILED;
        this.isEmbedded$ = this.applicationBookmarkService.isEmbeddedApplication$();
        this.cdr.detectChanges();
      });

    this.store$.select(selectViewerTitle)
      .pipe(takeUntil(this.destroyed))
      .subscribe({
        next: (title) => {
          this.windowTitleService.setTitle(title);
        },
        complete: () => {
          this.windowTitleService.clearTitle();
        },
      });

  }

  public ngOnDestroy() {
    this.viewerActiveService.setActive(false);
    this.appStyleService.resetStyling();
    this.destroyed.next(null);
    this.destroyed.complete();
  }

}
