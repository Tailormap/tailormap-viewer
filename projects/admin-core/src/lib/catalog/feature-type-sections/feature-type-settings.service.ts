import { computed, Injectable, signal } from '@angular/core';
import { FeatureTypeModel, FeatureTypeSettingsModel } from '@tailormap-admin/admin-api';
import { FeatureTypeUpdateModel } from '../models/feature-source-update.model';

/**
 * The pending update of the feature type being edited in a feature type settings form. Provided by the form, so each
 * form has its own; the sections inject it, so a change made in one section shows in the others.
 */
@Injectable()
export class FeatureTypeSettingsService {

  private savedFeatureType = signal<FeatureTypeModel | null>(null);
  private pendingUpdate = signal<FeatureTypeUpdateModel | null>(null);
  private validationErrorsBySection = signal<ReadonlyMap<string, string[]>>(new Map());

  public readonly featureType = this.savedFeatureType.asReadonly();

  /** The saved settings with the pending update merged. */
  public readonly settings = computed((): FeatureTypeSettingsModel => ({
    ...(this.savedFeatureType()?.settings ?? {}),
    ...(this.pendingUpdate()?.settings ?? {}),
  }));

  /** The feature type with the pending update merged. */
  public readonly mergedFeatureType = computed((): FeatureTypeModel | null => {
    const featureType = this.savedFeatureType();
    return featureType ? { ...featureType, ...this.pendingUpdate(), settings: this.settings() } : null;
  });

  public readonly hasPendingUpdate = computed(() => this.pendingUpdate() !== null);

  public readonly validationErrors = computed(() => Array.from(this.validationErrorsBySection().values()).flat());

  /** Starts editing a feature type, dropping the pending update and validation errors. */
  public setFeatureType(featureType: FeatureTypeModel | null) {
    this.savedFeatureType.set(featureType);
    this.pendingUpdate.set(null);
    this.validationErrorsBySection.set(new Map());
  }

  public updateSettings(settings: Partial<FeatureTypeSettingsModel>) {
    this.pendingUpdate.update(update => ({
      ...update,
      settings: { ...update?.settings, ...settings },
    }));
  }

  /**
   * Sets the validation errors of a section, replacing its earlier ones. Save is disabled while any section has one.
   */
  public setValidationErrors(sectionType: string, errors: string[]) {
    this.validationErrorsBySection.update(current => {
      const updated = new Map(current);
      if (errors.length === 0) {
        updated.delete(sectionType);
      } else {
        updated.set(sectionType, errors);
      }
      return updated;
    });
  }

  /**
   * The update to save: the pending update with all settings, not only the changed ones, because the API replaces the
   * settings. Settings an extension adds that the model doesn't know are kept the same way, as long as they are in the
   * saved settings or the pending update.
   */
  public getUpdateToSave(): FeatureTypeUpdateModel | null {
    const update = this.pendingUpdate();
    return update ? { ...update, settings: this.settings() } : null;
  }

}
