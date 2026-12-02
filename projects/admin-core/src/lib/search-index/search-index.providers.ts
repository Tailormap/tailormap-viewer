import { EnvironmentProviders, inject, Provider } from '@angular/core';
import { provideAdminInitializer } from '../shared/helpers/provide-admin-initializer';
import { provideState } from '@ngrx/store';
import { searchIndexStateKey } from './state/search-index.state';
import { searchIndexReducer } from './state/search-index.reducer';
import { SearchIndexService } from './services/search-index.service';

function initSearchIndex() {
  inject(SearchIndexService).listenForSearchIndexChanges();
}

export function provideSearchIndex(): Array<Provider | EnvironmentProviders> {
  return [
    provideState(searchIndexStateKey, searchIndexReducer),
    provideAdminInitializer(initSearchIndex),
  ];
}
