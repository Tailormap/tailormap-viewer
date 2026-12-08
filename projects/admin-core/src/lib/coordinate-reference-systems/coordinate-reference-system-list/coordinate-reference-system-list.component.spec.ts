import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { CoordinateReferenceSystemListComponent } from './coordinate-reference-system-list.component';
import { CoordinateReferenceSystemService } from '../services/coordinate-reference-system.service';
import { ConfigService } from '../../config/services/config.service';
import { CoordinateReferenceSystemPageModel, CoordinateReferenceSystemQueryModel } from '../models/coordinate-reference-system.model';

const page: CoordinateReferenceSystemPageModel = {
  total: 2,
  page: 0,
  size: 50,
  items: [
    { code: 'EPSG:28992', name: 'Amersfoort / RD New', type: 'projected', unit: 'm', areaOfUse: 'Netherlands - onshore.' },
    { code: 'EPSG:4326', name: 'WGS 84', type: 'geographic', unit: '°', areaOfUse: 'World.' },
  ],
};

const setup = async (
  getCoordinateReferenceSystems$: (query: CoordinateReferenceSystemQueryModel) => ReturnType<CoordinateReferenceSystemService['getCoordinateReferenceSystems$']>,
) => {
  const getSpy = vi.fn(getCoordinateReferenceSystems$);
  const { fixture } = await render(CoordinateReferenceSystemListComponent, {
    providers: [
      { provide: CoordinateReferenceSystemService, useValue: { getCoordinateReferenceSystems$: getSpy } },
      { provide: ConfigService, useValue: { getConfig$: () => of(null), saveConfig$: vi.fn() } },
    ],
  });
  return { getSpy, fixture };
};

describe('CoordinateReferenceSystemListComponent', () => {

  test('shows the coordinate reference systems', async () => {
    const { getSpy } = await setup(() => of(page));
    expect(await screen.findByText('EPSG:28992')).toBeInTheDocument();
    expect(screen.getByText('Amersfoort / RD New')).toBeInTheDocument();
    expect(screen.getByText('Projected')).toBeInTheDocument();
    expect(screen.getByText('WGS 84')).toBeInTheDocument();
    expect(screen.getByText('Geographic')).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith({ filter: '', type: null, page: 0, size: 25 });
  });

  test('requests the first page again when filtering', async () => {
    const { getSpy, fixture } = await setup(() => of(page));
    await screen.findByText('EPSG:28992');
    await userEvent.type(screen.getByRole('searchbox'), 'amersfoort');
    // The filter is debounced, and the effect behind toObservable() of the query runs on change detection
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(getSpy).toHaveBeenLastCalledWith({ filter: 'amersfoort', type: null, page: 0, size: 25 });
    }, { timeout: 3000 });
  });

  test('shows a message when nothing is found', async () => {
    await setup(() => of({ total: 0, page: 0, size: 50, items: [] }));
    expect(await screen.findByText('No coordinate reference systems found')).toBeInTheDocument();
  });

  test('shows the error from the server', async () => {
    await setup(() => throwError(() => new HttpErrorResponse({
      status: 503,
      error: { message: 'CRS catalogue is not available yet', code: 503 },
    })));
    expect(await screen.findByText(/CRS catalogue is not available yet/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('adds a clicked row to the bottom of the selected coordinate reference systems once', async () => {
    await setup(() => of(page));
    expect(screen.getByText('No coordinate reference systems selected')).toBeInTheDocument();

    const amersfoortRow = (await screen.findByText('EPSG:28992')).closest('mat-row') as HTMLElement;
    await userEvent.click(amersfoortRow);
    const wgs84Row = screen.getByText('EPSG:4326').closest('mat-row') as HTMLElement;
    wgs84Row.focus();
    await userEvent.keyboard('{Enter}');
    // Clicking a selected row again does not add it twice
    await userEvent.click(amersfoortRow);

    const selected = within(screen.getByRole('list')).getAllByRole('listitem')
      .map(item => item.querySelector('.code')?.textContent?.trim());
    expect(selected).toEqual([ 'EPSG:28992', 'EPSG:4326' ]);
    expect(amersfoortRow).toHaveClass('crs-row--selected');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

});
