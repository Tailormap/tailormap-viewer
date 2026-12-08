import { ChangeDetectionStrategy, Component, EventEmitter, inject, Input, OnDestroy, OnInit, Output } from '@angular/core';
import {
  AppLayerSettingsModel, AppTreeLayerNodeModel, FeatureTypeModel, FormModel, FormSummaryModel, GeoServiceProtocolEnum, SearchIndexModel,
} from '@tailormap-admin/admin-api';
import { Store } from '@ngrx/store';
import { selectDisabledComponentsForSelectedApplication, selectSelectedApplicationLayerSettings } from '../state/application.selectors';
import {
  BehaviorSubject, combineLatest, debounceTime, distinctUntilChanged, map, Observable, of, startWith, Subject, switchMap, take, takeUntil,
} from 'rxjs';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { LoadingStateEnum, Tileset3dStyleHelper, TreeModel, SliderComponent, TooltipDirective, ErrorMessageComponent } from '@tailormap-viewer/shared';
import { ExtendedGeoServiceAndLayerModel } from '../../catalog/models/extended-geo-service-and-layer.model';
import { MatDialog } from '@angular/material/dialog';
import { ExtendedFeatureTypeModel } from '../../catalog/models/extended-feature-type.model';
import { selectFeatureSourceAndFeatureTypesById, selectGeoServiceLayersByGeoServiceId } from '../../catalog/state/catalog.selectors';
import {
  ApplicationLayerAttributeSettingsComponent,
} from '../application-layer-attribute-settings/application-layer-attribute-settings.component';
import { ExtendedFeatureSourceModel } from '../../catalog/models/extended-feature-source.model';
import { FeatureSourceService } from '../../catalog/services/feature-source.service';
import { selectForms, selectFormsForFeatureType, selectFormsLoadStatus } from '../../form/state/form.selectors';
import { FormService } from '../../form/services/form.service';
import { selectSearchIndexesForFeatureType, selectSearchIndexesLoadStatus } from '../../search-index/state/search-index.selectors';
import { SearchIndexService } from '../../search-index/services/search-index.service';
import { ConfigService } from '../../config/services/config.service';
import {
  ApplicationFeature, ApplicationFeatureSwitchService, BaseComponentTypeEnum, HiddenLayerFunctionality, Tileset3dStyle, WmsStyleModel,
} from '@tailormap-viewer/api';
import { GeoServiceHelper } from '../../catalog/helpers/geo-service.helper';
import { AdminProjectionsHelper, ProjectionAvailability } from '../helpers/admin-projections-helper';
import { CdkDragDrop, moveItemInArray, CdkDropList, CdkDrag, CdkDragHandle } from '@angular/cdk/drag-drop';
import { CatalogShortcutButtonsComponent } from '../../catalog/catalog-shortcut-buttons/catalog-shortcut-buttons.component';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { MatSelectionList, MatListOption, MatListItemTitle, MatListItemLine } from '@angular/material/list';
import { MatIcon } from '@angular/material/icon';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatButton } from '@angular/material/button';
import { MatSelect, MatOption } from '@angular/material/select';
import { FormWarningMessageComponent } from '../../form/form-warning-message/form-warning-message.component';
import { ProjectionAvailabilityComponent } from '../../catalog/projection-availability/projection-availability.component';
import { AsyncPipe } from '@angular/common';
import { LayerDescriptionFieldComponent } from '../../shared/components/layer-description-field/layer-description-field.component';

type FeatureSourceAndType = {
  featureSource: ExtendedFeatureSourceModel;
  featureType: ExtendedFeatureTypeModel | null;
};

