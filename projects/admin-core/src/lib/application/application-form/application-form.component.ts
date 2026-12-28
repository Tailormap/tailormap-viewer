import { Component, OnInit, ChangeDetectionStrategy, Input, Output, EventEmitter, OnDestroy, inject, effect, untracked, computed } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ValidationErrors, ValidatorFn, Validators, ReactiveFormsModule } from '@angular/forms';
import { BoundsModel, I18nSettingsModel, UiSettingsModel, ValidatorsHelper } from '@tailormap-viewer/api';
import { ApplicationModel, GroupModel, AuthorizationRuleGroup, AUTHORIZATION_RULE_ANONYMOUS } from '@tailormap-admin/admin-api';
import { Observable, debounceTime, filter, Subject, takeUntil, map, distinctUntilChanged } from 'rxjs';
import { FormHelper } from '../../helpers/form.helper';
import { GroupService } from '../../user/services/group.service';
import { ConfigService } from '../../config/services/config.service';
import { UpdateDraftApplicationModel } from '../models/update-draft-application.model';
import { LanguageHelper, AutoFocusDirective } from '@tailormap-viewer/shared';
import { selectApplications } from '../state/application.selectors';
import { Store } from '@ngrx/store';
import { MatFormField, MatLabel, MatHint } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { BoundsFieldComponent } from '../../shared/components/bounds-field/bounds-field.component';
import { MatIcon } from '@angular/material/icon';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { AuthorizationEditComponent } from '../../shared/components/authorization-edit/authorization-edit.component';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';

@Component({
    selector: 'tm-admin-application-form',
    templateUrl: './application-form.component.html',
    styleUrls: ['./application-form.component.css'],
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
        BoundsFieldComponent,
        MatIcon,
        MatSlideToggle,
        AuthorizationEditComponent,
        AsyncPipe,
        RouterLink,
        MatButton,
    ],
})
export class ApplicationFormComponent implements OnInit, OnDestroy {
  private store$ = inject(Store);


  private _application: ApplicationModel | null = null;

  public availableLanguages = LanguageHelper.availableLanguages;

  @Input()
  public set application(application: ApplicationModel | null) {
    this._application = application;
    this.initForm(application);
  }
  public get application(): ApplicationModel | null {
    return this._application;
  }

  @Input()
  public nameFieldOnly: boolean = false;

  @Output()
  public updateApplication = new EventEmitter<UpdateDraftApplicationModel>();

  @Output()
  public validApplicationChanged = new EventEmitter<boolean>();

  public projections = toSignal(inject(ConfigService).getSelectedCoordinateReferenceSystems$(), { initialValue: [] });

  /** The first selected coordinate reference system, the default for a new application. */
  private defaultCrs = computed(() => this.projections()[0]?.code ?? '');

