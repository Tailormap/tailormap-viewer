import { ChangeDetectionStrategy, Component, DestroyRef, Input, computed, inject } from '@angular/core';
import { BaseComponentTypeEnum, CoordinateLinkWindowConfigModel, CoordinateLinkWindowConfigUrlModel } from '@tailormap-viewer/api';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ComponentConfigurationService } from '../../services/component-configuration.service';
import { ConfigurationComponentModel } from '../configuration-component.model';
import { debounceTime } from 'rxjs';
import { ConfigService } from '../../../config/services/config.service';
import { nanoid } from 'nanoid';
import { BaseComponentConfigComponent } from '../base-component-config/base-component-config.component';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatIconButton, MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { InfoMessageComponent } from '@tailormap-viewer/shared';


type UrlFormType = FormGroup<{
  id: FormControl<string>;
  url: FormControl<string>;
  alias: FormControl<string>;
  projection: FormControl<string>;
}>;

@Component({
    selector: 'tm-admin-coordinate-link-window-config',
    templateUrl: './coordinate-link-window-component-config.component.html',
    styleUrls: ['./coordinate-link-window-component-config.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        BaseComponentConfigComponent,
        InfoMessageComponent,
        ReactiveFormsModule,
        MatFormField,
        MatLabel,
        MatInput,
        MatSelect,
        MatOption,
        MatIconButton,
        MatIcon,
        MatButton,
    ],
})
export class CoordinateLinkWindowComponentConfigComponent implements ConfigurationComponentModel<CoordinateLinkWindowConfigModel> {
  private componentConfigService = inject(ComponentConfigurationService);
  private destroyRef = inject(DestroyRef);
  private selectedProjections = toSignal(inject(ConfigService).getSelectedCoordinateReferenceSystems$(), { initialValue: [] });


  @Input()
  public type: BaseComponentTypeEnum | undefined;

  @Input()
  public label: string | undefined;

  @Input()
  public set config(config: CoordinateLinkWindowConfigModel | undefined) {
    this._config = config;
    this.initForm(config);
  }
  public get config() {
    return this._config;
  }
  private _config: CoordinateLinkWindowConfigModel | undefined;

  public formGroup = new FormGroup({
    urls: new FormArray<UrlFormType>([]),
  });

  public get urlList() {
    return this.formGroup.get('urls') as FormArray<UrlFormType>;
  }

  public projections = computed(() => [
    { code: 'EPSG:4326', label: 'EPSG:4326 (WGS84)' },
    ...this.selectedProjections().map(p => ({ code: p.code, label: p.name })),
  ]);

  constructor() {
    this.formGroup.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef), debounceTime(250))
      .subscribe(() => {
        if (!this.formGroup.valid) {
          return;
        }
        this.saveConfig();
      });
  }

  public initForm(config: CoordinateLinkWindowConfigModel | undefined) {
    const curIds = new Set((config?.urls || []).map(u => u.id));
    const existingFormIds = new Set(this.urlList.controls.map(group => group.value.id ?? ''));
    const idxToRemove = this.urlList.controls
      .filter(group => !curIds.has(group.value.id ?? ''))
      .map((_group, idx) => idx);
    idxToRemove.forEach(idx => this.urlList.removeAt(idx));
    config?.urls.forEach(url => {
      if (existingFormIds.has(url.id)) {
        this.urlList.controls.find(u => u.value.id === url.id)?.patchValue({
          id: url.id,
          url: url.url,
          alias: url.alias,
          projection: url.projection,
        }, { emitEvent: false });
      } else {
        this.urlList.push(this.createForm(url), { emitEvent: false });
      }
    });
    if (this.urlList.length === 0) {
      this.addUrl();
    }
  }

  public addUrl() {
    this.urlList.push(this.createForm());
    this.saveConfig();
  }

  public deleteUrl(urlIndex: number) {
    this.urlList.removeAt(urlIndex);
    this.saveConfig();
  }

  private saveConfig() {
    const values = this.formGroup.value;
    const urls: CoordinateLinkWindowConfigUrlModel[] = (values.urls || [])
      .map<CoordinateLinkWindowConfigUrlModel>(u => {
        const url = u.url ?? '';
        let projection = u.projection ?? '';
        if (!projection && /\[lat]/i.test(url) && /\[lon]/i.test(url)) {
          projection = 'EPSG:4326';
        }
        return {
          id: u.id ?? nanoid(),
          url,
          alias: u.alias ?? '',
          projection,
        };
      });
    this.componentConfigService.updateConfigForKey<CoordinateLinkWindowConfigModel>(this.type, 'urls', urls);
  }

  private createForm(url?: CoordinateLinkWindowConfigUrlModel): UrlFormType {
    return new FormGroup({
      id: new FormControl<string>(url?.id || nanoid(), { nonNullable: true }),
      url: new FormControl<string>(url ? url.url : '', { nonNullable: true }),
      alias: new FormControl<string>(url ? url.alias : '', { nonNullable: true }),
      projection: new FormControl<string>(url ? url.projection : '', { nonNullable: true }),
    });
  }

}
