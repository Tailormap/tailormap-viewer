import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal, OnDestroy } from '@angular/core';
import { debounceTime, distinctUntilChanged, map, merge, Observable, Subject, Subscription, takeUntil } from 'rxjs';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  AdminServerType,
  AUTHORIZATION_RULE_ANONYMOUS, AuthorizationRuleGroup, GeoServiceModel, GeoServiceProtocolEnum, GroupModel,
} from '@tailormap-admin/admin-api';
import { FormHelper } from '../../helpers/form.helper';
import { GeoServiceCreateModel } from '../models/geo-service-update.model';
import { StringHelper, AutoFocusDirective } from '@tailormap-viewer/shared';
import { GroupService } from '../../user/services/group.service';
import { GeoServiceHelper } from '../helpers/geo-service.helper';
import { MatFormField, MatLabel, MatHint } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle, MatExpansionPanelDescription } from '@angular/material/expansion';
import { MatCheckbox } from '@angular/material/checkbox';
import { PasswordFieldComponent } from '../../shared/components/password-field/password-field.component';
import { AuthorizationEditComponent } from '../../shared/components/authorization-edit/authorization-edit.component';
import { AsyncPipe } from '@angular/common';
import { MatProgressBar, ProgressBarMode } from '@angular/material/progress-bar';
import { AdminSseService, SSECapabilitiesLoadingProgressEvent } from '../../shared/services/admin-sse.service';

@Component({
    selector: 'tm-admin-geo-service-form',
    templateUrl: './geo-service-form.component.html',
    styleUrls: ['./geo-service-form.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatFormField,
    MatLabel,
    MatInput,
    AutoFocusDirective,
    MatHint,
    MatSelect,
    MatOption,
    MatExpansionPanel,
    MatExpansionPanelHeader,
    MatExpansionPanelTitle,
    MatExpansionPanelDescription,
    MatCheckbox,
    PasswordFieldComponent,
    AuthorizationEditComponent,
    AsyncPipe,
    MatProgressBar,
  ],
})
export class GeoServiceFormComponent implements OnInit, OnDestroy {

  private destroyed = new Subject<void>();
  private capabilitiesLoadingSubscription: Subscription | null = null;
  private _geoService: GeoServiceModel | null = null;

  private adminSseService = inject(AdminSseService);
  public mode = signal<ProgressBarMode>('determinate');
  public progress = signal(0);
  public showCapabilitiesLoadingProgress = signal(false);

  public protocols: GeoServiceProtocolEnum[] = [
    GeoServiceProtocolEnum.WMS,
    GeoServiceProtocolEnum.WMTS,
    GeoServiceProtocolEnum.XYZ,
    GeoServiceProtocolEnum.TILES3D,
    GeoServiceProtocolEnum.QUANTIZEDMESH,
    GeoServiceProtocolEnum.OGCAPITILES,
  ];
  public serverTypes: AdminServerType[] = [ AdminServerType.AUTO, AdminServerType.GENERIC, AdminServerType.GEOSERVER, AdminServerType.MAPSERVER ];
  private readonly XYZ_CRS_DEFAULT = 'EPSG:3857';

  @Input()
  public set geoService(geoService: GeoServiceModel | null) {
    this.geoServiceForm.patchValue({
      title: geoService ? geoService.title : '',
      protocol: geoService ? geoService.protocol : GeoServiceProtocolEnum.WMS,
      url: geoService ? geoService.url : '',
      xyzCrs: (geoService?.protocol === GeoServiceProtocolEnum.XYZ ? geoService.settings?.xyzCrs : null) || this.XYZ_CRS_DEFAULT,
      serverType: geoService?.settings?.serverType || AdminServerType.AUTO,
      useProxy: geoService?.settings?.useProxy || false,
      username: geoService?.authentication?.username || '',
      password: geoService?.authentication?.password || '',
      authorizationRules: geoService ? geoService.authorizationRules : [AUTHORIZATION_RULE_ANONYMOUS],
    }, { emitEvent: false });
    if (!geoService) {
      this.geoServiceForm.get('protocol')?.enable();
    } else {
      this.geoServiceForm.get('protocol')?.disable({ emitEvent: false });
    }
    this._geoService = geoService;
    this.listenForCapabilitiesLoadingProgress(geoService);
  }

