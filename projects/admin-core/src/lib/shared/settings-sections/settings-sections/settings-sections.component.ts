import { afterNextRender, Component, computed, ElementRef, inject, input, model } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import {
  MatAccordion, MatExpansionPanel, MatExpansionPanelContent, MatExpansionPanelDescription, MatExpansionPanelHeader,
  MatExpansionPanelTitle,
} from '@angular/material/expansion';
import { MatIcon } from '@angular/material/icon';
import { MatIconButton } from '@angular/material/button';
import { TooltipDirective } from '@tailormap-viewer/shared';
import { SettingsFormKey, SettingsProblemModel, SettingsSectionRegistration, SettingsSectionSummaryModel } from '../settings-section.model';
import { SettingsSectionRegistryService } from '../settings-section-registry.service';
import { SettingsProblemsComponent } from '../settings-problems/settings-problems.component';

interface RenderedSection<TItem, TLookups> {
  registration: SettingsSectionRegistration<TItem, TLookups>;
  summary: SettingsSectionSummaryModel;
  worstProblem: SettingsProblemModel['severity'] | null;
  problemsTooltip: string;
}

/**
 * Renders the sections registered for a settings form in an accordion, each in an expansion panel with its summary in
 * the header. A section's component is only created when its panel is expanded.
 *
 * The section components are created with this component's injector, so they inject the pending-update service that
 * the form provides.
 */
@Component({
  selector: 'tm-admin-settings-sections',
  templateUrl: './settings-sections.component.html',
  styleUrls: ['./settings-sections.component.css'],
  imports: [
    MatAccordion,
    MatExpansionPanel,
    MatExpansionPanelHeader,
    MatExpansionPanelTitle,
    MatExpansionPanelDescription,
    MatExpansionPanelContent,
    MatIcon,
    MatIconButton,
    NgComponentOutlet,
    TooltipDirective,
    SettingsProblemsComponent,
  ],
})
export class SettingsSectionsComponent<TItem, TLookups> {
  private registry = inject(SettingsSectionRegistryService);
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  public form = input.required<SettingsFormKey<TItem, TLookups>>();
  /** The item with the pending update merged, so the summaries show unsaved changes. */
  public item = input.required<TItem | null>();
  public lookups = input.required<TLookups>();
  /** The types of the expanded sections. The first one is scrolled into view when the sections are first shown. */
  public expandedSections = model<string[]>([]);

  private registrations = computed(() => this.registry.getSections(this.form())());

  public sections = computed((): RenderedSection<TItem, TLookups>[] => {
    const item = this.item();
    if (item === null) {
      return [];
    }
    const lookups = this.lookups();
    return this.registrations()
      .filter(registration => registration.applies?.(item, lookups) ?? true)
      .map(registration => {
        const summary = registration.summary(item, lookups);
        const problems = summary.problems ?? [];
        return {
          registration,
          summary,
          worstProblem: problems.length === 0 ? null : (problems.some(p => p.severity === 'error') ? 'error' : 'warning'),
          problemsTooltip: problems.map(p => p.message).join('\n'),
        };
      });
  });

  constructor() {
    afterNextRender(() => {
      const first = this.expandedSections()[0];
      if (first) {
        this.elementRef.nativeElement.querySelector(`[data-section="${first}"]`)?.scrollIntoView({ block: 'start' });
      }
    });
  }

  public expandAllLabel = $localize `:@@admin-core.settings-sections.expand-all:Expand all sections`;
  public collapseAllLabel = $localize `:@@admin-core.settings-sections.collapse-all:Collapse all sections`;

  public expandAll() {
    this.expandedSections.set(this.sections().map(section => section.registration.type));
  }

  public collapseAll() {
    this.expandedSections.set([]);
  }

  public isExpanded(type: string) {
    return this.expandedSections().includes(type);
  }

  public isAnyExpanded() {
    return this.sections().some(s => this.isExpanded(s.registration.type));
  }

  public setExpanded(type: string, expanded: boolean) {
    if (expanded === this.isExpanded(type)) {
      return;
    }
    this.expandedSections.update(sections => expanded ? [ ...sections, type ] : sections.filter(s => s !== type));
  }

}
