import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { CrsInfoModel } from '../models/crs-info.model';
import { SelectedCoordinateReferenceSystemsComponent } from './selected-coordinate-reference-systems.component';

const coordinateReferenceSystems: CrsInfoModel[] = [
  { code: 'EPSG:28992', name: 'Amersfoort / RD New', type: 'projected', unit: 'm', areaOfUse: 'Netherlands - onshore.' },
  { code: 'EPSG:3857', name: 'WGS 84 / Pseudo-Mercator', type: 'projected', unit: 'm', areaOfUse: 'World.' },
];

const setup = async (inputs: { coordinateReferenceSystems: CrsInfoModel[]; changed?: boolean; saving?: boolean; crsUsage?: Map<string, string[]> | null }) => {
  const remove = vi.fn();
  const reorder = vi.fn();
  const save = vi.fn();
  const { fixture } = await render(SelectedCoordinateReferenceSystemsComponent, {
    inputs: { crsUsage: new Map(), ...inputs },
    on: { remove, reorder, save },
  });
  return { remove, reorder, save, component: fixture.componentInstance };
};

const getCodes = () => within(screen.getByRole('list')).getAllByRole('listitem')
  .map(item => item.querySelector('.code')?.textContent?.trim());

const getDropEvent = (previousIndex: number, currentIndex: number) =>
  ({ previousIndex, currentIndex }) as CdkDragDrop<CrsInfoModel[]>;

describe('SelectedCoordinateReferenceSystemsComponent', () => {

  test('shows the selected coordinate reference systems in order', async () => {
    await setup({ coordinateReferenceSystems });
    expect(getCodes()).toEqual([ 'EPSG:28992', 'EPSG:3857' ]);
    expect(screen.getByText('Amersfoort / RD New')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('shows a warning only for a coordinate reference system without a datum shift', async () => {
    // The first ones have no hasDatumShift, like a selection saved before that property was added
    await setup({ coordinateReferenceSystems: [
      ...coordinateReferenceSystems,
      { code: 'EPSG:4608', name: 'NAD27(76)', type: 'geographic', hasDatumShift: false },
    ] });
    const warning = screen.getByRole('img', { name: /No datum shift to WGS 84 is known/ });
    expect(warning.closest('li')).toHaveTextContent('EPSG:4608');
  });

  test('shows a message when nothing is selected', async () => {
    await setup({ coordinateReferenceSystems: [] });
    expect(screen.getByText('No coordinate reference systems selected')).toBeInTheDocument();
  });

  test('emits reorder for a drop at another position', async () => {
    const { reorder, component } = await setup({ coordinateReferenceSystems });
    component.drop(getDropEvent(1, 1));
    expect(reorder).not.toHaveBeenCalled();
    component.drop(getDropEvent(1, 0));
    expect(reorder).toHaveBeenCalledWith({ previousIndex: 1, currentIndex: 0 });
  });

  test('emits remove with the index of the coordinate reference system', async () => {
    const { remove } = await setup({ coordinateReferenceSystems });
    await userEvent.click(screen.getByRole('button', { name: 'Remove EPSG:3857 from the selection' }));
    expect(remove).toHaveBeenCalledWith(1);
  });

  test('does not remove a coordinate reference system used by an application', async () => {
    const { remove } = await setup({ coordinateReferenceSystems, crsUsage: new Map([[ 'EPSG:28992', [ 'App 1', 'App 2' ]]]) });
    const button = screen.getByRole('button', { name: 'EPSG:28992 cannot be removed because it is used by: App 1, App 2' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button);
    expect(remove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove EPSG:3857 from the selection' }));
    expect(remove).toHaveBeenCalledWith(1);
  });

  test('shows at most 5 usages', async () => {
    const applications = [ '1', '2', '3', '4', '5', '6' ];
    await setup({ coordinateReferenceSystems, crsUsage: new Map([[ 'EPSG:28992', applications ]]) });
    expect(screen.getByRole('button', { name: 'EPSG:28992 cannot be removed because it is used by: 1, 2, 3, 4, 5, …' })).toBeInTheDocument();
  });

  test('does not remove anything while the applications are not loaded', async () => {
    const { remove } = await setup({ coordinateReferenceSystems, crsUsage: null });
    await userEvent.click(screen.getByRole('button', { name: 'EPSG:3857 cannot be removed until the applications are loaded' }));
    expect(remove).not.toHaveBeenCalled();
  });

  test('emits save when changed', async () => {
    const { save } = await setup({ coordinateReferenceSystems, changed: true });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(save).toHaveBeenCalled();
  });

  test('disables save while saving', async () => {
    await setup({ coordinateReferenceSystems, changed: true, saving: true });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

});
