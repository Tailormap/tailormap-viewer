import { Component, inject } from '@angular/core';
import { FeatureTypeTemplateModel } from '@tailormap-admin/admin-api';
import { FeatureTypeTemplateComponent } from '../../feature-type-template/feature-type-template.component';
import { FeatureTypeSettingsService } from '../feature-type-settings.service';

@Component({
  selector: 'tm-admin-feature-type-template-section',
  templateUrl: './feature-type-template-section.component.html',
  imports: [FeatureTypeTemplateComponent],
})
export class FeatureTypeTemplateSectionComponent {
  public featureTypeSettingsService = inject(FeatureTypeSettingsService);

  public templateUpdated(template: FeatureTypeTemplateModel) {
    this.featureTypeSettingsService.updateSettings({ template });
  }
}