@Component({
    selector: 'tm-admin-application-layer-settings',
    templateUrl: './application-layer-settings.component.html',
    styleUrls: ['./application-layer-settings.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    CatalogShortcutButtonsComponent,
    MatFormField,
    MatLabel,
    MatInput,
    SliderComponent,
    CdkTextareaAutosize,
    MatSelectionList,
    CdkDropList,
    MatListOption,
    CdkDrag,
    TooltipDirective,
    MatListItemTitle,
    MatListItemLine,
    MatIcon,
    CdkDragHandle,
    MatCheckbox,
    MatButton,
    MatSelect,
    MatOption,
    FormWarningMessageComponent,
    ProjectionAvailabilityComponent,
    ErrorMessageComponent,
    AsyncPipe,
    LayerDescriptionFieldComponent,
  ],
})
export class ApplicationLayerSettingsComponent implements OnInit, OnDestroy {
  private store$ = inject(Store);
  private dialog = inject(MatDialog);
  private featureSourceService = inject(FeatureSourceService);
  private formService = inject(FormService);
  private searchIndexService = inject(SearchIndexService);
  private applicationFeatureSwitchService = inject(ApplicationFeatureSwitchService);
  private configService = inject(ConfigService);
  private _node: TreeModel<AppTreeLayerNodeModel> | null = null;
  private _serviceLayer: ExtendedGeoServiceAndLayerModel | null = null;
  private prevNodeId?: string;
  private destroyed = new Subject();
  private layerSettingsSubject = new BehaviorSubject<Record<string, AppLayerSettingsModel>>({});
  private layerSettings: Record<string, AppLayerSettingsModel> = {};
  private forms = this.store$.selectSignal(selectForms);
  private formsLoadStatus = this.store$.selectSignal(selectFormsLoadStatus);
  // eslint-disable-next-line max-len
  private editingDisabledTooltip = $localize `:@@admin-core.application.layer-not-editable:This layer cannot be edited because there is no writeable feature source / type configured for this layer`;
  public layerTitle = '';
  public searchIndexEnabled$: Observable<boolean>;
  public layerIs3d = false;
  protected isWMS = false;
  protected defaultStyleName: string = '';
  protected availableStyles: WmsStyleModel[] = [];
  public layerIs3dTiles = false;
  public projectionAvailability$: Observable<ProjectionAvailability[] | null> = of(null);
  public tilesetStyleErrorMessage: string = '';
  private tilesetStyleJSONErrorMessage = $localize `:@@admin-core.application.invalid-json:Invalid JSON: `;
  private tilesetStyleConformErrorMessage = $localize `:@@admin-core.application.invalid-tileset-style:The style does not conform to the 3D Tileset Styling Language structure`;

  @Input()
  public set node(node: TreeModel<AppTreeLayerNodeModel> | null) {
    this._node = node;
    this.initForm(this._node);
    this.setTitle();
    this.prevNodeId = node?.id;
    // Call applyStyleFilteringAndSorting if serviceLayer was already set (method has its own guards)
    if (this._serviceLayer) {
      this.applyStyleFilteringAndSorting();
    }
  }
  public get node(): TreeModel<AppTreeLayerNodeModel> | null {
    return this._node;
  }

  @Input()
  public set serviceLayer(serviceLayer: ExtendedGeoServiceAndLayerModel | null) {
    this._serviceLayer = serviceLayer;
    this.initFeatureSource(serviceLayer);
    this.setTitle();
    this.projectionAvailability$ = this.getProjectionAvailability$(serviceLayer);
    if (serviceLayer?.service) {
      this.layerIs3d = GeoServiceHelper.is3dProtocol(serviceLayer.service.protocol);
      this.layerIs3dTiles = serviceLayer.service.protocol === GeoServiceProtocolEnum.TILES3D;
      this.isWMS = serviceLayer.service.protocol === GeoServiceProtocolEnum.WMS;
      this.availableStyles = serviceLayer.layer.styles || [];
      if (this.availableStyles.length > 0) {
        this.defaultStyleName = this.availableStyles[0].name;
      }
      this.applyStyleFilteringAndSorting();
    }
  }
  public get serviceLayer(): ExtendedGeoServiceAndLayerModel | null {
    return this._serviceLayer;
  }

  private featureSourceAndTypeSubject$ = new BehaviorSubject<FeatureSourceAndType | null>(null);
  public featureSourceAndType$ = this.featureSourceAndTypeSubject$.asObservable();

  private selectableFormsSubject$ = new BehaviorSubject<FormSummaryModel[]>([]);
  public selectableForms$ = this.selectableFormsSubject$.asObservable();

  private selectableSearchIndexesSubject$ = new BehaviorSubject<SearchIndexModel[]>([]);
  public selectableSearchIndexes$ = this.selectableSearchIndexesSubject$.asObservable();

