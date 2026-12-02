import { EnvironmentProviders, inject, Provider } from '@angular/core';
import { provideAdminInitializer } from '../shared/helpers/provide-admin-initializer';
import { provideState } from '@ngrx/store';
import { applicationStateKey } from './state/application.state';
import { applicationReducer } from './state/application.reducer';
import { ApplicationService } from './services/application.service';
import { provideConfigurationComponents } from './components/components.providers';

function initApplication() {
  inject(ApplicationService).listenForApplicationChanges();
}

export function provideApplication(): Array<Provider | EnvironmentProviders> {
  return [
    ...provideConfigurationComponents(),
    provideState(applicationStateKey, applicationReducer),
    provideAdminInitializer(initApplication),
  ];
}
