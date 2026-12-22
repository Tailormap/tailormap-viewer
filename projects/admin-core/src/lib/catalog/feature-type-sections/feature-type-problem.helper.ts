import { FeatureSourceModel, FeatureSourceProtocolEnum, FeatureTypeModel } from '@tailormap-admin/admin-api';
import { SettingsProblemModel } from '../../shared/settings-sections/settings-section.model';
import { WfsVersionHelper } from '../helpers/wfs-version.helper';

/**
 * The problems of a feature type itself, shown at the top of its settings form (and later in the catalog tree).
 */
export class FeatureTypeProblemHelper {

  public static getProblems(featureType: FeatureTypeModel, featureSource: FeatureSourceModel | null): SettingsProblemModel[] {
    const problems: SettingsProblemModel[] = [];
    if (!featureType.defaultGeometryAttribute) {
      problems.push({
        severity: 'warning',
        message: $localize `:@@admin-core.catalog.feature-type-no-default-geom-warning:This feature type does not have a geometry attribute.`,
      });
    }
    if (featureSource?.protocol === FeatureSourceProtocolEnum.JDBC) {
      if (!featureType.primaryKeyAttribute) {
        problems.push({
          severity: 'warning',
          message: $localize `:@@admin-core.catalog.feature-type-no-pk-warning:This feature type does not have a primary key.`,
        });
      }
      if (!featureType.writeable) {
        // eslint-disable-next-line max-len
        const message = $localize `:@@admin-core.catalog.feature-type-read-only-warning-jdbc:This JDBC feature type is read-only because of a missing primary key, a composite primary key or an unknown column type. Check the logs for warnings after refreshing the feature source for details.`;
        problems.push({ severity: 'warning', message });
      }
    }
    if (featureSource?.protocol === FeatureSourceProtocolEnum.WFS && WfsVersionHelper.isUnsupportedVersion(featureSource.url)) {
      problems.push({
        severity: 'error',
        message: $localize `:@@admin-core.catalog.wfs-version-warning:Only WFS version 2.0.0 is supported. Remove the VERSION parameter from the URL.`,
      });
    }
    return problems;
  }

}
