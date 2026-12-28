import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { filter } from 'rxjs';
import { resetAttributeFilters } from '../../../state/filter-state/filter.actions';
import { Store } from '@ngrx/store';
import { ConfirmDialogService, TooltipDirective } from '@tailormap-viewer/shared';
import { selectFilterGroupsWithLayers } from '../../../state/filter-state/filter.selectors';
import { FilterSourceHelper } from '../../../filter/helpers/filter-source.helper';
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

  private filterGroups = this.store$.selectSignal(selectFilterGroupsWithLayers);
  private filters = computed(() => this.filterGroups().filter(group =>
    group.layers.some(layer => layer.visible) && FilterSourceHelper.isStandardFilterSource(group)));

  public hasFilters = computed(() => this.filters().length > 0);
  public tooltip = computed(() => this.hasFilters()
    ? $localize `:@@core.filter.reset-filters-tooltip:Reset filters to their original state`
    : $localize `:@@core.filter.no-filters-to-reset:No filters to reset`);

  public resetFilters() {
    // A button with disabledInteractive still fires click events when it is disabled
    if (!this.hasFilters()) {
      return;
    }
    const hasUserAddedGroups = this.filters().some(group => group.source !== "PRESET");
    if (!hasUserAddedGroups) {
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
