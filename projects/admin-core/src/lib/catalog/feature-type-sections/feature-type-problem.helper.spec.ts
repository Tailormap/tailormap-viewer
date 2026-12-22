import { describe, test, expect } from 'vitest';
import { FeatureSourceModel, FeatureSourceProtocolEnum, getFeatureType } from '@tailormap-admin/admin-api';
import { FeatureTypeProblemHelper } from './feature-type-problem.helper';

const featureSource = (protocol: FeatureSourceProtocolEnum, url = ''): FeatureSourceModel => ({
  id: '1', type: 'feature-source', title: 'source', protocol, url, featureTypes: [],
});

const problems = (...args: Parameters<typeof FeatureTypeProblemHelper.getProblems>) =>
  FeatureTypeProblemHelper.getProblems(...args).map(p => `${p.severity}: ${p.message}`);

describe('FeatureTypeProblemHelper', () => {

  test('no problems for an editable JDBC feature type with a geometry', () => {
    const featureType = getFeatureType({ defaultGeometryAttribute: 'geom', primaryKeyAttribute: 'id', writeable: true });
    expect(problems(featureType, featureSource(FeatureSourceProtocolEnum.JDBC))).toEqual([]);
  });

  test('warns about a missing geometry, a missing primary key and a read-only JDBC feature type', () => {
    const featureType = getFeatureType({ defaultGeometryAttribute: null, primaryKeyAttribute: null, writeable: false });
    expect(problems(featureType, featureSource(FeatureSourceProtocolEnum.JDBC))).toEqual([
      'warning: This feature type does not have a geometry attribute.',
      'warning: This feature type does not have a primary key.',
      expect.stringMatching(/^warning: This JDBC feature type is read-only/),
    ]);
  });

  test('a read-only WFS feature type is not a problem, an unsupported WFS version is an error', () => {
    const featureType = getFeatureType({ defaultGeometryAttribute: 'geom', primaryKeyAttribute: null, writeable: false });
    expect(problems(featureType, featureSource(FeatureSourceProtocolEnum.WFS, 'https://example.com/wfs?VERSION=2.0.0'))).toEqual([]);
    expect(problems(featureType, featureSource(FeatureSourceProtocolEnum.WFS, 'https://example.com/wfs?VERSION=1.1.0'))).toEqual([
      'error: Only WFS version 2.0.0 is supported. Remove the VERSION parameter from the URL.',
    ]);
  });

});
