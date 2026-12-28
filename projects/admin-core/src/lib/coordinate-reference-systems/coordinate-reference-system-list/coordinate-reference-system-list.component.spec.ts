import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { CoordinateReferenceSystemListComponent } from './coordinate-reference-system-list.component';
import { CoordinateReferenceSystemService } from '../services/coordinate-reference-system.service';
import { CoordinateReferenceSystemPageModel, CoordinateReferenceSystemQueryModel } from '../models/crs-info.model';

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
  selectedCodes: ReadonlySet<string> = new Set(),
) => {
  const getSpy = vi.fn(getCoordinateReferenceSystems$);
  const addToSelection = vi.fn();
  const { fixture } = await render(CoordinateReferenceSystemListComponent, {
    inputs: { selectedCodes },
    on: { addToSelection },
    providers: [
      { provide: CoordinateReferenceSystemService, useValue: { getCoordinateReferenceSystems$: getSpy } },
    ],
  });
  return { getSpy, addToSelection, fixture };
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

  test('shows a warning only for a coordinate reference system without a datum shift', async () => {
    await setup(() => of({
      ...page,
      items: [
        { ...page.items[0], hasDatumShift: true },
        { code: 'EPSG:4608', name: 'NAD27(76)', type: 'geographic', hasDatumShift: false },
      ],
    }));
    const warning = await screen.findByRole('img', { name: /No datum shift to WGS 84 is known/ });
    expect(warning.closest('mat-row')).toHaveTextContent('EPSG:4608');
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

  test('emits the CRS of a clicked or activated row to add it to the selection', async () => {
    const { addToSelection } = await setup(() => of(page));
    await userEvent.click((await screen.findByText('EPSG:28992')).closest('mat-row') as HTMLElement);
    (screen.getByText('EPSG:4326').closest('mat-row') as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    expect(addToSelection.mock.calls.map(([crs]) => crs)).toEqual(page.items);
  });

  test('marks the rows of the selected coordinate reference systems', async () => {
    await setup(() => of(page), new Set(['EPSG:4326']));
    expect((await screen.findByText('EPSG:28992')).closest('mat-row')).not.toHaveClass('crs-row--selected');
    expect(screen.getByText('EPSG:4326').closest('mat-row')).toHaveClass('crs-row--selected');
  });

});
