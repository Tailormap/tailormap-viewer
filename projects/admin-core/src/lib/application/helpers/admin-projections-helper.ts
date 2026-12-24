import { BaseComponentTypeEnum, CoordinateLinkWindowConfigModel, MouseCoordinatesConfigModel } from '@tailormap-viewer/api';
import { ApplicationModel } from '@tailormap-admin/admin-api';
import { ExtendedGeoServiceLayerModel } from '../../catalog/models/extended-geo-service-layer.model';
import { CrsInfoModel } from '../../coordinate-reference-systems/models/crs-info.model';
import { ApplicationModelHelper } from './application-model.helper';

export interface ProjectionAvailability {
  label: string;
  available: boolean;
}

export class AdminProjectionsHelper {

  /** The components always offer this CRS, also when it is not one of the selected coordinate reference systems. */
  private static COMPONENTS_FIXED_CRS = 'EPSG:4326';

  /**
   * Get where each CRS is used in the applications (including stories): as the projection of the application, or in the settings
   * of the mouse coordinates and coordinate link components, also when the component is disabled.
   *
   * @returns labels to show to the user, by CRS code
   */
  public static getCrsUsage(applications: ApplicationModel[]): Map<string, string[]> {
    const usage = new Map<string, string[]>();
    const addUsage = (crs: string, label: string) => usage.set(crs, [ ...(usage.get(crs) ?? []), label ]);
    applications.forEach(application => {
      const applicationLabel = ApplicationModelHelper.getApplicationLabel(application);
      if (application.crs) {
        addUsage(application.crs, applicationLabel);
      }
      application.components?.forEach(({ type, config }) => {
        let componentLabel = '';
        let projections: string[] = [];
        if (type === BaseComponentTypeEnum.MOUSE_COORDINATES) {
          componentLabel = $localize `:@@admin-core.application.component-mouse-coordinates:Mouse coordinates`;
          projections = (config as MouseCoordinatesConfigModel).displays?.map(display => display.projection) ?? [];
        } else if (type === BaseComponentTypeEnum.COORDINATE_LINK_WINDOW) {
          componentLabel = $localize `:@@admin-core.application.component-coordinate-link-window:Coordinate Link Window`;
          projections = (config as CoordinateLinkWindowConfigModel).urls?.map(url => url.projection) ?? [];
        }
        new Set(projections).forEach(crs => {
          if (crs !== AdminProjectionsHelper.COMPONENTS_FIXED_CRS) {
            addUsage(crs, `${applicationLabel} - ${componentLabel}`);
          }
        });
      });
    });
    return usage;
  }

  public static getProjectionAvailabilityForServiceLayer(
    layer: ExtendedGeoServiceLayerModel | undefined,
    layersInService: ExtendedGeoServiceLayerModel[],
    projections: CrsInfoModel[],
  ): ProjectionAvailability[] {
    const crs: string[] = [];
    while (layer) {
      if (layer.crs) {
        crs.push(...layer.crs);
      }
      layer = layersInService.find(l => l.id === layer?.parentId);
    }
    return projections.map(crsInfo => ({
      label: crsInfo.name,
      available: crs.includes(crsInfo.code),
    }));
  }
}
