import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { BehaviorSubject, of } from 'rxjs';
import { ApplicationModel, ConfigModel } from '@tailormap-admin/admin-api';
import { ApplicationService } from '../../application/services/application.service';
import { ConfigService } from '../../config/services/config.service';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { CoordinateReferenceSystemService } from '../services/coordinate-reference-system.service';
import { CrsInfoModel, CoordinateReferenceSystemPageModel } from '../models/crs-info.model';
import { CoordinateReferenceSystemsPageComponent } from './coordinate-reference-systems-page.component';

const amersfoort: CrsInfoModel = {
  code: 'EPSG:28992', name: 'Amersfoort / RD New', type: 'projected', unit: 'm', areaOfUse: 'Netherlands - onshore.',
};
const webMercator: CrsInfoModel = {
  code: 'EPSG:3857', name: 'WGS 84 / Pseudo-Mercator', type: 'projected', unit: 'm', areaOfUse: 'World.',
};
const wgs84: CrsInfoModel = {
  code: 'EPSG:4326', name: 'WGS 84', type: 'geographic', unit: '°', areaOfUse: 'World.',
};

const config: ConfigModel = {
  key: ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY,
  value: null,
  availableForViewer: true,
  jsonValue: [ amersfoort, webMercator ],
};

const page: CoordinateReferenceSystemPageModel = { total: 2, page: 0, size: 25, items: [ amersfoort, wgs84 ] };

const getApplication = (name: string, crs: string, overrides?: Partial<ApplicationModel>): ApplicationModel =>
  ({ id: name, name, crs, initialExtent: null, maxExtent: null, authorizationRules: [], ...overrides });

const setup = async (initialConfig: ConfigModel | null, initialApplications: ApplicationModel[] = []) => {
  const applications$ = new BehaviorSubject(initialApplications);
  const applicationService = { getApplications$: () => applications$, loadApplications: vi.fn() };
  const configService = {
    getConfig$: vi.fn(() => of(initialConfig)),
    saveConfig$: vi.fn((c: ConfigModel) => of<ConfigModel | null>(c)),
  };
  const adminSnackbarService = { showMessage: vi.fn() };
  const { fixture } = await render(CoordinateReferenceSystemsPageComponent, {
    providers: [
      { provide: ConfigService, useValue: configService },
      { provide: ApplicationService, useValue: applicationService },
      { provide: AdminSnackbarService, useValue: adminSnackbarService },
      { provide: CoordinateReferenceSystemService, useValue: { getCoordinateReferenceSystems$: () => of(page) } },
    ],
  });
  return { configService, adminSnackbarService, component: fixture.componentInstance, fixture, applications$ };
};

const getSelectedCodes = () => within(screen.getByRole('list')).getAllByRole('listitem')
  .map(item => item.querySelector('.code')?.textContent?.trim());

const getRow = async (code: string) => (await screen.findByText(code, { selector: 'mat-cell' })).closest('mat-row') as HTMLElement;

describe('CoordinateReferenceSystemsPageComponent', () => {

  test('shows the configured coordinate reference systems and marks them in the list', async () => {
    const { configService } = await setup(config);
    expect(configService.getConfig$).toHaveBeenCalledWith(ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY);
    expect(getSelectedCodes()).toEqual([ 'EPSG:28992', 'EPSG:3857' ]);
    expect(await getRow('EPSG:28992')).toHaveClass('crs-row--selected');
    expect(await getRow('EPSG:4326')).not.toHaveClass('crs-row--selected');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('adds a clicked row to the bottom of the selection once', async () => {
    await setup(config);
    const wgs84Row = await getRow('EPSG:4326');
    await userEvent.click(wgs84Row);
    await userEvent.click(wgs84Row);
    await userEvent.click(await getRow('EPSG:28992'));
    expect(getSelectedCodes()).toEqual([ 'EPSG:28992', 'EPSG:3857', 'EPSG:4326' ]);
    expect(wgs84Row).toHaveClass('crs-row--selected');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  test('saves the changed order', async () => {
    const { configService, adminSnackbarService, component, fixture } = await setup(config);
    component.reorder({ previousIndex: 1, currentIndex: 0 });
    fixture.detectChanges();
    expect(getSelectedCodes()).toEqual([ 'EPSG:3857', 'EPSG:28992' ]);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(configService.saveConfig$).toHaveBeenCalledWith({
      key: ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY,
      value: null,
      availableForViewer: true,
      jsonValue: [ webMercator, amersfoort ],
    });
    expect(adminSnackbarService.showMessage).toHaveBeenCalled();
  });

  test('moving back to the saved order disables save', async () => {
    const { component, fixture } = await setup(config);
    component.reorder({ previousIndex: 0, currentIndex: 1 });
    fixture.detectChanges();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    component.reorder({ previousIndex: 1, currentIndex: 0 });
    fixture.detectChanges();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('removes a coordinate reference system and saves the selection', async () => {
    const { configService } = await setup(config);
    await userEvent.click(screen.getByRole('button', { name: 'Remove EPSG:28992 from the selection' }));
    expect(getSelectedCodes()).toEqual(['EPSG:3857']);
    expect(await getRow('EPSG:28992')).not.toHaveClass('crs-row--selected');

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(configService.saveConfig$).toHaveBeenCalledWith(expect.objectContaining({ jsonValue: [webMercator] }));
  });

  test('only allows removing a coordinate reference system when no application uses it', async () => {
    const { applications$, fixture } = await setup(config, [
      getApplication('app1', 'EPSG:28992', { title: 'App 1' }),
      getApplication('story', 'EPSG:28992', { applicationType: 'stories' }),
      getApplication('app2', 'EPSG:4326'),
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'EPSG:28992 cannot be removed because it is used by: App 1, story (Stories)' }));
    expect(getSelectedCodes()).toEqual([ 'EPSG:28992', 'EPSG:3857' ]);
    expect(screen.getByRole('button', { name: 'Remove EPSG:3857 from the selection' })).toBeEnabled();

    applications$.next([getApplication('app2', 'EPSG:4326')]);
    fixture.detectChanges();
    await userEvent.click(screen.getByRole('button', { name: 'Remove EPSG:28992 from the selection' }));
    expect(getSelectedCodes()).toEqual(['EPSG:3857']);
  });

  test('keeps the changes when saving fails', async () => {
    const { configService, adminSnackbarService } = await setup(config);
    configService.saveConfig$.mockReturnValue(of(null));
    await userEvent.click(screen.getByRole('button', { name: 'Remove EPSG:28992 from the selection' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(adminSnackbarService.showMessage).not.toHaveBeenCalled();
    expect(getSelectedCodes()).toEqual(['EPSG:3857']);
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  test('saves a new configuration available for the viewer', async () => {
    const { configService } = await setup(null);
    expect(screen.getByText('No coordinate reference systems selected')).toBeInTheDocument();
    await userEvent.click(await getRow('EPSG:4326'));

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(configService.saveConfig$).toHaveBeenCalledWith({
      key: ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY,
      value: null,
      availableForViewer: true,
      jsonValue: [wgs84],
    });
  });

});
