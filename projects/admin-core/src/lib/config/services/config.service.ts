import { Injectable, inject } from '@angular/core';
import {
  ApiResponseHelper, ConfigModel, TailormapAdminApiV1Service,
} from '@tailormap-admin/admin-api';
import { BehaviorSubject, catchError, filter, map, Observable, of, tap, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { CrsInfoModel } from '../../coordinate-reference-systems/models/crs-info.model';

@Injectable({
  providedIn: 'root',
})
export class ConfigService {
  private adminApiService = inject(TailormapAdminApiV1Service);
  private adminSnackbarService = inject(AdminSnackbarService);


  public static DEFAULT_APPLICATION_KEY = 'default-app';

  public static COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY: string = 'selected-coordinate-reference-systems';

  private configSubject = new BehaviorSubject(new Map<string, ConfigModel>());

  public getConfig$(key: string, filterUntilLoaded = false): Observable<ConfigModel | null> {
    return this.configSubject.asObservable()
      .pipe(
        tap(configMap => {
          if (!configMap.has(key)) {
            this.fetchConfig$(key);
          }
        }),
        filter(configMap => !filterUntilLoaded || configMap.has(key)),
        map(configMap => {
          return configMap.get(key) || null;
        }),
      );
  }

  private fetchConfig$(key: string): void {
    this.adminApiService.getConfig$({ key })
      .pipe(
        catchError(() => of(null)),
      )
      .subscribe(config => {
        if (config) {
          this.setConfigValue(config);
        }
      });
  }

  public getConfigValue$(key: string, filterUntilLoaded = false): Observable<string | null> {
    return this.getConfig$(key, filterUntilLoaded)
      .pipe(
        map(c => c?.value ?? null),
      );
  }

  public getConfigObject$<T>(key: string, filterUntilLoaded = false): Observable<T | null> {
    return this.getConfig$(key, filterUntilLoaded)
      .pipe(
        map(c => c?.jsonValue as T || null),
      );
  }

  /** The coordinate reference systems selected for this Tailormap instance, an empty list when none are configured. */
  public getSelectedCoordinateReferenceSystems$(): Observable<CrsInfoModel[]> {
    return this.getConfigObject$<CrsInfoModel[]>(ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY)
      .pipe(map(list => Array.isArray(list) ? list : []));
  }

  /** Saves the configuration. Shows an error message and emits null when saving fails. */
  public saveConfig$(config: ConfigModel): Observable<ConfigModel | null> {
    return this.adminApiService.updateConfig$({ config })
      .pipe(
        catchError(err => {
          if (err instanceof HttpErrorResponse && err.status === 404) {
            return this.adminApiService.createConfig$({ config });
          }
          return throwError(() => err);
        }),
        catchError(err => {
          const message = ApiResponseHelper.getAdminApiErrorMessage(err);
          this.adminSnackbarService.showMessage($localize `:@@admin-core.config.error-saving:Error while saving the configuration: ${message}`);
          return of(null);
        }),
        tap(c => {
          if (c) {
            this.setConfigValue(c);
          }
        }),
      );
  }

  private setConfigValue(config: ConfigModel) {
    const currentConfig = this.configSubject.value;
    currentConfig.set(config.key, config);
    this.configSubject.next(currentConfig);
  }

  private getDefaultConfig(key: string): ConfigModel {
    return { key, value: null, jsonValue: null, availableForViewer: false };
  }

}