  public applicationForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(ValidatorsHelper.NAME_REGEX),
        this.isUniqueApplicationName(),
      ],
    }),
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    adminComments: new FormControl(''),
    /* default to the first selected coordinate reference system, set when the list is loaded */
    crs: new FormControl(this.defaultCrs(), {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.minLength(5),
      ],
    }),
    defaultLanguage: new FormControl<string | null>(null),
    hideLoginButton: new FormControl<boolean | null>(null),
    enable3d: new FormControl<boolean | null>(null),
    hideLanguageSwitcher: new FormControl<boolean | null>(null),
    initialExtent: new FormControl<BoundsModel | null>(null),
    maxExtent: new FormControl<BoundsModel | null>(null),
    authorizationRules: new FormControl<AuthorizationRuleGroup[]>([AUTHORIZATION_RULE_ANONYMOUS]),
  });


  private destroyed = new Subject();
  private applications: ApplicationModel[] = [];

  public get projection(): string | null {
    return this.applicationForm.get('crs')?.value || null;
  }

  /**
   * The CRS of the application when it is not one of the selected coordinate reference systems. Null while the list is not loaded,
   * the API makes sure that at least one is selected.
   */
  public get unselectedCrs(): string | null {
    const projections = this.projections();
    return projections.length > 0 && !projections.some(p => p.code === this.projection) ? this.projection : null;
  }

  public groups$: Observable<GroupModel[]>;
  constructor() {
      const groupDetailsService = inject(GroupService);

      this.groups$ = groupDetailsService.getGroups$();

      effect(() => {
        const defaultCrs = this.defaultCrs();
        untracked(() => {
          if (!this.application && !this.applicationForm.controls.crs.value) {
            this.applicationForm.patchValue({ crs: defaultCrs }, { emitEvent: false });
          }
        });
      });
  }

  public ngOnInit(): void {
    this.store$.select(selectApplications)
      .pipe(takeUntil(this.destroyed))
      .subscribe(applications => this.applications = applications);
    this.applicationForm.valueChanges
      .pipe(
        takeUntil(this.destroyed),
        debounceTime(250),
        map(() => this.isValidForm()),
        distinctUntilChanged(),
      )
      .subscribe(validForm => {
        this.validApplicationChanged.emit(validForm);
      });
    this.applicationForm.valueChanges
      .pipe(
        takeUntil(this.destroyed),
        debounceTime(250),
        filter(() => this.isValidForm()),
      )
      .subscribe(value => {
        const application: Omit<ApplicationModel, 'id'> = {
          name: value.name || '',
          title: value.title || '',
          adminComments: value.adminComments || '',
          crs: value.crs || '',
          initialExtent: value.initialExtent || null,
          maxExtent: value.maxExtent || null,
          authorizationRules: value.authorizationRules || [],
        };
        const i18nSettings: I18nSettingsModel = {
          defaultLanguage: value.defaultLanguage || null,
          hideLanguageSwitcher: typeof value.hideLanguageSwitcher === 'boolean' ? value.hideLanguageSwitcher : false,
        };
        const uiSettings: UiSettingsModel = {
          hideLoginButton: typeof value.hideLoginButton === 'boolean' ? value.hideLoginButton : false,
          enable3D: typeof value.enable3d === 'boolean' ? value.enable3d : false,
        };
        this.updateApplication.emit({ application, i18nSettings, uiSettings });
      });
    if (this.nameFieldOnly) {
      this.applicationForm.updateValueAndValidity();
    }
  }

  public ngOnDestroy() {
    this.destroyed.next(null);
    this.destroyed.complete();
  }

  public isUniqueApplicationName(): ValidatorFn {
    return (control: AbstractControl<string>): ValidationErrors | null => {
      return (this.applications || []).some(a => a.name === control.value && a.id !== this.application?.id)
        ? { 'nonUniqueName': true }
        : null;
    };
  }

  private initForm(application: ApplicationModel | null) {
    this.applicationForm.patchValue({
      name: application ? application.name : '',
      title: application ? application.title : '',
      adminComments: application ? application.adminComments : '',
      crs: application ? application.crs : this.defaultCrs(),
      initialExtent: application ? application.initialExtent : null,
      maxExtent: application ? application.maxExtent : null,
      defaultLanguage: typeof application?.settings?.i18nSettings?.defaultLanguage !== "undefined"
        ? application.settings.i18nSettings.defaultLanguage
        : null,
      hideLanguageSwitcher: typeof application?.settings?.i18nSettings?.hideLanguageSwitcher === "boolean"
        ? application.settings.i18nSettings.hideLanguageSwitcher
        : null,
      hideLoginButton: typeof application?.settings?.uiSettings?.hideLoginButton === "boolean"
        ? application.settings.uiSettings.hideLoginButton
        : null,
      enable3d: typeof application?.settings?.uiSettings?.enable3D === "boolean"
        ? application.settings.uiSettings.enable3D
        : null,
      authorizationRules: application ? application.authorizationRules : [AUTHORIZATION_RULE_ANONYMOUS],
    }, { emitEvent: false });
  }

  private isValidForm(): boolean {
    const values = this.applicationForm.getRawValue();
    return FormHelper.isValidValue(values.name)
      && FormHelper.isValidValue(values.title)
      && FormHelper.isValidValue(values.crs)
      && (this.nameFieldOnly || this.applicationForm.dirty)
      && this.applicationForm.valid;
  }

}
