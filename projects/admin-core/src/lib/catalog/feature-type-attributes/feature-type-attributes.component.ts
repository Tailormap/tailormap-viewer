import { Component, ChangeDetectionStrategy, Input, OnChanges, Output, EventEmitter, SimpleChanges, DestroyRef, signal, computed, inject, input, output } from '@angular/core';
import { AttributeDescriptorModel, FeatureTypeSettingsModel } from '@tailormap-admin/admin-api';
import { CdkDragDrop, CdkDragStart, CdkDropList, CdkDragHandle, CdkDrag } from '@angular/cdk/drag-drop';
import { ArrayHelper, EditableGridDirective, GridCellInputDirective, TooltipDirective } from '@tailormap-viewer/shared';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AttributeType, AttributeTypeHelper, GeometryType } from "@tailormap-viewer/api";
import { MatCard, MatCardTitle, MatCardContent } from '@angular/material/card';
import { MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow } from '@angular/material/table';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatIcon } from '@angular/material/icon';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';

type CheckableAttribute = 'hidden' | 'editable';

const baseAttributeColumnLabels = [ 'label-enabled', 'label-name', 'label-type', 'label-alias' ];
const baseAttributeColumns = [ 'enabled', 'name', 'type', 'alias' ];
const editableAttributeColumnLabels = ['label-editable'];
const editableAttributeColumns = ['editable'];

const attributeExtraColumnLabels = ['label-sort'];
const attributeExtraColumns = ['sort'];

@Component({
    selector: 'tm-admin-feature-type-attributes',
    templateUrl: './feature-type-attributes.component.html',
    styleUrls: ['./feature-type-attributes.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatCard,
        MatCardTitle,
        MatCardContent,
        ReactiveFormsModule,
        MatTable,
        CdkDropList,
        MatColumnDef,
        MatHeaderCellDef,
        MatHeaderCell,
        MatCheckbox,
        MatCellDef,
        MatCell,
        TooltipDirective,
        MatIcon,
        EditableGridDirective,
        GridCellInputDirective,
        CdkDragHandle,
        MatHeaderRowDef,
        MatHeaderRow,
        MatRowDef,
        MatRow,
        CdkDrag,
        MatFormField,
        MatLabel,
        MatSelect,
        MatOption,
    ],
})
export class FeatureTypeAttributesComponent implements OnChanges {
  private destroyRef = inject(DestroyRef);

  public columnLabels: string[] = [];
  public columns: string[] = [];

  private _writable: undefined | boolean;
  @Input()
  public set writable(value: undefined | boolean) {
    this._writable = value;
    this.rebuildDisplayedColumns();
  }
  public get writable(): undefined | boolean {
    return this._writable;
  }

  @Input()
  public attributes: AttributeDescriptorModel[] = [];

  @Input()
  public primaryKeyAttributeName: string | null = null;

  /** False when the title is shown elsewhere, such as in the header of a settings section. */
  @Input()
  public showTitle = true;

  @Input()
  public featureTypeSettings: FeatureTypeSettingsModel | null = null;

  /** Name of the default geometry attribute: Tailormap only uses this geometry attribute, so new features get their geometry in it. */
  public defaultGeometryAttribute = input<string | null>(null);

  @Input()
  public catalogFeatureTypeSettings: FeatureTypeSettingsModel | null = null;

  @Input()
  public set showFullSettings(showFullSettings: boolean) {
    this._showFullSettings = showFullSettings;
    this.rebuildDisplayedColumns();
  }
  public get showFullSettings() {
    return this._showFullSettings;
  }
  private _showFullSettings = false;

  public readonly geometryType = GeometryType;

  public primaryKeyText = $localize `:@@admin-core.catalog.primary-key:Primary key`;

  @Output()
  public attributeEnabledChanged = new EventEmitter<Array<{ attribute: string; checked: boolean }>>();

  @Output()
  public attributeEditableChanged = new EventEmitter<Array<{ attribute: string; checked: boolean }>>();

  @Output()
  public attributeOrderChanged = new EventEmitter<string[]>();

  /** The geometry type for new features, null for any type. Only for a generic default geometry attribute. */
  public newFeatureGeometryTypeChanged = output<GeometryType | null>();

  @Output()
  public aliasesChanged = new EventEmitter<Array<{ attribute: string; alias: string | undefined }>>();

  public catalogFeatureTypeEditable: Set<string> = new Set();

  public aliasForm: FormGroup = new FormGroup({});

  public someChecked: Record<CheckableAttribute, boolean> = { hidden: false, editable: false };
  public allChecked: Record<CheckableAttribute, boolean> = { hidden: false, editable: false };
  public checkedAttributes: Record<CheckableAttribute, Set<string>> = { hidden: new Set<string>(), editable: new Set<string>() };

