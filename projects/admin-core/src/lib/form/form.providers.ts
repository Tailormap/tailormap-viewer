import { EnvironmentProviders, inject, Provider } from '@angular/core';
import { provideAdminInitializer } from '../shared/helpers/provide-admin-initializer';
import { provideState } from '@ngrx/store';
import { formStateKey } from './state/form.state';
import { formReducer } from './state/form.reducer';
import { FormService } from './services/form.service';

function initForm() {
  inject(FormService).listenForApplicationChanges();
}

export function provideForm(): Array<Provider | EnvironmentProviders> {
  return [
    provideState(formStateKey, formReducer),
    provideAdminInitializer(initForm),
  ];
}
