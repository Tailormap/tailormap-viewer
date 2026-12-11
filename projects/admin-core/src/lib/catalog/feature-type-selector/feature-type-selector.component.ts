import { Component, OnInit, ChangeDetectionStrategy, Input, EventEmitter, Output, OnDestroy, inject, computed, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { selectFeatureSources, selectFeatureTypesForSource } from '../state/catalog.selectors';
import { Observable, of, Subject, takeUntil, tap, withLatestFrom } from 'rxjs';
import { map } from 'rxjs/operators';
import { ExtendedFeatureSourceModel } from '../models/extended-feature-source.model';
import { TypesHelper } from '@tailormap-viewer/shared';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ExtendedFeatureTypeModel } from '../models/extended-feature-type.model';
import { GeoServiceHelper } from '../helpers/geo-service.helper';
import { FeatureSourceProtocolEnum } from '@tailormap-admin/admin-api';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { AsyncPipe } from '@angular/common';

@Component({
    selector: 'tm-admin-feature-type-selector',
    templateUrl: './feature-type-selector.component.html',
    styleUrls: ['./feature-type-selector.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        ReactiveFormsModule,
        MatFormField,
        MatLabel,
        MatSelect,
        MatOption,
        MatInput,
        AsyncPipe,
    ],
})
export class FeatureTypeSelectorComponent implements OnInit, OnDestroy {
  private store$ = inject(Store);


  private destroyed = new Subject();

  public featureSources$: Observable<ExtendedFeatureSourceModel[]> = of([]);
  public featureTypes$: Observable<ExtendedFeatureTypeModel[]> = of([]);

  private _featureSourceId: string | null = null;
  private _featureTypeName: string | null | undefined;
  private _layerName: string | null | undefined;

  private prevFeatureSourceId: string | null | undefined = null;
  private prevFeatureTypeName: string | null | undefined = null;

  @Input()
  public set featureSourceId(featureSourceId: number | string | null | undefined) {
    this._featureSourceId = TypesHelper.isDefined(featureSourceId) ? `${featureSourceId}` : null;
    this.prevFeatureSourceId = this._featureSourceId;
    this.featureTypeSelectorForm.patchValue({
      featureSourceId: this._featureSourceId,
    }, { emitEvent: false });
    this.selectedFeatureSourceId.set(this._featureSourceId);
    this.showFeatureTypesForSource(this._featureSourceId);
  }

  @Input()
  public set featureTypeName(featureTypeName: string | null | undefined) {
    this._featureTypeName = featureTypeName;
    this.prevFeatureTypeName = this._featureTypeName;
    this.featureTypeSelectorForm.patchValue({ featureTypeName }, { emitEvent: false });
    // Leave the field alone when this is the name it already stands for, such as the name just emitted while the admin types
    if (featureTypeName !== this.getFeatureTypeNameForCollectionId(this.featureTypeSelectorForm.controls.collectionId.value)) {
      this.patchCollectionId();
    }
  }

  @Input()
  public set layerName(layerName: string | null | undefined) {
    this._layerName = layerName;
    this.patchCollectionId();
  }
  public get layerName() {
    return this._layerName;
  }

  @Input()
  public set disabled(disabled: boolean) {
    if (disabled) {
      this.featureTypeSelectorForm.get('featureSourceId')?.disable({ emitEvent: false });
      this.featureTypeSelectorForm.get('featureTypeName')?.disable({ emitEvent: false });
      this.featureTypeSelectorForm.get('collectionId')?.disable({ emitEvent: false });
    } else {
      this.featureTypeSelectorForm.get('featureSourceId')?.enable({ emitEvent: false });
      this.featureTypeSelectorForm.get('featureTypeName')?.enable({ emitEvent: false });
      this.featureTypeSelectorForm.get('collectionId')?.enable({ emitEvent: false });
    }
  }

  @Input()
  public excludedFeatureSourceProtocols: FeatureSourceProtocolEnum[] | null | undefined;

  @Output()
  public featureTypeSelected = new EventEmitter<{ featureSourceId?: number; featureTypeName?: string; featureTypeId?: string }>();

  public featureTypeSelectorForm = new FormGroup({
    featureSourceId: new FormControl<string | null>(null),
    featureTypeName: new FormControl<string | null>(null),
    // An OGC API - Features source has no feature types: the admin enters the collection id instead
    collectionId: new FormControl<string>('', { nonNullable: true }),
  });

  private allFeatureSources = toSignal(this.store$.select(selectFeatureSources), { initialValue: [] });
  private selectedFeatureSourceId = signal<string | null>(null);

