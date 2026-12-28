import { describe, test, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, throwError } from 'rxjs';
import { provideMockStore } from '@ngrx/store/testing';
import { getApplication, TailormapAdminApiV1Service } from '@tailormap-admin/admin-api';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { AdminSseService } from '../../shared/services/admin-sse.service';
import { applicationStateKey, initialApplicationState } from '../state/application.state';
import { ApplicationService } from './application.service';

const message = 'Coordinate reference system "EPSG:4326" is not one of the selected coordinate reference systems.';

const setup = () => {
  const getError$ = () => throwError(() => new HttpErrorResponse({
    status: 400,
    error: { errors: [{ entity: 'Application', property: 'crs', invalidValue: 'EPSG:4326', message }] },
  }));
  const adminSnackbarService = { showMessage: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideMockStore({ initialState: { [applicationStateKey]: initialApplicationState } }),
      { provide: TailormapAdminApiV1Service, useValue: { createApplication$: getError$, updateApplication$: getError$ } },
      { provide: AdminSnackbarService, useValue: adminSnackbarService },
      { provide: AdminSseService, useValue: {} },
    ],
  });
  return { service: TestBed.inject(ApplicationService), adminSnackbarService };
};

describe('ApplicationService', () => {

  test('shows the message of the API when creating an application fails', async () => {
    const { service, adminSnackbarService } = setup();
    expect(await firstValueFrom(service.createApplication$(getApplication({ crs: 'EPSG:4326' })))).toBeNull();
    expect(adminSnackbarService.showMessage).toHaveBeenCalledExactlyOnceWith(`Error while creating application: ${message}`);
  });

  test('shows the message of the API when updating an application fails', async () => {
    const { service, adminSnackbarService } = setup();
    expect(await firstValueFrom(service.updateApplication$('1', { crs: 'EPSG:4326' }))).toBeNull();
    expect(adminSnackbarService.showMessage).toHaveBeenCalledExactlyOnceWith(`Error while updating application: ${message}`);
  });

});
