import { FeatureModel, FeaturesResponseModel, FilterGroupModel, OgcApiFeatureModel, OgcApiFeaturesHelper } from '@tailormap-viewer/api';
import { FeatureHelper } from '@tailormap-viewer/map';
import { CqlFilterHelper } from '../../filter/helpers/cql-filter.helper';
import { OgcApiFeaturesLayerMetadataModel } from '../../models/ogc-api-features-layer-metadata.model';

export class OgcApiFeaturesLayerHelper {

  /** A feature without a GeoJSON `id` gets the `fallbackId`, or else an id made from the page and its index. */
  public static toFeatureModels(
    features: OgcApiFeatureModel[] | undefined,
    metadata: OgcApiFeaturesLayerMetadataModel,
    page: number,
    fallbackId?: string,
  ): FeatureModel[] {
    return (features ?? []).map((feature, index) => {
      const featureModel = OgcApiFeaturesHelper.getFeatureModel(feature, fallbackId ?? `${metadata.source.collectionId}.${page}.${index}`);
      return {
        ...featureModel,
        ...(feature.geometry ? { geometry: FeatureHelper.geoJsonToWkt(feature.geometry, metadata.swapXY) } : {}),
        crs: metadata.projectionCode,
      };
    });
  }

  public static getFilter(
    layerId: string,
    metadata: OgcApiFeaturesLayerMetadataModel,
    filterGroups: FilterGroupModel[] | undefined,
  ): string | undefined {
    return CqlFilterHelper.getCql2TextFilterForLayer(filterGroups ?? [], layerId, metadata.capabilities) ?? undefined;
  }

  public static emptyResponse(): FeaturesResponseModel {
    return { features: [], columnMetadata: [], total: null, page: null, pageSize: null, template: null };
  }

}
