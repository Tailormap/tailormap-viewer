import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { CreateFilterButtonComponent } from './create-filter-button.component';
import { Store } from '@ngrx/store';
import userEvent from '@testing-library/user-event';
import { createFilter } from '../state/filter-component.actions';
import { FilterTypeEnum } from '@tailormap-viewer/api';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { of } from 'rxjs';
import { DataSourceManagerService } from '../../../services';

describe('CreateFilterButtonComponent', () => {

  test('should render', async () => {
    const dispatch = vi.fn();
    await render(CreateFilterButtonComponent, {
      imports: [ MatMenuModule, MatButtonModule, MatIconModule ],
      providers: [
        { provide: Store, useValue: { dispatch } },
        {
          provide: DataSourceManagerService,
          useValue: { filterableLayers$: of([{ id: '1', title: 'Layer 1', layerName: 'layer_1', filterable: true, hasAttributes: true }]) },
        },
      ],
    });
    expect(screen.getByText('Spatial filter')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Spatial filter'));
    expect(dispatch).toHaveBeenCalledWith(createFilter({ filterType: FilterTypeEnum.SPATIAL }));
  });

});