  public get geoService(): GeoServiceModel | null {
    return this._geoService;
  }

  @Output()
  public changed = new EventEmitter<GeoServiceCreateModel | null>();

  public geoServiceForm = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    protocol: new FormControl<GeoServiceProtocolEnum>(GeoServiceProtocolEnum.WMS, { nonNullable: true }),
    url: new FormControl('', { nonNullable: true }),
    serverType: new FormControl<AdminServerType>(AdminServerType.AUTO, { nonNullable: true }),
    xyzCrs: new FormControl(''),
    useProxy: new FormControl(false, { nonNullable: true }),
    username: new FormControl(''),
    password: new FormControl(''),
    authorizationRules: new FormControl<AuthorizationRuleGroup[]>([]),
  });

  public groups$: Observable<GroupModel[]>;
  constructor() {
      const groupDetailsService = inject(GroupService);

      this.groups$ = groupDetailsService.getGroups$();
  }

  private formHasAuthentication() {
    const value = this.geoServiceForm.getRawValue();
    return StringHelper.isNotBlank(value.username) && StringHelper.isNotBlank(value.password);
  }

  public isXyz() {
    return this.geoServiceForm.get('protocol')?.value === GeoServiceProtocolEnum.XYZ;
  }

  public isWms() {
    return this.geoServiceForm.get('protocol')?.value === GeoServiceProtocolEnum.WMS;
  }

  public isQuantizedMesh() {
    return this.geoServiceForm.get('protocol')?.value === GeoServiceProtocolEnum.QUANTIZEDMESH;
  }

  public isOgcApiTiles() {
    return this.geoServiceForm.get('protocol')?.value === GeoServiceProtocolEnum.OGCAPITILES;
  }

  public is3d() {
    return GeoServiceHelper.is3dProtocol(this.geoServiceForm.get('protocol')!.value);
  }

  public ngOnInit(): void {
    this.geoServiceForm.valueChanges
      .pipe(
        takeUntil(this.destroyed),
        debounceTime(250),
      )
      .subscribe(value => {
        if (!this.isValidForm()) {
          this.changed.emit(null);
          return;
        }
        const protocol = this.geoService ? this.geoService.protocol : (value.protocol || GeoServiceProtocolEnum.WMS);
        this.changed.emit({
          title: value.title || '',
          url: value.url || '',
          protocol,
          settings: {
            useProxy: value.useProxy,
            xyzCrs: protocol === GeoServiceProtocolEnum.XYZ ? value.xyzCrs || this.XYZ_CRS_DEFAULT : null,
            serverType: value.serverType,
          },
          authentication: !this.formHasAuthentication() ? null : {
            method: 'password',
            username: value.username as string,
            password: value.password as string,
          },
          authorizationRules: value.authorizationRules || [],
        });
      });

    merge(
      this.geoServiceForm.controls.title.valueChanges,
      this.geoServiceForm.controls.url.valueChanges,
    )
      .pipe(
        takeUntil(this.destroyed),
        debounceTime(250),
        map(() => this.getCapabilitiesLoadingProgressTitle()),
        distinctUntilChanged(),
      )
      .subscribe(() => {
        if (!this.geoService) {
          this.listenForCapabilitiesLoadingProgress(null);
        }
      });
  }

  public ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
    this.capabilitiesLoadingSubscription?.unsubscribe();
    this.capabilitiesLoadingSubscription = null;
  }

  private listenForCapabilitiesLoadingProgress(geoService: GeoServiceModel | null): void {
    this.capabilitiesLoadingSubscription?.unsubscribe();
    this.capabilitiesLoadingSubscription = null;
    this.showCapabilitiesLoadingProgress.set(false);
    this.mode.set('determinate');
    this.progress.set(0);

    if (geoService) {
      this.capabilitiesLoadingSubscription = this.adminSseService
        .listenForCapabilitiesLoadingProgressEventsById$(geoService.id)
        .subscribe(event => this.updateCapabilitiesLoadingProgress(event));
      return;
    }

    const title = this.getCapabilitiesLoadingProgressTitle();
    if (!title) {
      return;
    }

    this.capabilitiesLoadingSubscription = this.adminSseService
      .listenForCapabilitiesLoadingProgressEventsByTitle$(title)
      .subscribe(event => this.updateCapabilitiesLoadingProgress(event));
  }

  private getCapabilitiesLoadingProgressTitle(): string {
    return this.geoServiceForm.controls.title.value?.trim() || this.geoServiceForm.controls.url.value?.trim() || '';
  }

  private updateCapabilitiesLoadingProgress(event: SSECapabilitiesLoadingProgressEvent): void {
    this.showCapabilitiesLoadingProgress.set(true);

    if (typeof event.details.total === 'number' && event.details.total > 0) {
      const percentage = Math.round((event.details.progress / event.details.total) * 100);
      this.mode.set('determinate');
      this.progress.set(Math.max(0, Math.min(100, percentage)));
      return;
    }

    this.mode.set('indeterminate');
    this.progress.set(0);
  }

  private isValidForm() {
    const values = this.geoServiceForm.getRawValue();
    return FormHelper.isValidValue(values.protocol)
      && FormHelper.isValidValue(values.url)
      // The backend doesn't read the title of an OGC API - Tiles tileset, so the service title is used as the layer title
      && (!this.isOgcApiTiles() || FormHelper.isValidValue(values.title))
      && this.geoServiceForm.dirty;
  }

  public getAuthDescription() {
    const formHasAuthentication = this.formHasAuthentication();
    const proxyEnabled = this.geoServiceForm.getRawValue().useProxy;
    if (formHasAuthentication && proxyEnabled) {
      return $localize `:@@admin-core.catalog.credentials-set-and-proxy-enabled:Credentials set and proxy enabled`;
    } else if (formHasAuthentication) {
      return $localize `:@@admin-core.catalog.credentials-set:Credentials set`;
    } else if (proxyEnabled) {
      return $localize `:@@admin-core.catalog.proxy-enabled:Proxy enabled`;
    } else {
      return $localize `:@@admin-core.catalog.not-set:Not set`;
    }
  }

  public isAccessFromAnyoneDenied() {
    const formHasAuthentication = this.formHasAuthentication();
    const proxyEnabled = this.geoServiceForm.getRawValue().useProxy;
    return formHasAuthentication && proxyEnabled;
  }

  public getServerTypeDescription(serverType: AdminServerType) {
    switch(serverType) {
      case AdminServerType.AUTO:
        return $localize `:@@admin-core.catalog.server-type.auto:Auto-detect based on URL (/geoserver/ or /mapserv)`;
      case AdminServerType.GENERIC:
        return $localize `:@@admin-core.catalog.server-type.generic:Generic WMS`;
      case AdminServerType.GEOSERVER:
        return $localize `:@@admin-core.catalog.server-type.geoserver:GeoServer (ECQL filtering, HiDPI)`;
      case AdminServerType.MAPSERVER:
        return $localize `:@@admin-core.catalog.server-type.mapserver:MapServer (HiDPI)`;
    }
  }

  public prettyName(protocol: GeoServiceProtocolEnum | undefined) {
    if (!protocol) {
      return '';
    }
    switch (protocol) {
      case GeoServiceProtocolEnum.TILES3D:
        return '3D Tiles';
      case GeoServiceProtocolEnum.QUANTIZEDMESH:
        return $localize `:@@admin-core.catalog.quantizedmesh:Quantized Mesh (Terrain model)`;
      case GeoServiceProtocolEnum.OGCAPITILES:
        return $localize `:@@admin-core.catalog.ogcapitiles:OGC API – Tiles`;
      default:
        return protocol;
    }
  }
}