  public isDragging = signal(false);
  public dragDropDisabled = signal(true);
  public selectedIndexes = signal<Set<string>>(new Set());
  public cssCountVariable = computed(() => {
    return `--selected-items-count: "${this.selectedIndexes().size}"`;
  });

  public dataAttributes: Array<AttributeDescriptorModel & { alias?: string }> = [];
  public geomAttributes: AttributeDescriptorModel[] = [];

  constructor() {
    this.rebuildDisplayedColumns();
    this.aliasForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(values => {
        const updatedAliases = Object.keys(values)
          .map(attribute => ({ attribute, alias: values[attribute] || undefined }));
        this.aliasesChanged.emit(updatedAliases);
      });
  }

  public ngOnChanges(changes: SimpleChanges): void {
    const attributesChanged = !!changes['attributes'];
    if (this.attributes && (attributesChanged || this.changedSettings(changes, 'attributeOrder'))) {
      const attributeOrder = this.featureTypeSettings?.attributeOrder || [];
      const sortedAttributes = [...this.attributes].sort(ArrayHelper.getArraySorter('name', attributeOrder));
      this.dataAttributes = sortedAttributes.filter(a => !AttributeTypeHelper.isGeometryType(a.type));
      this.geomAttributes = sortedAttributes.filter(a => AttributeTypeHelper.isGeometryType(a.type));
    }
    if (this.attributes && attributesChanged) {
      // The component is reused when another feature type is opened, which can have attributes with the same names
      this.selectedIndexes.set(new Set());
      const aliases = this.featureTypeSettings?.attributeSettings || {};
      Object.keys(this.aliasForm.controls).forEach(ctrl => this.aliasForm.removeControl(ctrl));
      this.dataAttributes.forEach(att => {
        const control = new FormControl<string>(aliases[att.name]?.title || '');
        if (!this.showFullSettings) {
          control.disable({ onlySelf: true, emitEvent: false });
        }
        this.aliasForm.addControl(att.name, control, { emitEvent: false });
      });
    }
    this.updateChecked(changes, 'hidden');
    this.updateChecked(changes, 'editable');
    this.catalogFeatureTypeEditable = new Set(this.catalogFeatureTypeSettings?.editableAttributes || []);
  }

  /**
   * Checks or unchecks all attributes. Checking all attributes as editable leaves out the primary key: an editable primary key can only
   * be set when adding a feature, and usually it is generated by the database, so it must be made editable explicitly.
   */
  public toggleAllAttributes(type: CheckableAttribute) {
    const checked = !this.allChecked[type];
    const updatedAttributesChecked = this.getToggleAllAttributes(type, checked).map(a => ({ attribute: a.name, checked }));
    if (type === 'hidden') {
      this.attributeEnabledChanged.emit(updatedAttributesChecked);
    }
    if (type === 'editable') {
      this.attributeEditableChanged.emit(updatedAttributesChecked);
    }
  }

  public toggleAttribute(type: CheckableAttribute, attribute: string) {
    const updatedAttributeChecked = [{ attribute, checked: !this.isAttributeEnabled(type, attribute) }];
    if (type === 'hidden') {
      this.attributeEnabledChanged.emit(updatedAttributeChecked);
    }
    if (type === 'editable' && !this.isEditableFieldDisabled(attribute)) {
      this.attributeEditableChanged.emit(updatedAttributeChecked);
    }
  }

  public isAttributeEnabled(type: CheckableAttribute, attribute: string) {
    return this.checkedAttributes[type].has(attribute);
  }

  public updateChecked(changes: SimpleChanges, type: CheckableAttribute) {
    const attribute = type === 'hidden' ? 'hideAttributes' : 'editableAttributes';
    if (this.changedSettings(changes, attribute)) {
      const hideAttributes = new Set((this.featureTypeSettings ? this.featureTypeSettings[attribute] : []) || []);
      this.checkedAttributes[type] = new Set(this.dataAttributes
        .map(a => a.name)
        .filter(a => type === 'hidden' ? !hideAttributes.has(a) : hideAttributes.has(a)));
      const checkedAttributes = this.checkedAttributes[type];
      this.allChecked[type] = this.getToggleAllAttributes(type, true).every(a => checkedAttributes.has(a.name));
      this.someChecked[type] = checkedAttributes.size !== 0 && !this.allChecked[type];
    }
  }

  private getToggleAllAttributes(type: CheckableAttribute, checked: boolean) {
    return type === 'editable' && checked
      ? this.dataAttributes.filter(a => a.name !== this.primaryKeyAttributeName)
      : this.dataAttributes;
  }

