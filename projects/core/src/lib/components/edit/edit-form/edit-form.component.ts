import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, Output, inject, signal } from '@angular/core';
import { FormHelper } from '../helpers/form.helper';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, map, merge, Observable, Subscription, take } from 'rxjs';
import { AuthenticatedUserService, CombinationListModel, FormTabModel, SecurityModel } from '@tailormap-viewer/api';
import { EditModelHelper } from '../helpers/edit-model.helper';
import { ViewerEditFormFieldModel } from '../models/viewer-edit-form-field.model';
import { DateTime } from 'luxon';
import { EditFormInput } from '../models/edit-form-input.model';
import { MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { SelectFieldComponent } from '../fields/select-field/select-field.component';
import { DatetimeFieldComponent, SnackBarMessageComponent } from '@tailormap-viewer/shared';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CombinationListHelper, CombinationValues } from '../helpers/combination-list.helper';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { NgTemplateOutlet } from '@angular/common';


@Component({
    selector: 'tm-edit-form',
    templateUrl: './edit-form.component.html',
    styleUrls: ['./edit-form.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatFormField,
    MatLabel,
    MatInput,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatSuffix,
    MatDatepicker,
    SelectFieldComponent,
    DatetimeFieldComponent,
    MatCheckbox,
    MatTabGroup,
    MatTab,
    NgTemplateOutlet,
  ],
})
export class EditFormComponent implements OnDestroy {
  private cdr = inject(ChangeDetectorRef);
  private authenticatedUserService = inject(AuthenticatedUserService);
  private snackBar = inject(MatSnackBar);

  private _input: EditFormInput | undefined;

  private currentFormSubscription: Subscription | undefined;
  public formConfig: ViewerEditFormFieldModel[] = [];
  public tabs: FormTabModel[] = [];
  public userDetails$: Observable<SecurityModel | null>;
  /** The options of the fields in a combination list, by attribute name. */
  public combinationOptions = signal<Record<string, string[]>>({});
  private applyingCombinationLists = false;

  @Input({ required: true })
  public set input(input: EditFormInput | undefined) {
    this._input = input;
    this.layerId = input?.details?.id || '';
    this.createForm();
  }
  public get input(): EditFormInput | undefined {
    return this._input;
  }

  @Output()
  public featureAttributeChanged = new EventEmitter<{ attribute: string; value: any; invalid?: boolean }>();

  @Output()
  public clearUniqueValueCacheAfterSave = new EventEmitter<string>();

  public form: FormGroup = new FormGroup({});

  public layerId: string = '';

  constructor() {
    this.userDetails$ = this.authenticatedUserService.getUserDetails$();
  }

  public ngOnDestroy() {
    if (this.currentFormSubscription) {
      this.currentFormSubscription.unsubscribe();
    }
  }

  private createForm() {
    if (this.currentFormSubscription) {
      this.currentFormSubscription.unsubscribe();
    }
    if (!this.input?.details || !this.input?.feature) {
      return;
    }
    this.formConfig = EditModelHelper.createEditModel(
      this.input.feature.feature,
      this.input.details,
      this.input.feature.columnMetadata,
      this.input.isNewFeature ?? false,
    );
    this.tabs = this.input.details.form?.options?.tabs ?? [];
    this.form = FormHelper.createForm(this.formConfig);

    const changes$ = Object.keys(this.form.controls)
      .map(key => {
        const control = this.form.get(key);
        if (control) {
          return control.valueChanges.pipe(
            debounceTime(250),
            map(value => [ key, value ]),
          );
        }
        return null;
      })
      .filter((valueChanges$): valueChanges$ is FormGroup['valueChanges'] => !!valueChanges$);
    this.currentFormSubscription = new Subscription();
    this.currentFormSubscription.add(merge(...changes$)
      .subscribe(([ changedKey, value ]) => {
        const val = FormHelper.getFormValue(value);
        this.featureAttributeChanged.emit({ attribute: changedKey, value: val, invalid: !this.form.valid });
      }));

    // Without debounce, so the options are up to date before the user opens the next field
    this.getCombinationListFields().forEach(field => {
      this.currentFormSubscription?.add(this.form.get(field.name)?.valueChanges.subscribe(() => {
        if (!this.applyingCombinationLists) {
          this.applyCombinationLists(field.name);
        }
      }));
    });
    this.applyCombinationLists();

    this.userDetails$.pipe(take(1)).subscribe(userDetails => {
      // Auto-fill fields with username/date/timestamp
      this.formConfig.forEach(field => {
        const control = this.form.get(field.name);
        if (control) {
          if (field.autoFillUser) {
            control.setValue(userDetails?.username ?? '');
          }
          if (field.autoFillDate) {
            if (field.controlType === 'date') {
              control.setValue(DateTime.now().toISODate());
            } else if (field.controlType === 'datetime') {
              control.setValue(DateTime.now().toISO());
            }
          }
        }
      });
    });

    this.form.markAllAsTouched();
    this.cdr.detectChanges();
  }

