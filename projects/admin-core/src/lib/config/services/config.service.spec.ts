import { describe, test, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, Observable, of, throwError } from 'rxjs';
import { ConfigModel, TailormapAdminApiV1Service } from '@tailormap-admin/admin-api';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { ConfigService } from './config.service';

const storedConfig: ConfigModel = { key: 'test', value: 'old', jsonValue: null, availableForViewer: false };
const newConfig: ConfigModel = { ...storedConfig, value: 'new' };

const getError$ = (status: number) => throwError(() => new HttpErrorResponse({ status, error: { message: 'Not allowed' } }));

const setup = (update$: Observable<ConfigModel>, create$: Observable<ConfigModel> = of(newConfig)) => {
  const adminApiService = {
    getConfig$: vi.fn(() => of(storedConfig)),
    updateConfig$: vi.fn(() => update$),
    createConfig$: vi.fn(() => create$),
  };
  const adminSnackbarService = { showMessage: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      { provide: TailormapAdminApiV1Service, useValue: adminApiService },
      { provide: AdminSnackbarService, useValue: adminSnackbarService },
    ],
  });
  return { service: TestBed.inject(ConfigService), adminApiService, adminSnackbarService };
};

const getValue = (service: ConfigService) => firstValueFrom(service.getConfigValue$('test', true));

describe('ConfigService', () => {

  test('saves an existing configuration', async () => {
    const { service, adminApiService, adminSnackbarService } = setup(of(newConfig));
    expect(await firstValueFrom(service.saveConfig$(newConfig))).toEqual(newConfig);
    expect(adminApiService.createConfig$).not.toHaveBeenCalled();
    expect(adminSnackbarService.showMessage).not.toHaveBeenCalled();
    expect(await getValue(service)).toBe('new');
  });

  test('creates a configuration that does not exist', async () => {
    const { service, adminApiService, adminSnackbarService } = setup(getError$(404));
    expect(await firstValueFrom(service.saveConfig$(newConfig))).toEqual(newConfig);
    expect(adminApiService.createConfig$).toHaveBeenCalledWith({ config: newConfig });
    expect(adminSnackbarService.showMessage).not.toHaveBeenCalled();
  });

  test('shows an error and keeps the stored value when updating fails', async () => {
    const { service, adminApiService, adminSnackbarService } = setup(getError$(400));
    expect(await getValue(service)).toBe('old');
    expect(await firstValueFrom(service.saveConfig$(newConfig))).toBeNull();
    expect(adminApiService.createConfig$).not.toHaveBeenCalled();
    expect(adminSnackbarService.showMessage).toHaveBeenCalledTimes(1);
    expect(await getValue(service)).toBe('old');
  });

  test('shows an error when creating fails', async () => {
    const { service, adminSnackbarService } = setup(getError$(404), getError$(400));
    expect(await firstValueFrom(service.saveConfig$(newConfig))).toBeNull();
    expect(adminSnackbarService.showMessage).toHaveBeenCalledTimes(1);
  });

});
