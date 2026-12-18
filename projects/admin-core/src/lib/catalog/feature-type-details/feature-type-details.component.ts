import { Component, OnInit, ChangeDetectionStrategy, inject, linkedSignal } from '@angular/core';
import { concatMap, distinctUntilChanged, map, Observable, of, switchMap } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { FeatureTypeModel } from '@tailormap-admin/admin-api';
import { FeatureSourceService } from '../services/feature-source.service';
import { ExtendedCatalogModelHelper } from '../helpers/extended-catalog-model.helper';
import { Store } from '@ngrx/store';
import { selectFeatureSourceByFeatureTypeId } from '../state/catalog.selectors';
import { FeatureTypeFormComponent } from '../feature-type-form/feature-type-form.component';
import { AsyncPipe } from '@angular/common';

@Component({
    selector: 'tm-admin-feature-type-details',
    templateUrl: './feature-type-details.component.html',
    styleUrls: ['./feature-type-details.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ FeatureTypeFormComponent, AsyncPipe ],
})
export class FeatureTypeDetailsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private store$ = inject(Store);
  private featureSourceService = inject(FeatureSourceService);
  private router = inject(Router);

  private expandedSectionsInUrl = toSignal(this.route.queryParamMap.pipe(
    map(params => (params.get('sections') ?? '').split(',').filter(section => section !== '')),
  ), { initialValue: [] });

  /**
   * The expanded sections, also kept in the URL so they stay expanded when moving to another feature type. Kept here too,
   * so the page doesn't depend on the URL update succeeding (another navigation can cancel it).
   */
  public expandedSections = linkedSignal(() => this.expandedSectionsInUrl());

  public expandedSectionsChanged(sections: string[]) {
    this.expandedSections.set(sections);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { sections: sections.length ? sections.join(',') : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  public featureType$: Observable<FeatureTypeModel | null> = of(null);

  public ngOnInit(): void {
    this.featureType$ = this.route.paramMap.pipe(
      map(params => params.get('featureTypeId')),
      distinctUntilChanged(),

      switchMap(featureTypeId => {
        if (typeof featureTypeId !== 'string') {
          return of(null);
        }
        return this.store$.select(selectFeatureSourceByFeatureTypeId(featureTypeId))
          .pipe(
            concatMap(featureSource => {
              if (!featureSource) {
                return of(null);
              }
              return this.featureSourceService.getDraftFeatureType$(
                ExtendedCatalogModelHelper.getFeatureTypeId(featureTypeId, featureSource.id),
                featureSource.id,
              );
            }),
          );
      }),
    );
  }

}
