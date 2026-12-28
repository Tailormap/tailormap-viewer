import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { ApplicationFormComponent } from './application-form.component';
import { TailormapAdminApiV1Service, getApplication, AUTHORIZATION_RULE_ANONYMOUS } from '@tailormap-admin/admin-api';
import userEvent from '@testing-library/user-event';
import { getBoundsModel } from '@tailormap-viewer/api';
import { of } from 'rxjs';
import { provideMockStore } from '@ngrx/store/testing';
import { initialUserState, userStateKey } from '../../user/state/user.state';
import { applicationStateKey, initialApplicationState } from '../state/application.state';
import { AuthenticatedUserTestHelper } from '../../test-helpers/authenticated-user-test.helper';
import { ConfigService } from '../../config/services/config.service';
import { CrsInfoModel } from '../../coordinate-reference-systems/models/crs-info.model';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

const selectedCoordinateReferenceSystems: CrsInfoModel[] = [
  { code: 'EPSG:28992', name: 'EPSG:28992 (Amersfoort / RD New)', type: 'projected', bounds: getBoundsModel() },
  { code: 'EPSG:3857', name: 'EPSG:3857 (WGS 84 / Pseudo-Mercator)', type: 'projected' },
];

const setup = async (hasApp?: boolean, addAppToState?: boolean, crs = 'EPSG:28992') => {
  const onUpdate = vi.fn();
  const application = getApplication({
    id: '1',
    title: 'Test application',
    crs,
    initialExtent: getBoundsModel(),
    maxExtent: getBoundsModel(),
  });
  await render(ApplicationFormComponent, {
    imports: [],
    inputs: {
      application: hasApp ? application : undefined,
    },
    on: {
      updateApplication: onUpdate,
    },
    providers: [
      { provide: TailormapAdminApiV1Service, useValue: { getGroups$: vi.fn(() => of([])) } },
      { provide: ConfigService, useValue: { getSelectedCoordinateReferenceSystems$: () => of(selectedCoordinateReferenceSystems) } },
      provideRouter([]),
      AuthenticatedUserTestHelper.provideAuthenticatedUserServiceWithAdminUser(),
      provideMockStore({ initialState: {
        [userStateKey]: initialUserState,
        [applicationStateKey]: {
          ...initialApplicationState,
          applications: addAppToState ? [application] : [],
        },
      } }),
    ],
  });
  return { application, onUpdate };
};

describe('ApplicationFormComponent', () => {

  test('should render', async () => {
    const { onUpdate } = await setup();
    expect(await screen.findByPlaceholderText('Name')).toHaveValue('');
    await userEvent.type(await screen.findByPlaceholderText('Name'), 'new-app');
    await userEvent.type(await screen.findByPlaceholderText('Title'), 'Cool application');
    await vi.waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith({
        application: {
          authorizationRules: [AUTHORIZATION_RULE_ANONYMOUS],
          name: 'new-app',
          title: 'Cool application',
          adminComments: '',
          crs: 'EPSG:28992',
          initialExtent: null,
          maxExtent: null,
        },
        i18nSettings: {
          defaultLanguage: null,
          hideLanguageSwitcher: false,
        },
        uiSettings: {
          enable3D: false,
          hideLoginButton: false,
        },
      });
    });
  });

  test('should render form for existing application', async () => {
    const { onUpdate, application } = await setup(true);
    expect(await screen.findByPlaceholderText('Name')).toHaveValue(application.name);
    expect(await screen.findByPlaceholderText('Title')).toHaveValue(application.title);
    await userEvent.click(await screen.findByPlaceholderText('Projection'));
    await userEvent.click(await screen.findByText('EPSG:3857 (WGS 84 / Pseudo-Mercator)', { exact: false }));
    await vi.waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith({
        application: {
          authorizationRules: [],
          name: application.name,
          title: application.title,
          adminComments: '',
          crs: 'EPSG:3857',
          initialExtent: application.initialExtent,
          maxExtent: application.maxExtent,
        },
        i18nSettings: {
          defaultLanguage: null,
          hideLanguageSwitcher: false,
        },
        uiSettings: {
          enable3D: false,
          hideLoginButton: false,
        },
      });
    });
  });

  test('should show the projection of the application with a warning when it is not selected in the settings', async () => {
    const { onUpdate } = await setup(true, false, 'EPSG:3034');
    const warning = /This projection is not selected in the settings/;
    const select = await screen.findByRole('combobox', { name: /Projection/ });
    expect(select).toHaveTextContent('EPSG:3034');
    expect(screen.getByText(warning)).toBeInTheDocument();

    await userEvent.click(select);
    await userEvent.click(await screen.findByRole('option', { name: /EPSG:28992/ }));
    expect(select).toHaveTextContent('EPSG:28992 (Amersfoort / RD New)');
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ application: expect.objectContaining({ crs: 'EPSG:28992' }) }),
    ));
  });

  test('should not show a warning for a selected projection', async () => {
    await setup(true);
    expect(await screen.findByRole('combobox', { name: /Projection/ })).toHaveTextContent('EPSG:28992 (Amersfoort / RD New)');
    expect(screen.queryByText(/This projection is not selected in the settings/)).not.toBeInTheDocument();
  });

  test('should link to the coordinate reference systems settings', async () => {
    await setup();
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await userEvent.click(await screen.findByRole('button', { name: /Add projection/ }));
    expect(navigateByUrl).toHaveBeenCalledTimes(1);
    expect(navigateByUrl.mock.calls[0][0].toString()).toBe('/admin/settings/coordinate-reference-systems');
  });

  test('should render name should be unique error', async () => {
    const { application } = await setup(false, true);
    expect(await screen.findByPlaceholderText('Name')).toHaveValue('');
    await userEvent.type(await screen.findByPlaceholderText('Name'), application.name);
    expect(await screen.findByText('Name should be unique.')).toBeInTheDocument();
  });

});
