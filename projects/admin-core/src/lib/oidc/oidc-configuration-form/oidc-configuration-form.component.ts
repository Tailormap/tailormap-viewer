import { Component, OnInit, ChangeDetectionStrategy, Input, Output, EventEmitter, OnDestroy } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { OIDCConfigurationModel } from '@tailormap-admin/admin-api';
import { debounceTime, filter, Subject, takeUntil } from 'rxjs';
import { DateTime } from 'luxon';
import { FormHelper } from '../../helpers/form.helper';
import { UPLOAD_REMOVE_SERVICE } from '../../shared/components/select-upload/models/upload-remove-service.injection-token';
import { OidcImageRemoveService } from '../services/oidc-image-remove.service';
import { OIDCConfigurationService } from '../services/oidc-configuration.service';
import { MatFormField, MatLabel, MatHint, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { PasswordFieldComponent } from '../../shared/components/password-field/password-field.component';
import { MatDatepickerInput, MatDatepickerToggle, MatDatepicker } from '@angular/material/datepicker';
import { NgClass } from '@angular/common';
import { SelectUploadComponent } from '../../shared/components/select-upload/select-upload-button/select-upload.component';
import { AutoFocusDirective } from '@tailormap-viewer/shared';
import { TailormapApiConstants, UploadCategoryEnum } from '@tailormap-viewer/api';
import { MatCheckbox } from '@angular/material/checkbox';
import { SelectUploadTexts } from '../../shared/components/select-upload/select-upload-dialog/select-upload-dialog.component';

@Component({
    selector: 'tm-admin-oidc-configuration-form',
    templateUrl: './oidc-configuration-form.component.html',
    styleUrls: ['./oidc-configuration-form.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        { provide: UPLOAD_REMOVE_SERVICE, useClass: OidcImageRemoveService },
    ],
  imports: [
    MatFormField,
    MatLabel,
    MatInput,
    AutoFocusDirective,
    MatHint,
    PasswordFieldComponent,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatSuffix,
    MatDatepicker,
    NgClass,
    SelectUploadComponent,
    MatCheckbox,
    ReactiveFormsModule,
  ],
})
export class OIDCConfigurationFormComponent implements OnInit, OnDestroy {

  private _oidcConfiguration: OIDCConfigurationModel | null = null;

  public imageCategory = UploadCategoryEnum.SSO_IMAGE;

  public LOGO_MAX_SIZE = 600;
  public selectUploadTexts: SelectUploadTexts = {
    title: $localize `:@@admin-core.select-upload.select-logo:Select logo`,
    selectExisting: $localize `:@@admin-core.select-upload.select-existing-logo:Select existing logo`,
    uploadNew: $localize `:@@admin-core.select-upload.upload-new-logo:Upload a new logo`,
  };

  @Input()
  public set oidcConfiguration(oidcConfiguration: OIDCConfigurationModel | null) {
    this._oidcConfiguration = oidcConfiguration;
    this.initForm(oidcConfiguration);
  }
  public get oidcConfiguration(): OIDCConfigurationModel | null {
    return this._oidcConfiguration;
  }

  public get redirectUrl(): string | undefined {
      return `${window.location.protocol}//${window.location.host}${TailormapApiConstants.BASE_URL}/oauth2/callback`;
  }

  public get daysUntilExpiry(): number {
    const expiry = this.oidcConfigurationForm?.get('clientSecretExpiry')?.value;
    if (!expiry) {
      return 0;
    }
    return OIDCConfigurationService.getDaysUntilExpiration(expiry);
  }

  public getExpiryClass() {
    return OIDCConfigurationService.clientSecretExpirationDaysToCategory(this.daysUntilExpiry);
  }

  @Output()
  public updateOIDCConfiguration = new EventEmitter<Omit<OIDCConfigurationModel, 'id'>>();

  public oidcConfigurationForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
      ],
    }),
    issuerUrl: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    clientId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    clientSecret: new FormControl(''),
    clientSecretExpiry: new FormControl<DateTime | null>(null),
    userNameAttribute: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    defaultAuthorities: new FormControl<string | null>(null),
    rolesClaimFilterRegex: new FormControl<string | null>(null),
    disableAutomaticGroupCreation: new FormControl<boolean>(false, { nonNullable: true }),
    image: new FormControl<string | null>(null),
  });


  private destroyed = new Subject();

  public ngOnInit(): void {
    this.oidcConfigurationForm.valueChanges
      .pipe(
        takeUntil(this.destroyed),
        debounceTime(250),
        filter(() => this.isValidForm()),
      )
      .subscribe(value => {
        this.updateOIDCConfiguration.emit({
          name: value.name || '',
          issuerUrl: value.issuerUrl || '',
          clientId: value.clientId || '',
          clientSecret: value.clientSecret || undefined,
          clientSecretExpiry: value.clientSecretExpiry ? value.clientSecretExpiry.toISODate() : null,
          userNameAttribute: value.userNameAttribute || 'name',
          defaultAuthorities: value.defaultAuthorities ? value.defaultAuthorities.split(',') : null,
          rolesClaimFilterRegex: value.rolesClaimFilterRegex || null,
          disableAutomaticGroupCreation: value.disableAutomaticGroupCreation,
          image: value.image,
        });
      });
  }

  public ngOnDestroy() {
    this.destroyed.next(null);
    this.destroyed.complete();
  }

  private initForm(oidcConfiguration: OIDCConfigurationModel | null) {
    this.oidcConfigurationForm.patchValue({
      name: oidcConfiguration?.name ?? '',
      issuerUrl: oidcConfiguration?.issuerUrl ?? '',
      clientId: oidcConfiguration?.clientId ?? '',
      // The API never returns the stored client secret
      clientSecret: '',
      clientSecretExpiry: oidcConfiguration?.clientSecretExpiry ? DateTime.fromISO(oidcConfiguration.clientSecretExpiry) : null,
      userNameAttribute: oidcConfiguration?.userNameAttribute ?? 'name',
      defaultAuthorities: oidcConfiguration?.defaultAuthorities?.join(',') ?? null,
      rolesClaimFilterRegex: oidcConfiguration?.rolesClaimFilterRegex ?? null,
      disableAutomaticGroupCreation: oidcConfiguration?.disableAutomaticGroupCreation ?? false,
      image: oidcConfiguration?.image ?? null,
    }, { emitEvent: false });
  }

  private isValidForm(): boolean {
    const values = this.oidcConfigurationForm.getRawValue();
    return FormHelper.isValidValue(values.name)
      && FormHelper.isValidValue(values.issuerUrl)
      && FormHelper.isValidValue(values.clientId)
      && (this.hasStoredClientSecret() || FormHelper.isValidValue(values.clientSecret))
      && FormHelper.isValidValue(values.userNameAttribute)
      && this.oidcConfigurationForm.dirty
      && this.oidcConfigurationForm.valid;
  }

  /** An empty client secret field keeps the stored client secret. */
  public hasStoredClientSecret() {
    return !!this.oidcConfiguration?.clientSecretHint;
  }

  public onImageChanged($event: string | null) {
    this.oidcConfigurationForm.patchValue({ image: $event }, { emitEvent: true });
    this.oidcConfigurationForm.markAsDirty();
  }
}
