import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, DestroyRef, ChangeDetectorRef, Input, inject } from '@angular/core';
import { FormArray, FormControl, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { ChoiceListModel, ChoiceListSourceEnum, FormFieldControlTypeEnum, FormFieldModel } from '@tailormap-viewer/api';
import { debounceTime, distinctUntilChanged, filter, map } from 'rxjs';
import { FormHelper } from '../../helpers/form.helper';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { draftFormRemoveField, draftFormUpdateField, updateDraftFormFieldValid } from '../state/form.actions';
import { selectDraftFormSelectedField } from '../state/form.selectors';
import { FeatureTypeModel } from '@tailormap-admin/admin-api';
import { EditFormFieldHelper } from '../helpers/edit-form-field.helper';
import { CdkDragDrop, moveItemInArray, CdkDropList, CdkDrag, CdkDragHandle } from '@angular/cdk/drag-drop';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatIcon } from '@angular/material/icon';
import { MatIconButton, MatButton } from '@angular/material/button';
import { AutoFocusDirective, InfoMessageComponent } from '@tailormap-viewer/shared';
import { MatDialog } from '@angular/material/dialog';
import { SettingsSectionRegistryService } from '../../shared/settings-sections/settings-section-registry.service';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { FeatureTypeFormDialogComponent } from '../../catalog/feature-type-form-dialog/feature-type-form-dialog.component';
import { FEATURE_TYPE_SETTINGS_FORM, FeatureTypeSettingsSectionEnum } from '../../catalog/feature-type-sections/feature-type-settings-form';

type ValueListFormType = FormGroup<{ value: FormControl<string>; label: FormControl<string> }>;

