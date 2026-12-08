import { ExtendedGeoServiceLayerModel } from '../../catalog/models/extended-geo-service-layer.model';
import { CrsInfoModel } from '../../coordinate-reference-systems/models/crs-info.model';

export interface ProjectionAvailability {
  label: string;
  available: boolean;
}

export class AdminProjectionsHelper {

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
