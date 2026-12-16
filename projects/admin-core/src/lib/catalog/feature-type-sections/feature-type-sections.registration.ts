import { inject } from '@angular/core';
import { SettingsSectionRegistryService } from '../../shared/settings-sections/settings-section-registry.service';
import { FEATURE_TYPE_SETTINGS_FORM, FeatureTypeSettingsSectionEnum } from './feature-type-settings-form';
import { FeatureTypeSectionSummaryHelper } from './feature-type-section-summary.helper';
import { FeatureTypeTemplateSectionComponent } from './feature-type-template-section/feature-type-template-section.component';
import { FeatureTypeAttributesSectionComponent } from './feature-type-attributes-section/feature-type-attributes-section.component';
import {
  FeatureTypeAttachmentAttributesSectionComponent,
} from './feature-type-attachment-attributes-section/feature-type-attachment-attributes-section.component';
import {
  FeatureTypeCombinationListsSectionComponent,
} from './feature-type-combination-lists-section/feature-type-combination-lists-section.component';

/** Registers the built-in feature type sections. Runs in an injection context. */
export function registerFeatureTypeSections() {
  const registry = inject(SettingsSectionRegistryService);
  registry.registerSection(FEATURE_TYPE_SETTINGS_FORM, {
    type: FeatureTypeSettingsSectionEnum.TEMPLATE,
    title: $localize `:@@admin-core.catalog.feature-type-template:Feature info template`,
    order: 100,
    component: FeatureTypeTemplateSectionComponent,
    summary: FeatureTypeSectionSummaryHelper.getTemplateSummary,
  });
  registry.registerSection(FEATURE_TYPE_SETTINGS_FORM, {
    type: FeatureTypeSettingsSectionEnum.ATTRIBUTES,
    title: $localize `:@@admin-core.catalog.attributes:Attributes`,
    order: 200,
    component: FeatureTypeAttributesSectionComponent,
    summary: FeatureTypeSectionSummaryHelper.getAttributesSummary,
  });
  registry.registerSection(FEATURE_TYPE_SETTINGS_FORM, {
    type: FeatureTypeSettingsSectionEnum.ATTACHMENT_ATTRIBUTES,
    title: $localize `:@@admin-core.catalog.attachment-attributes:Attachment attributes`,
    order: 300,
    component: FeatureTypeAttachmentAttributesSectionComponent,
    summary: FeatureTypeSectionSummaryHelper.getAttachmentAttributesSummary,
    applies: FeatureTypeSectionSummaryHelper.isWriteable,
  });
  registry.registerSection(FEATURE_TYPE_SETTINGS_FORM, {
    type: FeatureTypeSettingsSectionEnum.COMBINATION_LISTS,
    title: $localize `:@@admin-core.catalog.combination-lists:Combination lists`,
    order: 400,
    component: FeatureTypeCombinationListsSectionComponent,
    summary: FeatureTypeSectionSummaryHelper.getCombinationListsSummary,
    applies: FeatureTypeSectionSummaryHelper.isWriteable,
  });
}
