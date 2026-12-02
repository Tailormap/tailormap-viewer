import { EnvironmentProviders, inject, Provider } from '@angular/core';
import { provideAdminInitializer } from '../shared/helpers/provide-admin-initializer';
import { provideState } from '@ngrx/store';
import { userStateKey } from './state/user.state';
import { userReducer } from './state/user.reducer';
import { UserService } from './services/user.service';
import { GroupService } from './services/group.service';

function initUser() {
  inject(UserService).listenForUserChanges();
  inject(GroupService).listenForGroupChanges();
}

export function provideUser(): Array<Provider | EnvironmentProviders> {
  return [
    provideState(userStateKey, userReducer),
    provideAdminInitializer(initUser),
  ];
}
