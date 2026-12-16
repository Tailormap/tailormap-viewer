import { Component, computed, inject } from '@angular/core';
import { FeatureTypeSettingsService } from '../feature-type-settings.service';

@Component({
  selector: 'tm-admin-feature-type-combination-lists-section',
  templateUrl: './feature-type-combination-lists-section.component.html',
  styleUrls: ['./feature-type-combination-lists-section.component.css'],
})
export class FeatureTypeCombinationListsSectionComponent {
  private featureTypeSettingsService = inject(FeatureTypeSettingsService);

  public lists = computed(() => (this.featureTypeSettingsService.settings().combinationLists ?? [])
    .map(list => ({ attributes: list.attributes.join(', '), rows: list.rows.length })));
}