  public editableTooltipSubject$ = new BehaviorSubject(this.editingDisabledTooltip);
  public editableTooltip$ = this.editableTooltipSubject$.asObservable();

  @Output()
  public layerSettingsChange = new EventEmitter<{ nodeId: string; settings: AppLayerSettingsModel | null }>();

  public layerSettingsForm = new FormGroup({
    title: new FormControl<string | null>(null),
    opacity: new FormControl<number>(100, { nonNullable: true }),
    attribution: new FormControl<string | null>(null),
    description: new FormControl<string | null>(null),
    editable: new FormControl<boolean>(false),
    formId: new FormControl<number | null>(null),
    searchIndexId: new FormControl<number | null>(null),
    autoRefreshInSeconds: new FormControl<number | null>(null),
    showFeatureInfo: new FormControl<boolean>(true),
    showInAttributeList: new FormControl<boolean>(true),
    showExport: new FormControl<boolean>(true),
    tileset3dStyle: new FormControl<string | null>(null),
    selectedStyles: new FormControl<WmsStyleModel[]>([]),
  });

  public formWarningMessageData$: Observable<{ featureType: FeatureTypeModel; layerSetting: AppLayerSettingsModel; form: FormModel } | null> = of(null);

  constructor() {
    this.searchIndexEnabled$ = this.applicationFeatureSwitchService.isFeatureEnabled$(ApplicationFeature.SEARCH_INDEX);
  }

  private setFormFieldEnabled(field: string, enabled: boolean) {
    const control = this.layerSettingsForm.get(field);
    if (control) {
      if (enabled) {
        control.enable();
      } else {
        control.disable();
      }
    }
  }

  /**
   * Get the value of a checkbox field, return the original value if it is disabled.
   */
  private getHiddenFunctionalityCheckboxValue(controlName: string, formValue: boolean, hiddenFunctionalityKey: HiddenLayerFunctionality): boolean {
    if (this.layerSettingsForm.get(controlName)?.disabled) {
      const nodeSettings = this.layerSettings[this.node?.id || -1] || {};
      return !nodeSettings.hiddenFunctionality?.includes(hiddenFunctionalityKey);
    } else {
      return formValue;
    }
  }

  /**
   * Whether the layer references a form that no longer exists. Deleting a form used by an app layer is blocked in the admin,
   * but older references can exist.
   */
  public isMissingForm(): boolean {
    const formId = this.layerSettingsForm.get('formId')?.value;
    return !!formId
      && this.formsLoadStatus() === LoadingStateEnum.LOADED
      && !this.forms().some(form => form.id === formId);
  }