  private getCombinationLists(): CombinationListModel[] {
    return this.input?.details?.combinationLists || [];
  }

  private getCombinationListFields(): ViewerEditFormFieldModel[] {
    return this.formConfig.filter(field => field.inCombinationList);
  }

  /** The values of all fields in a combination list, including disabled (read-only) fields. */
  private getCombinationValues(): CombinationValues {
    const rawValue = this.form.getRawValue();
    return Object.fromEntries(this.getCombinationListFields()
      .map(field => [ field.name, CombinationListHelper.toValue(rawValue[field.name]) ]));
  }

  /**
   * Applies the combination lists after the user changed a field, or for all fields when the form is created. After a change
   * to a non-empty value, fields after it which no longer fit are cleared and required fields with one option are filled.
   * Clearing a field changes nothing else. Then the options of all fields are updated and a field without options is disabled.
   * Read-only fields are never cleared or filled. When the form is created, nothing is cleared or filled: a stored value which
   * does not fit stays.
   */
  private applyCombinationLists(changedAttribute?: string) {
    const lists = this.getCombinationLists();
    const fields = this.getCombinationListFields();
    if (lists.length === 0 || fields.length === 0) {
      return;
    }
    this.applyingCombinationLists = true;
    try {
      const values = this.getCombinationValues();
      if (changedAttribute && values[changedAttribute] !== null) {
        const cleared = this.clearNoLongerFitting(changedAttribute, values, lists, fields);
        const filled = this.autoFill(values, lists, fields);
        this.showCleared(changedAttribute, cleared.filter(attribute => !filled.includes(attribute)), fields);
      }
      const options: Record<string, string[]> = {};
      fields.forEach(field => {
        options[field.name] = CombinationListHelper.getOptions(field.name, values, lists);
        const control = this.form.get(field.name);
        if (field.readOnly || !control) {
          return;
        }
        // A disabled control does not count for the validity of the form, so a field without options is not required
        if (options[field.name].length === 0) {
          control.disable({ emitEvent: false });
        } else {
          control.enable({ emitEvent: false });
        }
      });
      this.combinationOptions.set(options);
    } finally {
      this.applyingCombinationLists = false;
    }
  }

  /** Clears the editable fields which no longer fit, returns their attribute names. */
  private clearNoLongerFitting(
    changedAttribute: string,
    values: CombinationValues,
    lists: CombinationListModel[],
    fields: ViewerEditFormFieldModel[],
  ): string[] {
    const editable = new Set(fields.filter(field => !field.readOnly).map(field => field.name));
    const cleared = CombinationListHelper.getNoLongerFitting(changedAttribute, values, lists)
      .filter(attribute => editable.has(attribute));
    cleared.forEach(attribute => {
      this.form.get(attribute)?.setValue(null);
      values[attribute] = null;
    });
    return cleared;
  }

  /** Tells the user which fields were cleared; a field which was filled again right away is left out. */
  private showCleared(changedAttribute: string, cleared: string[], fields: ViewerEditFormFieldModel[]) {
    if (cleared.length === 0) {
      return;
    }
    const getLabel = (attribute: string) => fields.find(field => field.name === attribute)?.label || attribute;
    const changedLabel = getLabel(changedAttribute);
    const clearedLabels = cleared.map(getLabel).join(', ');
    SnackBarMessageComponent.open$(this.snackBar, {
      message: $localize `:@@core.edit.combination-list-cleared:Cleared because they do not fit ${changedLabel}:changedLabel:: ${clearedLabels}:clearedLabels:`,
      duration: 5000,
      showDuration: true,
      showCloseButton: true,
    }).subscribe();
  }

  /** Fills the required fields with one option, returns their attribute names. */
  private autoFill(values: CombinationValues, lists: CombinationListModel[], fields: ViewerEditFormFieldModel[]): string[] {
    const fillable = new Map(fields.filter(field => !field.readOnly && field.required).map(field => [ field.name, field ]));
    const filled = CombinationListHelper.getAutoFill(values, lists, new Set(fillable.keys()));
    Object.entries(filled).forEach(([ attribute, value ]) => {
      const field = fillable.get(attribute);
      if (!field) {
        return;
      }
      this.form.get(attribute)?.setValue(EditModelHelper.parseValue(field.attributeType, value));
      values[attribute] = value;
    });
    return Object.keys(filled).filter(attribute => fillable.has(attribute));
  }

  public getControl(name: string): FormControl {
    const control = this.form.get(name);
    if (!control) {
      throw new Error(`Control with name ${name} not found`);
    }
    return control as FormControl;
  }
}
