import {
  Component, ChangeDetectionStrategy, Input, forwardRef, DestroyRef, OnInit, Output, EventEmitter, ChangeDetectorRef, inject, input, effect,
} from '@angular/core';
import { ViewerEditFormFieldModel } from '../../models/viewer-edit-form-field.model';
import { ChoiceListSourceEnum, ChoiceListValueModel, UniqueValuesService } from '@tailormap-viewer/api';
import { Store } from '@ngrx/store';
import { selectViewerId } from '../../../../state/core.selectors';
import { filter, take } from 'rxjs';
import { TypesHelper } from '@tailormap-viewer/shared';
import { concatMap } from 'rxjs/operators';
import { ControlValueAccessor, FormControl, NG_VALUE_ACCESSOR, Validators, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatAutocompleteTrigger, MatAutocomplete } from '@angular/material/autocomplete';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { EditModelHelper } from '../../helpers/edit-model.helper';

@Component({
    selector: 'tm-select-field',
    templateUrl: './select-field.component.html',
    styleUrls: ['./select-field.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => SelectFieldComponent),
            multi: true,
        },
    ],
    imports: [
        MatFormField,
        MatLabel,
        MatInput,
        ReactiveFormsModule,
        MatAutocompleteTrigger,
        MatAutocomplete,
        MatOption,
        MatProgressSpinner,
        MatSelect,
    ],
})
export class SelectFieldComponent implements OnInit, ControlValueAccessor {
  private uniqueValueService = inject(UniqueValuesService);
  private store$ = inject(Store);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);


  @Input({ required: true })
  public item: ViewerEditFormFieldModel | null = null;

  @Input({ required: true })
  public layerId: string = '';

  /**
   * The options for an attribute in a combination list, from the edit form. They change when other fields change. Null for
   * other attributes.
   */
  public combinationOptions = input<string[] | null>(null);

  @Output()
  public changed = new EventEmitter<string | number | boolean | null>();

  @Output()
  public clearUniqueValueCacheAfterSave = new EventEmitter<string>();

  public loading = false;
  public options: ChoiceListValueModel[] = [];
  private optionsLoaded = false;
  /** The user can enter a value which is not one of the options. */
  public allowFreeInput = false;
  private useUniqueValues = false;

  public disabled = false;
  private onChange: any | null = null;
  private onTouched: any | null = null;

  public formControl = new FormControl<string | number | boolean | null>('');

  constructor() {
    effect(() => this.setCombinationOptions(this.combinationOptions()));
  }

  public ngOnInit() {
    const value = this.item?.value ?? '';
    this.allowFreeInput = !!this.item?.choiceList?.allowFreeInput && !this.item?.inCombinationList;
    this.useUniqueValues = this.item?.choiceList?.source === ChoiceListSourceEnum.UNIQUE_VALUES && !this.item?.inCombinationList;
    if (this.item?.inCombinationList) {
      this.formControl.setValue(value, { emitEvent: false });
      this.setCombinationOptions(this.combinationOptions());
    } else if (this.useUniqueValues) {
      this.options = SelectFieldComponent.withCurrentValue([], value);
    } else {
      this.options = SelectFieldComponent.withCurrentValue(this.item?.choiceList?.values || [], value);
      this.optionsLoaded = true;
    }
    if (this.item?.required) {
      this.formControl.setValidators([Validators.required]);
    }
    this.formControl.setValue(value);
    this.formControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(formValue => {
        this.valueChanged(formValue);
      });
  }

  /**
   * Adds the current value of the feature as an option if it is not one of the options. Otherwise, a value that is not in the configured
   * choices (for example existing data or an incomplete form configuration) would be shown as empty and could not be selected again after
   * changing it, making it look like editing the feature clears the value.
   */
  private static withCurrentValue(
    options: ChoiceListValueModel[],
    value: string | number | boolean | null | undefined,
  ): ChoiceListValueModel[] {
    if (value === null || typeof value === 'undefined' || value === '' || options.some(o => o.value === value)) {
      return options;
    }
    return [{ value }, ...options ];
  }

  /** Sets the options from the combination lists, parsed to the attribute type, keeping the current value visible. */
  private setCombinationOptions(combinationOptions: string[] | null) {
    if (!this.item?.inCombinationList) {
      return;
    }
    const attributeType = this.item.attributeType;
    const options = (combinationOptions || [])
      .map(option => EditModelHelper.parseValue(attributeType, option))
      .filter(option => option !== null)
      .map(option => ({ value: option }));
    this.options = SelectFieldComponent.withCurrentValue(options, this.formControl.value);
    this.optionsLoaded = true;
    this.cdr.markForCheck();
  }

  public displayLabel = (result: string | number | boolean): string => {
    const option = this.options.find(o => o.value === result);
    return option ? (option.label || `${option.value}`) : `${result}`;
  };

  public writeValue(value: string | number | boolean | null): void {
      if (this.item?.inCombinationList) {
        // The edit form can set a value which is not one of the current options (auto-fill before the options are updated).
        // Render it as an option first: mat-select only shows a value which is an option when the value is written.
        this.options = SelectFieldComponent.withCurrentValue(this.options, value);
        this.cdr.detectChanges();
      }
      this.formControl.patchValue(value);
  }

  public registerOnChange(fn: any): void {
      this.onChange = fn;
  }

  public registerOnTouched(fn: any): void {
      this.onTouched = fn;
  }

  public setDisabledState?(isDisabled: boolean): void {
      this.disabled = isDisabled;
      if (isDisabled) {
        this.formControl.disable({ emitEvent: false });
      } else {
        this.formControl.enable({ emitEvent: false });
      }
  }

  private valueChanged(value: string | number | boolean | null) {
    if (!this.item) {
      return;
    }
    const isOption = this.options.findIndex(o => o.value === value) !== -1;
    const isEmpty = value === null || value === '';
    if (this.item.inCombinationList) {
      // The edit form sets values which fit the combination lists (or clears them) before it sets the new options
      this.options = SelectFieldComponent.withCurrentValue(this.options, value);
      this.cdr.markForCheck();
    } else if (!this.allowFreeInput && !isOption && !isEmpty && typeof this.item.value !== 'undefined') {
      value = this.item.value;
      this.formControl.patchValue(value, { emitEvent: false });
      return;
    }
    if (this.onChange) {
      this.onChange(value);
    }
    this.changed.emit(value);
    this.checkUniqueValueCache(isOption);
  }

  public loadUniqueValues() {
    if (!this.item || this.optionsLoaded) {
      return;
    }
    const attribute = this.item.name;
    this.loading = true;
    this.cdr.detectChanges();
    return this.store$.select(selectViewerId)
      .pipe(
        filter(TypesHelper.isDefined),
        take(1),
        concatMap(applicationId => this.uniqueValueService.getUniqueValues$({
          attribute,
          layerId: this.layerId,
          applicationId,
        })),
      )
      .subscribe(response => {
        this.options = SelectFieldComponent.withCurrentValue(response.values.map(v => ({ value: v })), this.item?.value);
        this.loading = false;
        this.optionsLoaded = true;
        this.cdr.detectChanges();
      });
  }

  private checkUniqueValueCache(isOption: boolean) {
    if (isOption || !this.allowFreeInput || !this.useUniqueValues) {
      return;
    }
    this.store$.select(selectViewerId)
      .pipe(
        filter(TypesHelper.isDefined),
        take(1),
      )
      .subscribe(applicationId => {
        this.clearUniqueValueCacheAfterSave.emit(this.uniqueValueService.createKey({
          attribute: this.item?.name || '',
          layerId: this.layerId,
          applicationId,
        }));
      });
  }

}
