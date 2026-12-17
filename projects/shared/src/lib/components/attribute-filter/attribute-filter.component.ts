import { ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject, ChangeDetectionStrategy, input, effect } from '@angular/core';
import { Observable, of, Subject } from 'rxjs';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, take, takeUntil, tap } from 'rxjs/operators';
import { DateTime } from 'luxon';
import { AttributeType } from '@tailormap-viewer/api';
import { FilterConditionEnum } from '@tailormap-viewer/api';
import { FilterConditionModel } from '../../models/filter-condition.model';
import { AttributeFilterHelper } from '../../helpers/attribute-filter.helper';
import { FilterData, InputFilterData, OutputFilterData } from '../../models/attribute-filter-data.model';
import { MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatInput } from '@angular/material/input';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

let nextId = 0;

@Component({
    selector: 'tm-attribute-filter',
    templateUrl: './attribute-filter.component.html',
    styleUrls: ['./attribute-filter.component.css'],
    // eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [
        ReactiveFormsModule,
        MatFormField,
        MatLabel,
        MatSelect,
        MatOption,
        MatInput,
        MatDatepickerInput,
        MatDatepickerToggle,
        MatSuffix,
        MatDatepicker,
        MatCheckbox,
        MatProgressSpinner,
    ],
})
export class AttributeFilterComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private changeDetectorRef = inject(ChangeDetectorRef);


  @Input()
  public set attributeType(attributeType: AttributeType) {
    this._attributeType = attributeType;
    this.setDisabledState();
    this.updateConditions();
  }

  @Input()
  public set filter(filter: InputFilterData) {
    let value: string | DateTime = '';
    let value2: string | DateTime = '';
    if (filter.value && filter.value.length === 1 && this.isDateLikeAttributeType()) {
      value = this.toDateTime(filter.value[0]);
    } else if (filter.value && filter.value.length === 2 && this.isDateLikeAttributeType()) {
      value = this.toDateTime(filter.value[0]);
      value2 = this.toDateTime(filter.value[1]);
    } else if (filter.value && filter.value.length === 2 && filter.condition === FilterConditionEnum.NUMBER_BETWEEN_KEY) {
      value = filter.value[0];
      value2 = filter.value[1];
    } else if (filter.value && filter.value.length === 1) {
      value = filter.value[0];
    }
    const caseSensitive = this.toCaseSensitive(filter.caseSensitive);
    const invertCondition = this.toBoolean(filter.invertCondition, false);
    this.attributeFilterForm.patchValue({
      condition: filter.condition || '',
      value,
      value2,
      caseSensitive,
      invertCondition,
    }, { emitEvent: false });
    if (this.formValues && this.formValues.condition !== filter.condition && filter.condition === FilterConditionEnum.UNIQUE_VALUES_KEY) {
      this.initUniqueValues();
    }
    this.formValues = {
      condition: filter.condition,
      value: filter.value ? filter.value.map(val => this.mapValueToString(val)) : [],
      caseSensitive,
      invertCondition,
    };
  }

  @Input()
  public set uniqueValues$(uniqueValues$: Observable<string[]> | null) {
    if (!uniqueValues$) {
      return;
    }
    this.uniqueValuesLoader$ = uniqueValues$;
    this.hasUniqueValues = !!uniqueValues$;
    this.updateConditions();
    if (this.formValues && this.formValues.condition === FilterConditionEnum.UNIQUE_VALUES_KEY) {
      this.uniqueValuesLoaded = false;
      this.initUniqueValues();
    }
  }

  @Input()
  public onlyUniqueValuesCondition = false;

  /**
   * Whether the filter can match case-insensitively. When false, the "Case sensitive" checkbox is checked and disabled.
   */
  public caseInsensitiveSupported = input(true);

  @Output()
  public filterChanged: EventEmitter<OutputFilterData> = new EventEmitter<OutputFilterData>();

  private hasUniqueValues = false;
  private uniqueValuesLoader$: Observable<string[]> = of([]);
  public loadingUniqueValues = false;
  private uniqueValuesLoaded = false;
  public uniqueValues: { value: string; selected: boolean }[] = [];

  public allUniqueValuesSelected = false;
  public someUniqueValuesSelected = false;

  public attributeFilterForm = this.fb.group<{
    condition: string;
    value: string | DateTime;
    value2: string | DateTime;
    caseSensitive: boolean;
    invertCondition: boolean;
  }>({
    condition: '',
    value: '',
    value2: '',
    caseSensitive: false,
    invertCondition: false,
  });

  private _attributeType: AttributeType | null = null;

  private destroyed = new Subject();

  public filteredConditions: FilterConditionModel[] = [];

  private formValues: FilterData = {};
  public trackByIndex = (idx: number) => idx;

  public caseSensitiveHintId = `tm-attribute-filter-case-sensitive-hint-${nextId++}`;

  constructor() {
    // An effect, because the input can change after the filter was set
    effect(() => {
      const caseSensitiveControl = this.attributeFilterForm.controls.caseSensitive;
      if (this.caseInsensitiveSupported()) {
        caseSensitiveControl.enable({ emitEvent: false });
        return;
      }
      caseSensitiveControl.setValue(true, { emitEvent: false });
      caseSensitiveControl.disable({ emitEvent: false });
      this.formValues = { ...this.formValues, caseSensitive: true };
    });
  }

  public ngOnInit(): void {
    this.attributeFilterForm.valueChanges
      .pipe(
        takeUntil(this.destroyed),
        debounceTime(250),
        tap(formValues => {
          if (this.formValues.condition !== formValues.condition && formValues.condition === FilterConditionEnum.UNIQUE_VALUES_KEY) {
            this.initUniqueValues();
          }
        }),
      )
      .subscribe(formValues => {
        const condition = this.filteredConditions.find(c => c.condition === formValues.condition);
        if (!formValues.condition || !condition) {
          return;
        }
        let value = [this.mapValueToString(formValues.value)];
        if (formValues.value2) {
          value.push(this.mapValueToString(formValues.value2));
        }
        if (formValues.condition === FilterConditionEnum.UNIQUE_VALUES_KEY) {
          value = this.getSelectedUniqueValues();
        }
        // A disabled control is missing from formValues
        const caseSensitive = this.toCaseSensitive(formValues.caseSensitive);
        const invertCondition = this.toBoolean(formValues.invertCondition, false);
        const updatedValue = {
          condition: condition.condition,
          value,
          caseSensitive,
          invertCondition,
        };
        this.formValues = { ...updatedValue };
        this.filterChanged.emit({ ...updatedValue });
      });

    this.updateConditions();
  }

  public ngOnDestroy() {
    this.destroyed.next(null);
    this.destroyed.complete();
  }

  private mapValueToString(inputValue: string | DateTime | undefined | null): string {
    if (inputValue && this.isDateLikeAttributeType() && DateTime.isDateTime(inputValue)) {
      return inputValue.toISODate() || '';
    }
    if (typeof inputValue === 'string') {
      return inputValue;
    }
    return '';
  }

  private initUniqueValues() {
    if (this.loadingUniqueValues || this.uniqueValuesLoaded || !this.hasUniqueValues) {
      return;
    }
    this.loadingUniqueValues = true;
    this.uniqueValuesLoader$.pipe(take(1)).subscribe(uniqueValues => {
      const selectedItems = this.formValues && this.formValues.value && Array.isArray(this.formValues.value)
        ? new Set(this.formValues.value)
        : new Set();
      this.uniqueValues = uniqueValues.map(value => ({ value, selected: selectedItems.has(value) }));
      this.loadingUniqueValues = false;
      this.uniqueValuesLoaded = true;
      this.allUniqueValuesSelected = this.getAllUniqueValuesSelected();
      this.someUniqueValuesSelected = this.getSomeUniqueValuesSelected();
      this.changeDetectorRef.markForCheck();
    });
  }

  private getAllUniqueValuesSelected() {
    return this.uniqueValues.every(v => v.selected);
  }

  private getSomeUniqueValuesSelected() {
    return this.uniqueValues.some(v => v.selected);
  }

  public toggleAllUniqueValues() {
    this.someUniqueValuesSelected = false;
    if (this.allUniqueValuesSelected) {
      this.allUniqueValuesSelected = false;
      this.uniqueValues = this.uniqueValues.map(v => ({ ...v, selected: false }));
    } else {
      this.allUniqueValuesSelected = true;
      this.uniqueValues = this.uniqueValues.map(v => ({ ...v, selected: true }));
    }
  }

  public showValueInput() {
    return !this.showUniqueValuesInput()
      && this.formValues.condition !== FilterConditionEnum.NULL_KEY
      && (
        this._attributeType === AttributeType.STRING ||
        this._attributeType === AttributeType.INTEGER ||
        this._attributeType === AttributeType.NUMBER ||
        this._attributeType === AttributeType.DOUBLE
      );
  }

  public showCaseSensitiveInput() {
    return this._attributeType === AttributeType.STRING && this.formValues.condition !== FilterConditionEnum.UNIQUE_VALUES_KEY;
  }

  public showInvertConditionInput() {
    return this._attributeType === AttributeType.STRING ||
      this._attributeType === AttributeType.INTEGER ||
      this._attributeType === AttributeType.DOUBLE ||
      this._attributeType === AttributeType.NUMBER ||
      this.isDateLikeAttributeType();
  }

  public showValueBetweenInput() {
    return this.showValueInput() && this.formValues.condition === FilterConditionEnum.NUMBER_BETWEEN_KEY;
  }

  public showDateInput() {
    return !this.showUniqueValuesInput()
      && this.isDateLikeAttributeType()
      && this.formValues.condition !== FilterConditionEnum.NULL_KEY;
  }

  public showDateUntilInput() {
    return this.showDateInput() && this.formValues.condition === FilterConditionEnum.DATE_BETWEEN_KEY;
  }

  public showUniqueValuesInput() {
    return this.formValues.condition === FilterConditionEnum.UNIQUE_VALUES_KEY;
  }

  public setDisabledState() {
    if (this._attributeType) {
      this.attributeFilterForm.controls.condition.enable({ emitEvent: false });
      this.attributeFilterForm.controls.value.enable({ emitEvent: false });
    } else {
      this.attributeFilterForm.controls.condition.disable({ emitEvent: false });
      this.attributeFilterForm.controls.value.disable({ emitEvent: false });
    }
  }

  private updateConditions() {
    const attributeType = this._attributeType;
    if (!attributeType) {
      return;
    }
    this.filteredConditions = AttributeFilterHelper.getConditionTypes(this.hasUniqueValues)
      .filter(c => c.attributeType.length === 0 || c.attributeType.includes(attributeType));
  }

  public toggleUniqueValue(uniqueValue: string) {
    this.uniqueValues = this.uniqueValues.map(u => {
      if (u.value === uniqueValue) {
        return { ...u, selected: !u.selected };
      }
      return u;
    });

    this.allUniqueValuesSelected = this.getAllUniqueValuesSelected();
    this.someUniqueValuesSelected = this.getSomeUniqueValuesSelected();

    if (this.formValues.condition === FilterConditionEnum.UNIQUE_VALUES_KEY) {
      this.formValues.value = this.getSelectedUniqueValues();
      this.filterChanged.emit({
        condition: FilterConditionEnum.UNIQUE_VALUES_KEY,
        value: this.formValues.value,
        caseSensitive: this.formValues.caseSensitive,
        invertCondition: this.formValues.invertCondition,
      });
    }
  }

  private getSelectedUniqueValues(): string[] {
    return (this.uniqueValues || []).filter(val => val.selected).map(val => val.value);
  }

  private isDateLikeAttributeType() {
    return this._attributeType === AttributeType.DATE
      || this._attributeType === AttributeType.TIMESTAMP;
  }

  private toDateTime(value: string | DateTime) {
    if (typeof value === 'string') {
      return DateTime.fromISO(value);
    }
    return value;
  }

  private toCaseSensitive(value: string | boolean | undefined | null): boolean {
    return !this.caseInsensitiveSupported() || this.toBoolean(value, false);
  }

  private toBoolean(value: string | boolean | undefined | null, defaultValue: boolean): boolean {
    return typeof value === 'boolean' ? value : defaultValue;
  }

}
