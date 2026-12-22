import { Component, ChangeDetectionStrategy, input, output, effect, signal, inject } from '@angular/core';
import { AttachmentAttributeModel } from '@tailormap-viewer/api';
import { AbstractControl, FormArray, FormControl, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import {
  MatTableDataSource, MatTable, MatColumnDef,
  MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell,
  MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow,
} from '@angular/material/table';
import { debounceTime, map } from 'rxjs';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { CdkDragDrop, CdkDropList, CdkDragHandle, CdkDrag } from '@angular/cdk/drag-drop';
import { TailormapAdminApiV1Service } from '@tailormap-admin/admin-api';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatFormField, MatError } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';

@Component({
  selector: 'tm-admin-feature-type-attachment-attributes',
  templateUrl: './feature-type-attachment-attributes.component.html',
  styleUrls: ['./feature-type-attachment-attributes.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatButton,
    MatIcon,
    MatTable,
    CdkDropList,
    MatColumnDef,
    MatHeaderCellDef,
    MatHeaderCell,
    MatCellDef,
    MatCell,
    MatFormField,
    MatInput,
    MatError,
    MatSelect,
    MatOption,
    MatIconButton,
    CdkDragHandle,
    MatHeaderRowDef,
    MatHeaderRow,
    MatRowDef,
    MatRow,
    CdkDrag,
  ],
})
export class FeatureTypeAttachmentAttributesComponent {
  private adminApiService = inject(TailormapAdminApiV1Service);

  public attachmentAttributes = input<AttachmentAttributeModel[]>([]);
  public attachmentAttributesChange = output<AttachmentAttributeModel[]>();
  /** Changes are only emitted while the form is valid, so whoever saves them must know when it isn't. */
  public validChange = output<boolean>();

  public globalMaxFileSizeMB = toSignal(this.adminApiService.getServerConfig$().pipe(
    map(config => Math.round(config.multipart.maxFileSize / 1024 / 1024))));

  public attachmentForm = new FormGroup({
    attributes: new FormArray([]),
  });
  public displayedColumns: string[] = [ 'attributeName', 'mimeType', 'maxAttachmentSize', 'actions', 'drag' ];
  public dataSource = new MatTableDataSource<any>();

  private isInitializing = false;
  public dragDropDisabled = signal(true);

  constructor() {
    this.attributes.valueChanges
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe(() => {
        if (!this.isInitializing) {
          this.emitChanges();
        }
      });

    this.attributes.valueChanges
      .pipe(debounceTime(100), takeUntilDestroyed())
      .subscribe(() => this.revalidateAttributeNames());

    this.attachmentForm.statusChanges
      .pipe(map(() => this.isValid()), takeUntilDestroyed())
      .subscribe(valid => this.validChange.emit(valid));

    effect(() => {
      const inputData = this.attachmentAttributes();
      this.initForm(inputData);
    });
  }

  public get attributes(): FormArray {
    return this.attachmentForm.get('attributes') as FormArray;
  }

  private initForm(inputData: AttachmentAttributeModel[]): void {
    this.isInitializing = true;

    // If input is empty, clear form and add one empty row
    if (!inputData || inputData.length === 0) {
      this.attributes.clear();
      this.attributes.push(this.createAttributeFormGroup());
      this.updateDataSource();
      setTimeout(() => {
        this.isInitializing = false;
      }, 0);
      return;
    }

    const inputAttributeNames = new Set(inputData.map(a => a.attributeName));
    const indicesToRemove: number[] = [];

    for (let i = 0; i < this.attributes.length; i++) {
      const formGroup = this.attributes.at(i) as FormGroup;
      const attributeName = formGroup.get('attributeName')?.value;
      if (!inputAttributeNames.has(attributeName)) {
        indicesToRemove.push(i);
      }
    }

    for (let i = indicesToRemove.length - 1; i >= 0; i--) {
      this.attributes.removeAt(indicesToRemove[i]);
    }

    // Update existing rows or add new ones
    inputData.forEach((attr, targetIndex) => {
      const existingFormGroup = this.attributes.controls.find(u => u.value.attributeName === attr.attributeName);
      if (existingFormGroup) {
        // Update existing row
        existingFormGroup.patchValue({
          mimeType: this.convertToAcceptDropdownItem(attr.mimeType),
          maxAttachmentSize: this.convertToMB(attr.maxAttachmentSize),
        }, { emitEvent: false });

        // Move to correct position if needed
        const currentIndex = this.attributes.controls.indexOf(existingFormGroup);
        if (currentIndex !== targetIndex && currentIndex !== -1) {
          const control = this.attributes.at(currentIndex);
          this.attributes.removeAt(currentIndex);
          this.attributes.insert(targetIndex, control);
        }
      } else {
        // Add new row at the correct position
        if (targetIndex < this.attributes.length) {
          this.attributes.insert(targetIndex, this.createAttributeFormGroup(attr));
        } else {
          this.attributes.push(this.createAttributeFormGroup(attr));
        }
      }
    });
    this.updateDataSource();
    setTimeout(() => {
      this.isInitializing = false;
    }, 0);
  }

