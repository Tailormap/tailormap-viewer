import { FeatureModel, FeaturesResponseModel, FilterGroupModel, OgcApiFeatureModel, OgcApiFeaturesHelper } from '@tailormap-viewer/api';
import { FeatureHelper } from '@tailormap-viewer/map';
import { CqlFilterHelper } from '../../filter/helpers/cql-filter.helper';
import { OgcApiFeaturesLayerMetadataModel } from '../../models/ogc-api-features-layer-metadata.model';

/**
 * Turns the features of an OGC API - Features layer into the viewer's models, and the viewer's filters into a request filter.
 */
export class OgcApiFeaturesLayerHelper {

  /**
   * @param features The GeoJSON features.
   * @param metadata The metadata of the layer.
   * @param page Used in the id of a feature without a GeoJSON `id`.
   * @param fallbackId The id of a feature without a GeoJSON `id`, instead of one made from the page.
   */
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

  /**
   * The CQL2 text filter of the filter groups for this layer, or undefined when there is none.
   */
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
