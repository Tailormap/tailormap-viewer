import { EnvironmentProviders, inject, Provider } from '@angular/core';
import { provideAdminInitializer } from '../shared/helpers/provide-admin-initializer';
import { AdminSettingsRouterService } from '../settings/services/admin-settings-router.service';
import { Routes as AdminRoutes } from '../routes';
import { CoordinateReferenceSystemsPageComponent } from './coordinate-reference-systems-page/coordinate-reference-systems-page.component';

function initCoordinateReferenceSystems() {
  inject(AdminSettingsRouterService).registerSettingsRoutes(
    $localize `:@@admin-core.navigation.coordinate-reference-systems:Coordinate reference systems`,
    {
      path: AdminRoutes.COORDINATE_REFERENCE_SYSTEMS,
      component: CoordinateReferenceSystemsPageComponent,
    },
  );
}

export function provideCoordinateReferenceSystems(): Array<Provider | EnvironmentProviders> {
  return [
    provideAdminInitializer(initCoordinateReferenceSystems),
  ];
}