  private createAttributeFormGroup(data?: AttachmentAttributeModel): FormGroup {
    return new FormGroup({
      attributeName: new FormControl(
        data?.attributeName || '',
        [ Validators.required, this.uniqueAttributeNameValidator.bind(this) ],
      ),
      mimeType: new FormControl(this.convertToAcceptDropdownItem(data?.mimeType || null)),
      maxAttachmentSize: new FormControl(this.convertToMB(data?.maxAttachmentSize) || null, [Validators.min(0)]),
    });
  }

  private uniqueAttributeNameValidator(control: AbstractControl): { [key: string]: any } | null {
    if (!control.value) {
      return null;
    }
    const currentValue = control.value.toLowerCase().trim();
    const formArray = this.attributes;
    if (!formArray) {
      return null;
    }
    const currentValues = formArray.controls.map(c => c.get('attributeName')?.value ?? '');
    const currentFieldsWithFieldValue = currentValues.filter(c => c.toLowerCase().trim() === currentValue);
    if (currentFieldsWithFieldValue.length > 1) {
      return { duplicate: true };
    }
    return null;
  }

  public addAttribute(): void {
    this.attributes.push(this.createAttributeFormGroup());
    this.updateDataSource();
    this.emitChanges();
  }

  public removeAttribute(index: number): void {
    this.attributes.removeAt(index);
    this.updateDataSource();
    this.revalidateAttributeNames();
    this.emitChanges();
  }

  public updateDataSource(): void {
    this.dataSource.data = this.attributes.controls;
  }

  public drop(event: CdkDragDrop<any[]>): void {
    const previousIndex = event.previousIndex;
    const currentIndex = event.currentIndex;
    if (previousIndex === currentIndex) {
      return;
    }
    const control = this.attributes.at(previousIndex);
    this.attributes.removeAt(previousIndex);
    this.attributes.insert(currentIndex, control);

    this.updateDataSource();
    this.emitChanges();
  }

  private revalidateAttributeNames(): void {
    for (let i = 0; i < this.attributes.length; i++) {
      const formGroup = this.attributes.at(i) as FormGroup;
      const attributeNameControl = formGroup.get('attributeName');
      attributeNameControl?.updateValueAndValidity({ emitEvent: false });
    }
    this.validChange.emit(this.isValid());
  }

  /**
   * Whether the rows are valid, apart from rows without a name: those are left out when saving, like the empty row that
   * is shown when there are no attachment attributes yet.
   */
  private isValid(): boolean {
    return this.attributes.controls.every(row => row.valid || !`${row.get('attributeName')?.value ?? ''}`.trim());
  }

  private emitChanges(): void {
    if (!this.isValid()) {
      return;
    }
    const formData: AttachmentAttributeModel[] = this.attributes.value;
    const filteredData = formData
      .filter(attr => {
        return attr.attributeName && attr.attributeName.trim() !== '';
      })
      .map(attr => ({
        ...attr,
        mimeType: this.convertFromAcceptDropdownItem(attr.mimeType),
        maxAttachmentSize: this.convertFromMB(attr.maxAttachmentSize),
      }));
    const currentInput = this.attachmentAttributes();
    if (this.hasChanges(filteredData, currentInput)) {
      this.attachmentAttributesChange.emit(filteredData);
    }
  }

  private hasChanges(newData: AttachmentAttributeModel[], currentData: AttachmentAttributeModel[]): boolean {
    if (newData.length !== currentData.length) {
      return true;
    }
    for (let i = 0; i < newData.length; i++) {
      const newAttr = newData[i];
      const currentAttr = currentData[i];
      if (
        newAttr.attributeName !== currentAttr.attributeName ||
        newAttr.mimeType !== currentAttr.mimeType ||
        newAttr.maxAttachmentSize !== currentAttr.maxAttachmentSize
      ) {
        return true;
      }
    }
    return false;
  }

  private convertToMB(size: number | null | undefined) {
    if (typeof size === 'undefined' || size === null) {
      return null;
    }
    return size / 1024 / 1024;
  }

  private convertFromMB(size: number | null | undefined) {
    if (typeof size === 'undefined' || size === null) {
      return null;
    }
    return size * 1024 * 1024;
  }

  private static acceptDropdownList = [
    [ 'images', 'image/*' ],
    [ 'pdfs', '.pdf' ],
    [ 'docs', '.pdf, .doc, .docx, .xls, .xlsx, .ppt, .pptx, .odt, .ods' ],
  ];

  private convertToAcceptDropdownItem(mimeType: string | null): string {
    if (mimeType === null || mimeType.trim() === '') {
      return '';
    }
    const dropdownItem = FeatureTypeAttachmentAttributesComponent.acceptDropdownList.find(i => i[1] === mimeType);
    return dropdownItem ? dropdownItem[0] : '';
  }

  private convertFromAcceptDropdownItem(item: string | null): string | null {
    if (item === '') {
      return null;
    }
    const dropdownItem = FeatureTypeAttachmentAttributesComponent.acceptDropdownList.find(i => i[0] === item);
    return dropdownItem ? dropdownItem[1] : null;
  }
}