  public ngOnInit(): void {
    this.store$.select(selectSelectedApplicationLayerSettings)
      .pipe(takeUntil(this.destroyed))
      .subscribe(layerSettings => {
        this.layerSettings = layerSettings;
        this.layerSettingsSubject.next(layerSettings);
        this.initForm(this.node);
        this.patchSelectedStylesInForm(this.node);
      });

    this.store$.select(selectDisabledComponentsForSelectedApplication)
      .pipe(takeUntil(this.destroyed))
      .subscribe((disabledComponents) => {
        this.setFormFieldEnabled('showFeatureInfo', !disabledComponents.includes(BaseComponentTypeEnum.FEATURE_INFO));
        this.setFormFieldEnabled('showInAttributeList', !disabledComponents.includes(BaseComponentTypeEnum.ATTRIBUTE_LIST));
        this.setFormFieldEnabled('showExport', !disabledComponents.includes(BaseComponentTypeEnum.ATTRIBUTE_LIST));
      });

    this.layerSettingsForm.valueChanges
      .pipe(
        takeUntil(this.destroyed),
        debounceTime(250),
      )
      .subscribe(value => {
        if (!this.node) {
          return;
        }

        const showFeatureInfo = this.getHiddenFunctionalityCheckboxValue('showFeatureInfo', !!value.showFeatureInfo, HiddenLayerFunctionality.featureInfo);
        const showInAttributeList = this.getHiddenFunctionalityCheckboxValue('showInAttributeList', !!value.showInAttributeList, HiddenLayerFunctionality.attributeList);
        const showExport = this.getHiddenFunctionalityCheckboxValue('showExport', !!value.showExport, HiddenLayerFunctionality.export);

        const settings = !value ? null : {
          title: value.title || undefined,
          opacity: value.opacity,
          attribution: value.attribution,
          description: value.description,
          editable: value.editable ?? undefined,
          formId: value.formId ?? null,
          searchIndexId: value.searchIndexId ?? null,
          autoRefreshInSeconds: value.autoRefreshInSeconds ?? null,
          tileset3dStyle: this.getTileset3dStyleFromString(value.tileset3dStyle),
          hiddenFunctionality: [
            ...showFeatureInfo ? [] : [HiddenLayerFunctionality.featureInfo],
            ...showInAttributeList ? [] : [HiddenLayerFunctionality.attributeList],
            ...showExport ? [] : [HiddenLayerFunctionality.export],
          ],
          selectedStyles: (this.isWMS && this.availableStyles.length > 1) ? value.selectedStyles : [],
        };
        this.layerSettingsChange.emit({ nodeId: this.node.id, settings });
      });

    this.store$.select(selectFormsLoadStatus)
      .pipe(take(1))
      .subscribe(loadStatus => {
        if (loadStatus === LoadingStateEnum.INITIAL || loadStatus === LoadingStateEnum.FAILED) {
          this.formService.loadForms();
        }
      });

    this.searchIndexEnabled$
      .pipe(
        switchMap(enabled => enabled ? this.store$.select(selectSearchIndexesLoadStatus) : of(null)),
        take(1),
      )
      .subscribe(loadStatus => {
        if (loadStatus === LoadingStateEnum.INITIAL || loadStatus === LoadingStateEnum.FAILED) {
          this.searchIndexService.loadSearchIndexes();
        }
      });

    this.featureSourceAndType$
      .pipe(takeUntil(this.destroyed))
      .subscribe((fs) => {
        this.toggleEditableEnabled(fs?.featureType?.writeable);
      });

    this.featureSourceAndType$
      .pipe(
        takeUntil(this.destroyed),
        switchMap(fs => {
          if (!fs || !fs.featureType) {
            return of([ null, null ]);
          }
          const featureTypeId = fs.featureType.originalId;
          return combineLatest([
              this.store$.select(selectFormsForFeatureType(fs.featureSource.id, fs.featureType.name)),
              this.searchIndexEnabled$
                .pipe(switchMap(enabled => enabled
                  ? this.store$.select(selectSearchIndexesForFeatureType(featureTypeId))
                  : of(null)),
                ),
            ]);
        }),
      )
      .subscribe(([ forms, searchIndexes ]) => {
        if (forms) {
          this.selectableFormsSubject$.next(forms);
        }
        if (searchIndexes) {
          this.selectableSearchIndexesSubject$.next(searchIndexes);
        }
      });

    const formIdControl = this.layerSettingsForm.get('formId');
    if (formIdControl) {
      const selectedForm$ = formIdControl.valueChanges.pipe(
        startWith(''),
        distinctUntilChanged(),
        switchMap(formId => {
          const id = formId || this.layerSettings[this.node?.id || '']?.formId;
          if (!id) {
            return of(null);
          }
          return this.formService.getForm$(+id);
        }),
      );
      this.formWarningMessageData$ = combineLatest([
        selectedForm$,
        this.layerSettingsSubject.asObservable(),
        this.featureSourceAndType$,
      ])
        .pipe(
          switchMap(([ form, layerSettings, featureSourceType ]) => {
            const layerSetting = layerSettings[this.node?.id || ''];
            if (!form || !layerSetting || !featureSourceType?.featureType) {
              return of(null);
            }
            // Follow the feature type in the store so the warning is updated after the feature type settings are changed
            // (for example by making attributes editable via the catalog shortcut button)
            return this.featureSourceService.getDraftFeatureTypeByName$(featureSourceType.featureType.name, `${featureSourceType.featureSource.id}`)
              .pipe(
                map((featureType) => {
                  if (!featureType) {
                    return null;
                  }
                  return {
                    featureType,
                    layerSetting,
                    form,
                  };
                }),
              );
          }),
        );
    }
  }

  public ngOnDestroy() {
    this.destroyed.next(null);
    this.destroyed.complete();
  }

