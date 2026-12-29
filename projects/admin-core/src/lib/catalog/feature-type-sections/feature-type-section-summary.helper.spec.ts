import { describe, test, expect } from 'vitest';
import { getFeatureType } from '@tailormap-admin/admin-api';
import { AttributeType, GeometryType } from '@tailormap-viewer/api';
import { FeatureTypeSectionSummaryHelper } from './feature-type-section-summary.helper';

describe('FeatureTypeSectionSummaryHelper', () => {

  test('summarizes whether a template is set', () => {
    expect(FeatureTypeSectionSummaryHelper.getTemplateSummary(getFeatureType({ settings: {} })).text).toBe('Not set');
    expect(FeatureTypeSectionSummaryHelper.getTemplateSummary(getFeatureType({
      settings: { template: { template: ' ', templateLanguage: 'simple', markupLanguage: 'markdown' } },
    })).text).toBe('Not set');
    expect(FeatureTypeSectionSummaryHelper.getTemplateSummary(getFeatureType({
      settings: { template: { template: '# {{name}}', templateLanguage: 'simple', markupLanguage: 'markdown' } },
    })).text).toBe('Set');
  });

  test('summarizes the attributes, with the geometry type as icon', () => {
    const attributes = [ 'a', 'b', 'c' ].map(name => ({ id: name, name, type: AttributeType.STRING }));
    const settings = { hideAttributes: ['a'], editableAttributes: [ 'b', 'c' ] };
    expect(FeatureTypeSectionSummaryHelper.getAttributesSummary(getFeatureType({ attributes, settings, writeable: true })))
      .toEqual({ text: 'Total: 3, hidden: 1, editable: 2', icons: [] });
    const withGeometry = getFeatureType({
      attributes: [ ...attributes, { id: 'geom', name: 'geom', type: AttributeType.MULTIPOLYGON }],
      defaultGeometryAttribute: 'geom',
      settings,
      writeable: false,
    });
    expect(FeatureTypeSectionSummaryHelper.getAttributesSummary(withGeometry)).toEqual({
      text: 'Total: 4, hidden: 1',
      icons: [{ svgIcon: 'draw_polygon', label: 'Geometry type: polygon' }],
    });
  });

  test('shows the geometry type for new features of a generic geometry attribute of a writeable feature type', () => {
    const featureType = (writeable: boolean, newFeatureGeometryType?: GeometryType) => getFeatureType({
      attributes: [{ id: 'geom', name: 'geom', type: AttributeType.GEOMETRY }],
      defaultGeometryAttribute: 'geom',
      settings: { newFeatureGeometryType },
      writeable,
    });
    expect(FeatureTypeSectionSummaryHelper.getGeometryTypeIcon(featureType(true, GeometryType.POLYGON)))
      .toEqual({ svgIcon: 'draw_polygon', label: 'Geometry type: any geometry, polygon for new features' });
    expect(FeatureTypeSectionSummaryHelper.getGeometryTypeIcon(featureType(true)))
      .toEqual({ svgIcon: 'map', label: 'Geometry type: any geometry' });
    expect(FeatureTypeSectionSummaryHelper.getGeometryTypeIcon(featureType(false, GeometryType.POLYGON)))
      .toEqual({ svgIcon: 'map', label: 'Geometry type: any geometry' });
  });

  test('summarizes the attachment attributes', () => {
    expect(FeatureTypeSectionSummaryHelper.getAttachmentAttributesSummary(getFeatureType({ settings: {} })).text).toBe('None');
    expect(FeatureTypeSectionSummaryHelper.getAttachmentAttributesSummary(getFeatureType({
      settings: {
        attachmentAttributes: [
          { attributeName: 'photo', mimeType: null, maxAttachmentSize: null },
          { attributeName: 'report', mimeType: null, maxAttachmentSize: null },
        ],
      },
    })).text).toBe('photo, report');
  });

  test('summarizes the combination lists', () => {
    expect(FeatureTypeSectionSummaryHelper.getCombinationListsSummary(getFeatureType({ settings: { combinationLists: [] } })).text).toBe('None');
    expect(FeatureTypeSectionSummaryHelper.getCombinationListsSummary(getFeatureType({
      settings: {
        combinationLists: [
          { attributes: [ 'group', 'species' ], rows: [[ 'Birds', 'Sparrow' ], [ 'Mammals', 'Badger' ]] },
          { attributes: [ 'group', 'stage' ], rows: [[ 'Birds', 'Adult' ]] },
        ],
      },
    })).text).toBe('Lists: 2, rows: 3');
  });

});
