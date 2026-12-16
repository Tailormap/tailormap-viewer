import { Component, DestroyRef, inject } from '@angular/core';
import { AttachmentAttributeModel } from '@tailormap-viewer/api';
import { FeatureTypeAttachmentAttributesComponent } from '../../feature-type-attachment-attributes/feature-type-attachment-attributes.component';
import { FeatureTypeSettingsService } from '../feature-type-settings.service';
import { FeatureTypeSettingsSectionEnum } from '../feature-type-settings-form';

@Component({
  selector: 'tm-admin-feature-type-attachment-attributes-section',
  templateUrl: './feature-type-attachment-attributes-section.component.html',
  imports: [FeatureTypeAttachmentAttributesComponent],
})
export class FeatureTypeAttachmentAttributesSectionComponent {
  public featureTypeSettingsService = inject(FeatureTypeSettingsService);

  constructor() {
    // A section that no longer applies (another feature type) has no invalid input
    inject(DestroyRef).onDestroy(() => this.validChanged(true));
  }

  public attachmentAttributesChanged(attachmentAttributes: AttachmentAttributeModel[]) {
    this.featureTypeSettingsService.updateSettings({ attachmentAttributes });
  }

  public validChanged(valid: boolean) {
    this.featureTypeSettingsService.setValidationErrors(FeatureTypeSettingsSectionEnum.ATTACHMENT_ATTRIBUTES, valid
      ? []
      : [$localize `:@@admin-core.catalog.attachment-attributes-invalid:Attachment attributes: each needs a unique name and a size of 0 or more.`]);
  }
}