  public isOgcApiFeaturesSourceSelected = computed(() => this.isOgcApiFeaturesSource(this.selectedFeatureSourceId()));

  public ngOnInit(): void {
    this.featureSources$ = this.store$.select(selectFeatureSources)
      .pipe(
        map(sources => sources.filter(
          source => !this.excludedFeatureSourceProtocols?.some(excludedType => excludedType === source.protocol),
        )),
      );
    this.featureTypeSelectorForm.valueChanges
      .pipe(
        takeUntil(this.destroyed),
        withLatestFrom(this.featureTypes$),
      )
      .subscribe(([ value, featureTypes ]) => {
        const isOgcApiFeaturesSource = this.isOgcApiFeaturesSource(value.featureSourceId);
        const featureTypeName = isOgcApiFeaturesSource
          ? this.getFeatureTypeNameForCollectionId(value.collectionId)
          : value.featureTypeName;
        if (!this.changedSinceLastEmit(value.featureSourceId, featureTypeName)) {
          return;
        }
        if (!TypesHelper.isDefined(value.featureSourceId)) {
          this.featureTypeSelected.emit({
            featureSourceId: undefined,
            featureTypeName: undefined,
          });
          return;
        }
        this.featureTypeSelected.emit({
          featureSourceId: +(value.featureSourceId),
          featureTypeName: TypesHelper.isDefined(featureTypeName) ? featureTypeName : undefined,
          featureTypeId: TypesHelper.isDefined(featureTypeName) && !isOgcApiFeaturesSource
            ? featureTypes.find(f => f.name === featureTypeName)?.originalId
            : undefined,
        });
      });
    const featureSourceControl = this.featureTypeSelectorForm.get('featureSourceId');
    if (featureSourceControl) {
      featureSourceControl.valueChanges
        .pipe(takeUntil(this.destroyed))
        .subscribe((value) => {
          this.selectedFeatureSourceId.set(value);
          if (!TypesHelper.isDefined(value) || this.prevFeatureSourceId === value) {
            return;
          }
          this.featureTypeSelectorForm.patchValue({ featureTypeName: null, collectionId: '' });
          this.showFeatureTypesForSource(value);
        });
    }
  }

  public ngOnDestroy() {
    this.destroyed.next(null);
    this.destroyed.complete();
  }

  private changedSinceLastEmit(featureSourceId: string | null | undefined, featureTypeName: string | null | undefined) {
    if (this.prevFeatureSourceId !== featureSourceId || this.prevFeatureTypeName !== featureTypeName) {
      this.prevFeatureSourceId = featureSourceId;
      this.prevFeatureTypeName = featureTypeName;
      return true;
    }
    return false;
  }

  /**
   * The collection id field stores the layer name when it is empty. This and getCollectionIdForFeatureTypeName() convert between the two.
   */
  private getFeatureTypeNameForCollectionId(collectionId: string | undefined): string | undefined {
    return collectionId?.trim() || this._layerName || undefined;
  }

  /**
   * Returns an empty collection id for the layer name, see getFeatureTypeNameForCollectionId().
   */
  private getCollectionIdForFeatureTypeName(featureTypeName: string | null | undefined): string {
    return featureTypeName && featureTypeName !== this._layerName ? featureTypeName : '';
  }

  private patchCollectionId() {
    this.featureTypeSelectorForm.patchValue({
      collectionId: this.getCollectionIdForFeatureTypeName(this._featureTypeName),
    }, { emitEvent: false });
  }

  private isOgcApiFeaturesSource(featureSourceId: string | null | undefined) {
    return TypesHelper.isDefined(featureSourceId)
      && this.allFeatureSources().some(source => source.id === featureSourceId && source.protocol === FeatureSourceProtocolEnum.OGCAPIFEATURES);
  }

  private showFeatureTypesForSource(featureSourceId: string | null) {
    if (featureSourceId === null) {
      return;
    }
    this.featureTypes$ = this.store$.select(selectFeatureTypesForSource(featureSourceId))
      .pipe(
        tap(featureTypes => {
          if (this.featureTypeSelectorForm.get('featureTypeName')?.value || !this.layerName) {
            return;
          }
          const possibleFeatureType = GeoServiceHelper.findPossibleFeatureType(this.layerName, featureTypes);
          if (possibleFeatureType) {
            this.featureTypeSelectorForm.patchValue({ featureTypeName: possibleFeatureType.name });
          }
        }),
      );
  }
}
