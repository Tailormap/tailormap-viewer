import { Component, computed, inject, input, model, output, signal, effect } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { FeatureSourceProtocolEnum, FeatureTypeModel } from '@tailormap-admin/admin-api';
import { MatDialogTitle, MatDialogContent, MatDialogActions } from '@angular/material/dialog';
import { NgTemplateOutlet } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { FeatureSourceService } from '../services/feature-source.service';
import { selectDraftFeatureSource } from '../state/catalog.selectors';
import { SaveButtonComponent } from '../../shared/components/save-button/save-button.component';
import { SettingsSectionsComponent } from '../../shared/settings-sections/settings-sections/settings-sections.component';
import { SettingsMessageComponent } from '../../shared/settings-sections/settings-message/settings-message.component';
import { SettingsProblemsComponent } from '../../shared/settings-sections/settings-problems/settings-problems.component';
import { FeatureTypeSettingsService } from '../feature-type-sections/feature-type-settings.service';
import { FEATURE_TYPE_SETTINGS_FORM, FeatureTypeSettingsLookups } from '../feature-type-sections/feature-type-settings-form';
import { FeatureTypeProblemHelper } from '../feature-type-sections/feature-type-problem.helper';

/**
 * The settings form of a feature type: the problems of the feature type, its registered settings sections and Save.
 */
@Component({
  selector: 'tm-admin-feature-type-form',
  templateUrl: './feature-type-form.component.html',
  styleUrls: ['./feature-type-form.component.css'],
  providers: [FeatureTypeSettingsService],
  host: {
    // eslint-disable-next-line @typescript-eslint/naming-convention
    '[class.dialog-layout]': 'dialogLayout()',
  },
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    NgTemplateOutlet,
    MatButton,
    SettingsMessageComponent,
    SaveButtonComponent,
    SettingsSectionsComponent,
    SettingsProblemsComponent,
  ],
})
export class FeatureTypeFormComponent {
  private featureSourceService = inject(FeatureSourceService);
  private store$ = inject(Store);
  public featureTypeSettingsService = inject(FeatureTypeSettingsService);

  public featureType = input<FeatureTypeModel | null>(null);
  public dialogLayout = input(false);
  /** The types of the expanded sections. */
  public expandedSections = model<string[]>([]);

  public featureTypeUpdated = output<FeatureTypeModel | null>();
  public cancelled = output();

  public readonly settingsForm = FEATURE_TYPE_SETTINGS_FORM;

  public saving = signal(false);
  public saving$ = toObservable(this.saving);

  // The feature source summary in the catalog has no URL. The feature type is loaded from the draft feature source (see
  // FeatureSourceService.getDraftFeatureType$), which has it.
  private draftFeatureSource = toSignal(this.store$.select(selectDraftFeatureSource), { initialValue: null });

  public lookups = computed((): FeatureTypeSettingsLookups => {
    const featureTypeId = this.featureType()?.id;
    const featureSource = this.draftFeatureSource();
    const hasFeatureType = featureTypeId !== undefined && !!featureSource?.featureTypes.some(ft => `${ft.id}` === `${featureTypeId}`);
    return { featureSource: hasFeatureType ? featureSource : null };
  });

  public problems = computed(() => {
    const featureType = this.featureTypeSettingsService.mergedFeatureType();
    return featureType ? FeatureTypeProblemHelper.getProblems(featureType, this.lookups().featureSource) : [];
  });

  public protocol = computed(() => this.lookups().featureSource?.protocol ?? null);
  public readonly jdbcProtocol = FeatureSourceProtocolEnum.JDBC;

  public saveEnabled = computed(() => this.featureTypeSettingsService.hasPendingUpdate()
    && this.featureTypeSettingsService.validationErrors().length === 0);

  constructor() {
    effect(() => this.featureTypeSettingsService.setFeatureType(this.featureType()));
  }

  public save() {
    const featureType = this.featureType();
    const update = this.featureTypeSettingsService.getUpdateToSave();
    if (!featureType || !update || !this.saveEnabled()) {
      return;
    }
    this.saving.set(true);
    this.featureSourceService.updateFeatureType$(featureType.id, update)
      .subscribe(result => {
        this.saving.set(false);
        if (result) {
          this.featureTypeSettingsService.setFeatureType(result);
        }
        this.featureTypeUpdated.emit(result);
      });
  }

  public closeDialog() {
    this.cancelled.emit();
  }

}
