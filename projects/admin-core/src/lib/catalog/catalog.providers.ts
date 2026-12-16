import { EnvironmentProviders, inject, Provider } from '@angular/core';
import { provideAdminInitializer } from '../shared/helpers/provide-admin-initializer';
import { provideState } from '@ngrx/store';
import { catalogReducer } from './state/catalog.reducer';
import { catalogStateKey } from './state/catalog.state';
import { GeoServiceService } from './services/geo-service.service';
import { FeatureSourceService } from './services/feature-source.service';
import { CatalogService } from './services/catalog.service';
import { registerFeatureTypeSections } from './feature-type-sections/feature-type-sections.registration';

function initCatalog() {
  inject(GeoServiceService).listenForGeoServiceChanges();
  inject(FeatureSourceService).listenForFeatureSourceChanges();
  inject(CatalogService).listenForCatalogChanges();
  registerFeatureTypeSections();
}

export function provideCatalog(): Array<Provider | EnvironmentProviders> {
  return [
    provideState(catalogStateKey, catalogReducer),
    provideAdminInitializer(initCatalog),
  ];
}
