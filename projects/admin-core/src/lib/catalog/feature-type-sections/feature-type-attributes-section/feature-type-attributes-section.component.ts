import { Component, inject } from '@angular/core';
import { AttributeSettingsModel } from '@tailormap-admin/admin-api';
import { GeometryType } from '@tailormap-viewer/api';
import { FeatureTypeAttributesComponent } from '../../feature-type-attributes/feature-type-attributes.component';
import { FeatureTypeSettingsService } from '../feature-type-settings.service';

type AttributeCheckedChange = Array<{ attribute: string; checked: boolean }>;

@Component({
  selector: 'tm-admin-feature-type-attributes-section',
  templateUrl: './feature-type-attributes-section.component.html',
  imports: [FeatureTypeAttributesComponent],
})
export class FeatureTypeAttributesSectionComponent {
  public featureTypeSettingsService = inject(FeatureTypeSettingsService);

  public attributeEnabledChanged(changes: AttributeCheckedChange) {
    // Hidden attributes are listed, so a checked ("enabled") attribute is removed from the list
    this.updateAttributeList('hideAttributes', changes, change => !change.checked);
  }

  public attributeEditableChanged(changes: AttributeCheckedChange) {
    this.updateAttributeList('editableAttributes', changes, change => change.checked);
  }

  public attributeOrderChanged(attributeOrder: string[]) {
    this.featureTypeSettingsService.updateSettings({ attributeOrder });
  }

  public aliasesChanged(aliases: Array<{ attribute: string; alias: string | undefined }>) {
    const attributeSettings: Record<string, AttributeSettingsModel> = { ...this.featureTypeSettingsService.settings().attributeSettings };
    aliases.forEach(({ attribute, alias }) => {
      attributeSettings[attribute] = { ...attributeSettings[attribute], title: alias };
    });
    this.featureTypeSettingsService.updateSettings({ attributeSettings });
  }

  public newFeatureGeometryTypeChanged(newFeatureGeometryType: GeometryType | null) {
    this.featureTypeSettingsService.updateSettings({ newFeatureGeometryType });
  }

  private updateAttributeList(
    key: 'hideAttributes' | 'editableAttributes',
    changes: AttributeCheckedChange,
    inList: (change: { attribute: string; checked: boolean }) => boolean,
  ) {
    const attributes = new Set(this.featureTypeSettingsService.settings()[key] ?? []);
    changes.forEach(change => {
      if (inList(change)) {
        attributes.add(change.attribute);
      } else {
        attributes.delete(change.attribute);
      }
    });
    this.featureTypeSettingsService.updateSettings({ [key]: Array.from(attributes) });
  }
}