@Component({
    selector: 'tm-admin-edit-field',
    templateUrl: './form-edit-field.component.html',
    styleUrls: ['./form-edit-field.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        ReactiveFormsModule,
        MatFormField,
        MatLabel,
        MatInput,
        AutoFocusDirective,
        MatSelect,
        MatOption,
        MatCheckbox,
        CdkDropList,
        CdkDrag,
        MatIcon,
        CdkDragHandle,
        MatIconButton,
        MatButton,
        InfoMessageComponent,
    ],
})
export class FormEditFieldComponent implements OnInit, OnDestroy {
  private store$ = inject(Store);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);
  private dialog = inject(MatDialog);
  private adminSnackbarService = inject(AdminSnackbarService);

  public hasCombinationListsSection = inject(SettingsSectionRegistryService)
    .hasSection(FEATURE_TYPE_SETTINGS_FORM, FeatureTypeSettingsSectionEnum.COMBINATION_LISTS);


  @Input({ required: true })
  public set featureType(featureType: FeatureTypeModel | null) {
    this._featureType = featureType;
  }
  public get featureType() {
    return this._featureType;
  }

  private _featureType: FeatureTypeModel | null = null;

  public field: FormFieldModel | null = null;

  public filteredControlTypes = EditFormFieldHelper.getFilteredControlTypes();

  /** Set when the options of the field come from combination lists, which replace the control and choice list settings. */
  public combinationListInfo: string | null = null;

  /** Opens the feature type settings with only the combination lists section expanded. */
  public openCombinationLists() {
    if (!this.featureType) {
      return;
    }
    FeatureTypeFormDialogComponent.open(this.dialog, {
      featureType: this.featureType,
      expandedSection: FeatureTypeSettingsSectionEnum.COMBINATION_LISTS,
    }).afterClosed().subscribe(updatedFeatureType => {
      if (updatedFeatureType) {
        this.adminSnackbarService.showMessage($localize `:@@admin-core.feature-type-settings-updated:Feature type settings updated`);
      }
    });
  }

  public choiceListSources = [
    { value: ChoiceListSourceEnum.LIST, label: $localize `:@@admin-core.form.choice-list-source-list:Values from the list` },
    { value: ChoiceListSourceEnum.UNIQUE_VALUES, label: $localize `:@@admin-core.form.choice-list-source-unique-values:Unique values of the attribute` },
  ];

  public readonly choiceListSourceList = ChoiceListSourceEnum.LIST;

  public fieldForm = new FormGroup({
    label: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    controlType: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    required: new FormControl<boolean>(false, { nonNullable: true }),
    readOnly: new FormControl<boolean>(false, { nonNullable: true }),
    autoFillUser: new FormControl<boolean>(false, { nonNullable: true }),
    autoFillDate: new FormControl<boolean>(false, { nonNullable: true }),
    choiceListSource: new FormControl<ChoiceListSourceEnum>(ChoiceListSourceEnum.LIST, { nonNullable: true }),
    valueList: new FormArray<ValueListFormType>([]),
    allowFreeInput: new FormControl<boolean>(false, { nonNullable: true }),
  });

  public ngOnInit(): void {
    // Report validity so the form cannot be saved while this field has invalid input (which is otherwise not synced to the draft)
    this.fieldForm.valueChanges
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        map(() => this.isValidField()),
      )
      .subscribe(isValid => this.store$.dispatch(updateDraftFormFieldValid({ isValid })));

    this.fieldForm.valueChanges
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        debounceTime(250),
        filter(() => this.isValidForm()),
      )
      .subscribe(value => {
        if (!this.field) {
          return;
        }
        this.dispatchFieldModel(value, this.field);
      });

    this.store$.select(selectDraftFormSelectedField)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        distinctUntilChanged((a, b) => a?.name === b?.name && a?.tab === b?.tab),
      )
      .subscribe(field => {
        this.field = field;
        if (field) {
          this.initForm(field);
        } else {
          this.clearForm();
        }
        this.filteredControlTypes = EditFormFieldHelper.getFilteredControlTypes(field?.name, this.featureType);
        this.combinationListInfo = EditFormFieldHelper.getCombinationListInfo(field?.name, this.featureType);
        this.store$.dispatch(updateDraftFormFieldValid({ isValid: true }));
        this.cdr.detectChanges();
      });
  }

  private initForm(form: FormFieldModel) {
    this.fieldForm.patchValue({
      label: form.label,
      controlType: form.controlType,
      required: form.required,
      readOnly: form.readOnly,
      autoFillUser: form.autoFillUser,
      autoFillDate: form.autoFillDate,
      choiceListSource: form.choiceList?.source ?? ChoiceListSourceEnum.LIST,
      allowFreeInput: !!form.choiceList?.allowFreeInput,
    }, { emitEvent: false });
    const valueList = this.getValueListFormArray();
    valueList.clear({ emitEvent: false });
    if (form.choiceList?.values) {
      form.choiceList.values.forEach(v => {
        const valueForm = new FormGroup({
          label: new FormControl<string>(v.label || '', { nonNullable: true }),
          value: new FormControl<string>(typeof v.value === 'undefined' ? '' : `${v.value}`, { nonNullable: true }),
        });
        valueList.push(valueForm, { emitEvent: false });
      });
    }
  }

  private clearForm() {
    this.fieldForm.patchValue({
      label: '',
      controlType: '',
      required: false,
      readOnly: false,
      autoFillUser: false,
      autoFillDate: false,
      choiceListSource: ChoiceListSourceEnum.LIST,
      allowFreeInput: false,
    }, { emitEvent: false });
    this.getValueListFormArray().clear({ emitEvent: false });
  }

  public getValueListFormArray() {
    return this.fieldForm.get('valueList') as FormArray<ValueListFormType>;
  }

  public ngOnDestroy(): void {
    // Pending invalid input is discarded when the editor closes, so it no longer blocks saving
    this.store$.dispatch(updateDraftFormFieldValid({ isValid: true }));
  }

  private isValidForm(): boolean {
    return this.fieldForm.dirty && this.isValidField();
  }

  private isValidField(): boolean {
    const values = this.fieldForm.getRawValue();
    return FormHelper.isValidValue(values.label)
      && FormHelper.isValidValue(values.controlType)
      && this.fieldForm.valid;
  }

  public addValue() {
    const valueListForm = this.getValueListFormArray();
    const newForm = new FormGroup({
      label: new FormControl<string>('', { nonNullable: true }),
      value: new FormControl<string>('', { nonNullable: true }),
    });
    valueListForm.push(newForm, { emitEvent: false });
  }

  public removeValue(valueIdx: number) {
    this.getValueListFormArray().removeAt(valueIdx);
  }

  public delete(field: FormFieldModel | null) {
    if (!field) {
      return;
    }
    this.store$.dispatch(draftFormRemoveField({ field: field.name }));
  }

  public stopEnter($event: Event, addNewIfLast?: boolean, rowIdx?: number) {
    $event.stopPropagation();
    $event.preventDefault();
    if (addNewIfLast && rowIdx === (this.getValueListFormArray().length - 1)) {
      this.addValue();
    }
  }

  public onValueListDrop(event: CdkDragDrop<FormGroup[]>) {
    if (event.previousIndex !== event.currentIndex) {
      const formArray = this.getValueListFormArray();
      moveItemInArray(formArray.controls, event.previousIndex, event.currentIndex);

      if (!this.field) {
        return;
      }
      this.dispatchFieldModel(this.fieldForm.getRawValue(), this.field);
    }
  }

  private dispatchFieldModel(rawValue: Partial<{
    label: string;
    controlType: string;
    required: boolean;
    readOnly: boolean;
    autoFillUser: boolean;
    autoFillDate: boolean;
    choiceListSource: ChoiceListSourceEnum;
    valueList: Partial<{
      value: string; label: string;
    }>[];
    allowFreeInput: boolean;
  }>, field: FormFieldModel) {
    const controlType = EditFormFieldHelper.getControlType(rawValue.controlType);
    // Values are kept when another source is chosen, so they are not lost when switching back to the list
    const choiceList: ChoiceListModel | undefined = controlType === FormFieldControlTypeEnum.SELECT ? {
      source: rawValue.choiceListSource ?? ChoiceListSourceEnum.LIST,
      values: EditFormFieldHelper.getValueList(rawValue.valueList || []),
      allowFreeInput: !!rawValue.allowFreeInput,
    } : undefined;
    const fieldModel: FormFieldModel = {
      name: field.name,
      label: rawValue.label || field.name,
      required: typeof rawValue.required === 'undefined' ? false : rawValue.required,
      readOnly: typeof rawValue.readOnly === 'undefined' ? false : rawValue.readOnly,
      autoFillUser: typeof rawValue.autoFillUser === 'undefined' ? false : rawValue.autoFillUser,
      autoFillDate: typeof rawValue.autoFillDate === 'undefined' ? false : rawValue.autoFillDate,
      controlType,
      choiceList,
      tab: field.tab,
    };
    this.store$.dispatch(draftFormUpdateField({ field: fieldModel }));
  }
}
