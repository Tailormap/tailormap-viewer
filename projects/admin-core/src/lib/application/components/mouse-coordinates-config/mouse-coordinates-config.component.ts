import { ChangeDetectionStrategy, Component, DestroyRef, Input, computed, inject } from '@angular/core';
import {
  BaseComponentTypeEnum,
  MOUSE_COORDINATES_MAP_PROJECTION,
  MouseCoordinatesConfigModel,
  MouseCoordinatesDisplayConfigModel,
  MouseCoordinatesFormat,
} from '@tailormap-viewer/api';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import { nanoid } from 'nanoid';
import { ComponentConfigurationService } from '../../services/component-configuration.service';
import { ConfigurationComponentModel } from '../configuration-component.model';
import { ConfigService } from '../../../config/services/config.service';
import { BaseComponentConfigComponent } from '../base-component-config/base-component-config.component';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { InfoMessageComponent } from '@tailormap-viewer/shared';

type DisplayFormType = FormGroup<{
  id: FormControl<string>;
  label: FormControl<string>;
  projection: FormControl<string>;
  format: FormControl<MouseCoordinatesFormat>;
}>;

@Component({
  selector: 'tm-admin-mouse-coordinates-config',
  templateUrl: './mouse-coordinates-config.component.html',
  styleUrls: ['./mouse-coordinates-config.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BaseComponentConfigComponent,
    InfoMessageComponent,
    ReactiveFormsModule,
    MatFormField,
    MatLabel,
    MatSelect,
    MatOption,
    MatIconButton,
    MatIcon,
    MatInput,
    MatButton,
  ],
})
export class MouseCoordinatesConfigComponent implements ConfigurationComponentModel<MouseCoordinatesConfigModel> {
  private componentConfigService = inject(ComponentConfigurationService);
  private destroyRef = inject(DestroyRef);
  private selectedProjections = toSignal(inject(ConfigService).getSelectedCoordinateReferenceSystems$(), { initialValue: [] });

  @Input()
  public type: BaseComponentTypeEnum | undefined;

  @Input()
  public label: string | undefined;

  @Input()
  public set config(config: MouseCoordinatesConfigModel | undefined) {
    this._config = config;
    this.initForm(config);
  }

  public get config() {
    return this._config;
  }

  private _config: MouseCoordinatesConfigModel | undefined;

  public formGroup = new FormGroup({
    displays: new FormArray<DisplayFormType>([]),
  });

  public projections = computed(() => [
    {
      code: MOUSE_COORDINATES_MAP_PROJECTION,
      label: $localize `:@@admin-core.components.mouse-coordinates-map-crs:Map CRS`,
    },
    { code: 'EPSG:4326', label: 'EPSG:4326 (WGS84)' },
    ...this.selectedProjections().map(p => ({ code: p.code, label: p.name })),
  ]);

  public get displayList() {
    return this.formGroup.get('displays') as FormArray<DisplayFormType>;
  }

  constructor() {
    this.formGroup.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef), debounceTime(250))
      .subscribe(() => this.saveConfig());
  }

  public initForm(config: MouseCoordinatesConfigModel | undefined) {
    const displays = config?.displays || [];
    const configuredIds = new Set(displays.map(display => display.id));

    for (let index = this.displayList.length - 1; index >= 0; index--) {
      const id = this.displayList.at(index).controls.id.value;
      if (!configuredIds.has(id)) {
        this.displayList.removeAt(index, { emitEvent: false });
      }
    }

    const existingIds = new Set(this.displayList.controls.map(group => group.controls.id.value));
    displays.forEach(display => {
      if (existingIds.has(display.id)) {
        this.displayList.controls.find(group => group.controls.id.value === display.id)?.patchValue(display, { emitEvent: false });
      } else {
        this.displayList.push(this.createForm(display), { emitEvent: false });
      }
    });
  }

  public addDisplay() {
    this.displayList.push(this.createForm());
    this.saveConfig();
  }

  public deleteDisplay(displayIndex: number) {
    this.displayList.removeAt(displayIndex);
    this.saveConfig();
  }

  private saveConfig() {
    const values = this.formGroup.getRawValue();
    const displays = values.displays.map<MouseCoordinatesDisplayConfigModel>(display => {
      const projection = display.projection || MOUSE_COORDINATES_MAP_PROJECTION;
      const format: MouseCoordinatesFormat =
        projection === 'EPSG:4326'
          ? (display.format || 'xy')
          : 'xy';

      return {
        id: display.id || nanoid(),
        label: display.label?.trim() || undefined,
        projection,
        format,
      };
    });

    this.componentConfigService.updateConfigForKey<MouseCoordinatesConfigModel>(this.type, 'displays', displays);
  }

  private createForm(display?: MouseCoordinatesDisplayConfigModel): DisplayFormType {
    return new FormGroup({
      id: new FormControl<string>(display?.id || nanoid(), { nonNullable: true }),
      label: new FormControl<string>(display?.label || '', { nonNullable: true }),
      projection: new FormControl<string>(display?.projection || MOUSE_COORDINATES_MAP_PROJECTION, { nonNullable: true }),
      format: new FormControl<MouseCoordinatesFormat>(display?.format || 'xy', { nonNullable: true }),
    });
  }
}