  protected updateListOrder($event: CdkDragDrop<WmsStyleModel[], any>) {
    moveItemInArray(this.availableStyles, $event.previousIndex, $event.currentIndex);
    // Reorder selectedStyles to match the new order in availableStyles and update the form control value
    const selectedStyles = this.layerSettingsForm.get('selectedStyles')?.value || [];
    const selectedNames = new Set(selectedStyles.map(s => s.name));
    const reorderedSelectedStyles = this.availableStyles.filter(s => selectedNames.has(s.name));
    this.layerSettingsForm.get('selectedStyles')?.setValue(reorderedSelectedStyles);
  }

  protected getStyleTooltip(style: WmsStyleModel): string {
    return style.name === this.defaultStyleName ? `${style.abstractText ?? style.title ?? style.name} (default)` : style.abstractText ?? style.title ?? style.name;
  }

  private initForm(node?: TreeModel<AppTreeLayerNodeModel> | null) {
    if (!node) {
      this.layerSettingsForm.patchValue({ title: null, opacity: 100 }, { emitEvent: false });
      return;
    }
    const nodeSettings = this.layerSettings[node.id] || {};

    this.layerSettingsForm.patchValue({
      title: nodeSettings.title || null,
      opacity: nodeSettings.opacity || 100,
      attribution: nodeSettings.attribution || null,
      description: nodeSettings.description || null,
      editable: nodeSettings.editable ?? false,
      formId: nodeSettings.formId || null,
      searchIndexId: nodeSettings.searchIndexId || null,
      autoRefreshInSeconds: nodeSettings.autoRefreshInSeconds || null,
      showFeatureInfo: !nodeSettings.hiddenFunctionality?.includes(HiddenLayerFunctionality.featureInfo),
      showInAttributeList: !nodeSettings.hiddenFunctionality?.includes(HiddenLayerFunctionality.attributeList),
      showExport: !nodeSettings.hiddenFunctionality?.includes(HiddenLayerFunctionality.export),
    }, { emitEvent: false });

    if (this.prevNodeId !== node.id) {
      this.layerSettingsForm.patchValue({
        tileset3dStyle: nodeSettings.tileset3dStyle ? JSON.stringify(nodeSettings.tileset3dStyle, null, 2) : null,
      }, { emitEvent: false });
    }
  }

  private initFeatureSource(serviceLayer: ExtendedGeoServiceAndLayerModel | null) {
    if (!serviceLayer || typeof serviceLayer.layerSettings?.featureType?.featureSourceId === "undefined") {
      this.featureSourceAndTypeSubject$.next(null);
      return;
    }
    const featureSourceId = `${serviceLayer.layerSettings?.featureType?.featureSourceId}`;
    this.store$.select(selectFeatureSourceAndFeatureTypesById(featureSourceId))
      .pipe(
        take(1),
        map(featureSource => {
          if (!featureSource) {
            return null;
          }
          return {
            featureSource,
            featureType: featureSource.featureTypes.find(ft => ft.name === serviceLayer.layerSettings?.featureType?.featureTypeName) || null,
          };
        }),
      )
      .subscribe(fs => {
        this.featureSourceAndTypeSubject$.next(fs);
      });
  }

  private toggleEditableEnabled(enabled?: boolean) {
    this.editableTooltipSubject$.next(enabled ? ' ' : this.editingDisabledTooltip);
    if (enabled) {
      this.layerSettingsForm.get('editable')?.enable({ emitEvent: false });
      this.layerSettingsForm.get('formId')?.enable({ emitEvent: false });
    } else {
      this.layerSettingsForm.get('editable')?.disable({ emitEvent: false });
      this.layerSettingsForm.get('formId')?.disable({ emitEvent: false });
    }
  }