  public dropTable($event: CdkDragDrop<AttributeDescriptorModel[]>) {
    const attributes = [...this.dataAttributes];
    const draggedItem = attributes[$event.previousIndex].name;
    const selected = this.selectedIndexes().size > 0 && this.selectedIndexes().has(draggedItem)
      ? this.selectedIndexes()
      : new Set([draggedItem]);
    const selectedItems = attributes.filter(item => selected.has(item.name));
    let dropIndex = $event.currentIndex;
    if (selected.size > 1) {
      const selectedArray = Array.from(selected);
      selectedArray.splice(-1, 1);
      const sum = selectedArray.reduce((s, att) => {
        const idx = attributes.findIndex(a => a.name === att);
        return s + (idx <= dropIndex ? 1 : 0);
      }, 0);
      dropIndex -= sum;
    }
    const updatedAttributes = attributes.filter(item => !selected.has(item.name));
    updatedAttributes.splice(dropIndex, 0, ...selectedItems);
    this.attributeOrderChanged.emit(updatedAttributes.map(a => a.name));
  }

  private changedSettings(changes: SimpleChanges, item: keyof FeatureTypeSettingsModel) {
    if (!changes['featureTypeSettings'] || !changes['featureTypeSettings'].previousValue) {
      return true;
    }
    return this.featureTypeSettings && this.featureTypeSettings[item] !== changes['featureTypeSettings'].previousValue[item];
  }

  private rebuildDisplayedColumns(): void {
    const labels = [...baseAttributeColumnLabels];
    const cols = [...baseAttributeColumns];

    if (this.writable) {
      labels.splice(1, 0, ...editableAttributeColumnLabels);
      cols.splice(1, 0, ...editableAttributeColumns);
    }

    if (this.showFullSettings) {
      labels.push(...attributeExtraColumnLabels);
      cols.push(...attributeExtraColumns);
    }

    this.columnLabels = labels;
    this.columns = cols;
  }

  public getTooltip(attributeName: string) {
    if (this.catalogFeatureTypeSettings && !this.catalogFeatureTypeEditable.has(attributeName)) {
      return $localize `:@@admin-core.catalog.readonly-in-catalog:This attribute is set to not editable in the catalog and cannot be changed here`;
    }
    if (attributeName === this.primaryKeyAttributeName) {
      // eslint-disable-next-line max-len
      return $localize `:@@admin-core.catalog.primary-key-editable:The primary key can only be entered when adding a feature, it cannot be changed afterwards. Leave this off when the database generates the primary key.`;
    }
    return null;
  }

  /**
   * Only for the default geometry attribute with the generic geometry type: a typed column already determines the type
   * of new features. Not for a geometry collection, which is not editable in the viewer.
   */
  public canSetNewFeatureGeometryType(attribute: AttributeDescriptorModel) {
    return this.showFullSettings && this.writable
      && attribute.name === this.defaultGeometryAttribute()
      && attribute.type === AttributeType.GEOMETRY;
  }

  public isEditableFieldDisabled(attributeName: string) {
    return !this.isAttributeEnabled('hidden', attributeName)
      || (this.catalogFeatureTypeSettings && !this.catalogFeatureTypeEditable.has(attributeName));
  }

  public isEditableFieldChecked(attributeName: string) {
    return this.isAttributeEnabled('editable', attributeName)
      && this.isAttributeEnabled('hidden', attributeName)
      && (!this.catalogFeatureTypeSettings || (this.catalogFeatureTypeSettings && this.catalogFeatureTypeEditable.has(attributeName)));
  }

  public toggleSelection(row: AttributeDescriptorModel, $event: MouseEvent) {
    const currentIndexes = this.selectedIndexes();
    const id = row.name;
    if ($event.metaKey || $event.ctrlKey) {
      const updatedSet = new Set(currentIndexes);
      if (currentIndexes.has(id)) {
        updatedSet.delete(id);
      } else {
        updatedSet.add(id);
      }
      this.selectedIndexes.set(updatedSet);
    } else {
      this.selectedIndexes.set(currentIndexes.has(id) ? new Set() : new Set([id]));
    }
  }

  public dragStarted($event: CdkDragStart) {
    const dragRowClass = 'draggable-row-' + $event.source.data.name;
    const container = $event.source.dropContainer.element.nativeElement;
    container.querySelectorAll('.selected').forEach(e => {
      if (!e.classList.contains(dragRowClass)) {
        e.classList.add('hide-while-dragging');
      }
    });
    this.isDragging.set(true);
  }
}
