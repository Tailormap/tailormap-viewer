import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { filter } from 'rxjs';
import { resetAttributeFilters } from '../../../state/filter-state/filter.actions';
import { Store } from '@ngrx/store';
import { ConfirmDialogService, TooltipDirective } from '@tailormap-viewer/shared';
import { selectAllFilterGroupsInConfig, selectVerifiedCurrentFilterGroups } from '../../../state/filter-state/filter.selectors';
import { FilterSourceHelper } from '../../../filter/helpers/filter-source.helper';
import { PresetFilterHelper } from '../../../filter/helpers/preset-filter.helper';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

@Component({
    selector: 'tm-reset-filters-button',
    templateUrl: './reset-filters-button.component.html',
    styleUrls: ['./reset-filters-button.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatButton,
        TooltipDirective,
        MatIcon,
    ],
})
export class ResetFiltersButtonComponent {
  private store$ = inject(Store);
  private confirmService = inject(ConfirmDialogService);

  // Resetting also affects filters on layers that are not visible, so those are included here
  private filterGroups = this.store$.selectSignal(selectVerifiedCurrentFilterGroups);
  private configuredFilterGroups = this.store$.selectSignal(selectAllFilterGroupsInConfig);
  private hasUserAddedGroups = computed(() => this.filterGroups()
    .some(group => FilterSourceHelper.isStandardFilterSource(group) && group.source !== "PRESET"));
  private hasChangedPresets = computed(() => this.filterGroups()
    .some(group => group.source === "PRESET" && PresetFilterHelper.isChanged(group, this.configuredFilterGroups())));

  public canReset = computed(() => this.hasUserAddedGroups() || this.hasChangedPresets());
  public tooltip = computed(() => this.canReset()
    ? $localize `:@@core.filter.reset-filters-tooltip:Reset filters to their original state`
    : $localize `:@@core.filter.no-filters-to-reset:No filters to reset`);

  public resetFilters() {
    // A button with disabledInteractive still fires click events when it is disabled
    if (!this.canReset()) {
      return;
    }
    if (!this.hasUserAddedGroups()) {
      this.store$.dispatch(resetAttributeFilters());
      return;
    }
    this.confirmService.confirm$(
      $localize `:@@core.filter.reset-filters:Reset filters`,
      $localize `:@@core.filter.reset-filters-confirm:Resetting filters will remove all your added filters. Do you want to proceed?`,
      true,
      $localize `:@@core.filter.reset-filters:Reset filters`,
      $localize `:@@core.common.cancel:Cancel`,
    ).pipe(
      filter(confirmed => confirmed),
    ).subscribe(() => {
      this.store$.dispatch(resetAttributeFilters());
    });
  }

}