  public editAppLayerAttribute($event: MouseEvent, featureSourceAndType: FeatureSourceAndType | null) {
    $event.preventDefault();
    const nodeId = this.node?.id;
    if (!nodeId || !featureSourceAndType?.featureType?.hasAttributes) {
      return;
    }
    this.featureSourceService.loadFeatureType$(featureSourceAndType.featureType.name, featureSourceAndType.featureSource.id)
      .pipe(
        take(1),
        switchMap(featureType => {
          if (!featureType) {
            return of(null);
          }
          return ApplicationLayerAttributeSettingsComponent.open(this.dialog, {
            featureType: featureType,
            appLayerSettings: this.layerSettings[nodeId] || {},
          }).afterClosed();
        }),
        takeUntil(this.destroyed),
      )
      .subscribe(result => {
        if (!result) {
          return;
        }
        this.layerSettingsChange.emit({
          nodeId,
          settings: { ...this.layerSettings[nodeId], ...result },
        });
      });
  }

  private setTitle() {
    if (this.serviceLayer) {
      this.layerTitle =  this.serviceLayer.layer.layerSettings?.title ||  this.serviceLayer.layer.title;
    } else if (this.node) {
      this.layerTitle = this.node.label;
    } else {
      this.layerTitle = '';
    }
  }

  private getProjectionAvailability$(serviceLayer: ExtendedGeoServiceAndLayerModel | null): Observable<ProjectionAvailability[] | null> {
    if (!serviceLayer) {
      return of(null);
    }
    return combineLatest([
      this.store$.select(selectGeoServiceLayersByGeoServiceId(serviceLayer.service.id)).pipe(take(1)),
      this.configService.getSelectedCoordinateReferenceSystems$(),
    ]).pipe(
      map(([ layersInService, projections ]) => {
        return AdminProjectionsHelper.getProjectionAvailabilityForServiceLayer(serviceLayer.layer, layersInService, projections);
      }),
    );
  }

  private getTileset3dStyleFromString(styleString?: string | null): Tileset3dStyle | null {
    if (styleString) {
      try {
        const styleObject = JSON.parse(styleString);
        if (Tileset3dStyleHelper.isTileset3dStyle(styleObject)) {
          this.tilesetStyleErrorMessage = '';
          return styleObject;
        } else {
          this.tilesetStyleErrorMessage = this.tilesetStyleConformErrorMessage;
        }
      } catch (e) {
        this.tilesetStyleErrorMessage = this.tilesetStyleJSONErrorMessage + e;
      }
    }
    return null;
  }

  /**
   * Apply filtering and sorting logic for WMS styles when both node and serviceLayer are available.
   * This method can be called from either the node or serviceLayer setter.
   */
  private applyStyleFilteringAndSorting() {
    // Early return if any required dependency is missing or if there's only one style (nothing to filter/sort)
    if (!this.isWMS || !this.node || !this._serviceLayer || this.availableStyles.length <= 1) {
      return;
    }
    const configuredSelectedStyles: WmsStyleModel[] = this.layerSettings[this.node.id]?.selectedStyles || [];
    // remove any styles from the previously configured styles that are not/no longer in the available styles, to prevent invalid style selections
    const validSelectedStyles = configuredSelectedStyles.filter(style => this.availableStyles.some(s => s.name === style.name));
    if (configuredSelectedStyles.length !== validSelectedStyles.length) {
      const currentSettingsForNode = this.layerSettings[this.node.id];
      if (currentSettingsForNode) {
        this.layerSettings = {
          ...this.layerSettings, [this.node.id]: {
            ...currentSettingsForNode, selectedStyles: validSelectedStyles,
          },
        };
        this.layerSettingsSubject.next(this.layerSettings);
      }
    }

    // sort the available styles using the configured/selected styles order first (if any)
    const ordering = Object.fromEntries(validSelectedStyles.map((s, i) => [ s.name, i + 1 ]));
    this.availableStyles = this.availableStyles
      .toSorted((a, b) => (ordering[a.name] || Number.MAX_VALUE) - (ordering[b.name] || Number.MAX_VALUE));
    this.patchSelectedStylesInForm(this._node);
  }

  private patchSelectedStylesInForm(node?: TreeModel<AppTreeLayerNodeModel> | null): void {
    if (!node) {
      return;
    }
    const nodeSettings = this.layerSettings[node.id] || {};
    const selectedStyleNames = new Set((nodeSettings.selectedStyles || []).map(s => s.name));
    const selectedStyles = this.availableStyles.filter(style => selectedStyleNames.has(style.name));
    this.layerSettingsForm.patchValue({ selectedStyles: selectedStyles }, { emitEvent: false });
  }
}
