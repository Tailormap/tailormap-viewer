import { EnvironmentProviders, inject, Provider } from '@angular/core';
import { provideAdminInitializer } from '../shared/helpers/provide-admin-initializer';
import { AdminSettingsRouterService } from '../settings/services/admin-settings-router.service';
import { Routes as AdminRoutes } from '../routes';
import { CoordinateReferenceSystemListComponent } from './coordinate-reference-system-list/coordinate-reference-system-list.component';

function initCoordinateReferenceSystems() {
  inject(AdminSettingsRouterService).registerSettingsRoutes(
    $localize `:@@admin-core.navigation.coordinate-reference-systems:Coordinate reference systems`,
    {
      path: AdminRoutes.COORDINATE_REFERENCE_SYSTEMS,
      component: CoordinateReferenceSystemListComponent,
    },
  );
}

export function provideCoordinateReferenceSystems(): Array<Provider | EnvironmentProviders> {
  return [
    provideAdminInitializer(initCoordinateReferenceSystems),
  ];
}
