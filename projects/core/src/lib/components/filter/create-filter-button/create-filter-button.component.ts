import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FilterTypeEnum } from '@tailormap-viewer/api';
import { Store } from '@ngrx/store';
import { createFilter } from '../state/filter-component.actions';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TooltipDirective } from '@tailormap-viewer/shared';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { DataSourceManagerService } from '../../../services';

@Component({
    selector: 'tm-create-filter-button',
    templateUrl: './create-filter-button.component.html',
    styleUrls: ['./create-filter-button.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatButton,
        TooltipDirective,
        MatIcon,
    ],
})
export class CreateFilterButtonComponent {
  public filterTypes = FilterTypeEnum;
  private store$ = inject(Store);
  private dataSourceManagerService = inject(DataSourceManagerService);

  public hasFilterableLayers = toSignal(
    this.dataSourceManagerService.filterableLayers$.pipe(map(layers => layers.length > 0)),
    { initialValue: false },
  );

  public createFilter(filterType: FilterTypeEnum) {
    this.store$.dispatch(createFilter({ filterType }));
  }
}
