import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { ConfigModel } from '@tailormap-admin/admin-api';
import { SelectedCoordinateReferenceSystemsComponent } from './selected-coordinate-reference-systems.component';
import { ConfigService } from '../../config/services/config.service';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';

const config: ConfigModel = {
  key: ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY,
  value: null,
  availableForViewer: true,
  jsonValue: [
    { code: 'EPSG:28992', name: 'Amersfoort / RD New', type: 'projected', unit: 'm', areaOfUse: 'Netherlands - onshore.' },
    { code: 'EPSG:3857', name: 'WGS 84 / Pseudo-Mercator', type: 'projected', unit: 'm', areaOfUse: 'World.' },
  ],
};

const setup = async (initialConfig: ConfigModel | null) => {
  const configService = {
    getConfig$: vi.fn(() => of(initialConfig)),
    saveConfig$: vi.fn((c: ConfigModel) => of(c)),
  };
  const adminSnackbarService = { showMessage: vi.fn() };
  const { fixture } = await render(SelectedCoordinateReferenceSystemsComponent, {
    providers: [
      { provide: ConfigService, useValue: configService },
      { provide: AdminSnackbarService, useValue: adminSnackbarService },
    ],
  });
  return { configService, adminSnackbarService, component: fixture.componentInstance, fixture };
};

const getCodes = () => within(screen.getByRole('list')).getAllByRole('listitem')
  .map(item => item.querySelector('.code')?.textContent?.trim());

describe('SelectedCoordinateReferenceSystemsComponent', () => {

  test('shows the configured coordinate reference systems in order', async () => {
    const { configService } = await setup(config);
    expect(configService.getConfig$).toHaveBeenCalledWith(ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY);
    expect(getCodes()).toEqual([ 'EPSG:28992', 'EPSG:3857' ]);
    expect(screen.getByText('Amersfoort / RD New')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('shows a message when nothing is configured', async () => {
    await setup(null);
    expect(screen.getByText('No coordinate reference systems selected')).toBeInTheDocument();
  });

  test('saves the changed order', async () => {
    const { configService, adminSnackbarService } = await setup(config);
    expect(screen.getByRole('button', { name: 'Move EPSG:28992 up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move EPSG:3857 down' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Move EPSG:3857 up' }));
    expect(getCodes()).toEqual([ 'EPSG:3857', 'EPSG:28992' ]);

    const saveButton = screen.getByRole('button', { name: 'Save' });
    expect(saveButton).toBeEnabled();
    await userEvent.click(saveButton);

    const items = config.jsonValue as unknown[];
    expect(configService.saveConfig$).toHaveBeenCalledWith({
      key: ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY,
      value: null,
      availableForViewer: true,
      jsonValue: [ items[1], items[0] ],
    });
    expect(adminSnackbarService.showMessage).toHaveBeenCalled();
  });

  test('moving back to the saved order disables save', async () => {
    await setup(config);
    await userEvent.click(screen.getByRole('button', { name: 'Move EPSG:28992 down' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move EPSG:28992 up' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('removes a coordinate reference system and saves the selection', async () => {
    const { configService } = await setup(config);
    await userEvent.click(screen.getByRole('button', { name: 'Remove EPSG:28992 from the selection' }));
    expect(getCodes()).toEqual(['EPSG:3857']);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const items = config.jsonValue as unknown[];
    expect(configService.saveConfig$).toHaveBeenCalledWith(expect.objectContaining({ jsonValue: [items[1]] }));
  });

  test('can remove all coordinate reference systems', async () => {
    await setup(config);
    await userEvent.click(screen.getByRole('button', { name: 'Remove EPSG:28992 from the selection' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove EPSG:3857 from the selection' }));
    expect(screen.getByText('No coordinate reference systems selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  test('adds a coordinate reference system to the bottom once', async () => {
    const { component, fixture } = await setup(config);
    const crs = { code: 'EPSG:4326', name: 'WGS 84', type: 'geographic' as const, unit: '°', areaOfUse: 'World.' };
    expect(component.add(crs)).toBe(true);
    expect(component.add(crs)).toBe(false);
    expect(component.add({ ...crs, code: 'EPSG:28992' })).toBe(false);
    fixture.detectChanges();
    expect(getCodes()).toEqual([ 'EPSG:28992', 'EPSG:3857', 'EPSG:4326' ]);
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

});
