import { describe, expect, test } from 'vitest';
import { OgcApiFeaturesHelper } from './ogc-api-features.helper';
import { getGeoServerQueryables, getOgcApiFeature, getPdokGemeentegebiedQueryables } from '../mock-data/ogc-api-features.mock-data';
import { AttributeType } from '../models/attribute-type.enum';
import { GeometryType } from '../models/geometry-type.enum';

describe('OgcApiFeaturesHelper', () => {

  describe('getCrsUri', () => {
    test('sends EPSG codes as EPSG URIs', () => {
      expect(OgcApiFeaturesHelper.getCrsUri('EPSG:28992')).toBe('http://www.opengis.net/def/crs/EPSG/0/28992');
      expect(OgcApiFeaturesHelper.getCrsUri('EPSG:3857')).toBe('http://www.opengis.net/def/crs/EPSG/0/3857');
    });

    test('sends EPSG:4326 as CRS84, because the map uses longitude first', () => {
      expect(OgcApiFeaturesHelper.getCrsUri('EPSG:4326')).toBe('http://www.opengis.net/def/crs/OGC/1.3/CRS84');
    });

    test('gives null for a code that is not an EPSG code', () => {
      expect(OgcApiFeaturesHelper.getCrsUri('urn:x-custom:1')).toBeNull();
    });
  });

  describe('getFeatureModel', () => {
    test('uses the GeoJSON id and the properties', () => {
      const feature = OgcApiFeaturesHelper.getFeatureModel(getOgcApiFeature({ id: 7 }), 'fallback');
      expect(feature.__fid).toBe('7');
      expect(feature.attributes).toEqual({
        code: '0307', identificatie: 'GM0307', ligt_in_provincie_code: '26', ligt_in_provincie_naam: 'Utrecht', naam: 'Amersfoort',
      });
    });

    test('uses the given id for a feature without an id', () => {
      expect(OgcApiFeaturesHelper.getFeatureModel(getOgcApiFeature({ id: undefined }), 'gemeentegebied.1.3').__fid).toBe('gemeentegebied.1.3');
    });

    test('turns nested values into JSON text', () => {
      const feature = OgcApiFeaturesHelper.getFeatureModel(getOgcApiFeature({
        properties: { name: 'a', nested: { b: 1 }, list: [ 1, 'x' ], empty: null },
      }), 'fallback');
      expect(feature.attributes).toEqual({ name: 'a', nested: '{"b":1}', list: '[1,"x"]', empty: null });
    });

    test('gives no attributes for a feature without properties', () => {
      expect(OgcApiFeaturesHelper.getFeatureModel(getOgcApiFeature({ properties: null }), 'fallback').attributes).toEqual({});
    });
  });

  describe('getLayerDetails', () => {
    test('maps the PDOK queryables', () => {
      const details = OgcApiFeaturesHelper.getLayerDetails('layer-1', 'gemeentegebied', getPdokGemeentegebiedQueryables());
      expect(details.id).toBe('layer-1');
      expect(details.featureTypeName).toBe('gemeentegebied');
      expect(details.editable).toBe(false);
      expect(details.geometryAttribute).toBe('geometry');
      expect(details.geometryType).toBe(GeometryType.MULTIPOLYGON);
      expect(details.geometryAttributeIndex).toBe(0);
      expect(details.attributes.map(a => [ a.name, a.type ])).toEqual([
        [ 'geometry', AttributeType.MULTIPOLYGON ],
        [ 'identificatie', AttributeType.STRING ],
        [ 'ligt_in_provincie_naam', AttributeType.STRING ],
        [ 'naam', AttributeType.STRING ],
      ]);
    });

    test('maps the GeoServer queryables, with the first geometry as the layer geometry', () => {
      const details = OgcApiFeaturesHelper.getLayerDetails('layer-1', 'postgis:begroeidterreindeel', getGeoServerQueryables());
      expect(details.geometryAttribute).toBe('geom');
      expect(details.geometryType).toBe(GeometryType.GEOMETRY);
      expect(details.geometryAttributeIndex).toBe(5);
      expect(details.attributes.map(a => [ a.name, a.type ])).toEqual([
        [ 'identificatie', AttributeType.STRING ],
        [ 'lv_publicatiedatum', AttributeType.TIMESTAMP ],
        [ 'creationdate', AttributeType.DATE ],
        [ 'inonderzoek', AttributeType.BOOLEAN ],
        [ 'relatievehoogteligging', AttributeType.INTEGER ],
        [ 'geom', AttributeType.GEOMETRY ],
        [ 'geom_kruinlijn', AttributeType.GEOMETRY ],
      ]);
    });

    test('uses no GeoServer title as label, because it only names the type or format', () => {
      const details = OgcApiFeaturesHelper.getLayerDetails('layer-1', 'postgis:begroeidterreindeel', getGeoServerQueryables());
      expect(details.attributes.map(a => a.alias)).toEqual(details.attributes.map(() => undefined));
    });

    test('maps numbers, unknown types and titles', () => {
      const details = OgcApiFeaturesHelper.getLayerDetails('layer-1', 'c', {
        properties: {
          area: { type: 'number', title: 'Area' },
          tags: { type: 'array' },
          location: { $ref: 'https://geojson.org/schema/Point.json' },
        },
      });
      expect(details.attributes.map(a => [ a.name, a.type, a.alias ])).toEqual([
        [ 'area', AttributeType.DOUBLE, 'Area' ],
        [ 'tags', AttributeType.STRING, undefined ],
        [ 'location', AttributeType.POINT, undefined ],
      ]);
      expect(details.geometryAttribute).toBe('location');
      expect(details.geometryType).toBe(GeometryType.POINT);
    });

    test('prefers the primary geometry', () => {
      const details = OgcApiFeaturesHelper.getLayerDetails('layer-1', 'c', {
        properties: {
          centroid: { format: 'geometry-point' },
          // eslint-disable-next-line @typescript-eslint/naming-convention
          shape: { format: 'geometry-polygon', 'x-ogc-role': 'primary-geometry' },
        },
      });
      expect(details.geometryAttribute).toBe('shape');
      expect(details.geometryAttributeIndex).toBe(1);
    });

    test('adds a geometry attribute when there are no queryables', () => {
      const details = OgcApiFeaturesHelper.getLayerDetails('layer-1', 'c', { properties: {} });
      expect(details.geometryAttribute).toBe('geometry');
      expect(details.geometryType).toBe(GeometryType.GEOMETRY);
      expect(details.attributes.map(a => [ a.name, a.type ])).toEqual([[ 'geometry', AttributeType.GEOMETRY ]]);
    });
  });

  describe('getColumnMetadata', () => {
    test('gives the queryables, then the other properties of the features as strings', () => {
      const details = OgcApiFeaturesHelper.getLayerDetails('layer-1', 'gemeentegebied', getPdokGemeentegebiedQueryables());
      const features = [OgcApiFeaturesHelper.getFeatureModel(getOgcApiFeature(), 'fallback')];
      expect(OgcApiFeaturesHelper.getColumnMetadata(details, features).map(c => [ c.name, c.type ])).toEqual([
        [ 'geometry', AttributeType.MULTIPOLYGON ],
        [ 'identificatie', AttributeType.STRING ],
        [ 'ligt_in_provincie_naam', AttributeType.STRING ],
        [ 'naam', AttributeType.STRING ],
        [ 'code', AttributeType.STRING ],
        [ 'ligt_in_provincie_code', AttributeType.STRING ],
      ]);
    });
  });

  describe('getNextLink', () => {
    const base = 'https://example.com/ogc/v1/collections/c/items';

    test('prefers the GeoJSON next link of the links for each format', () => {
      expect(OgcApiFeaturesHelper.getNextLink([
        { rel: 'self', type: 'application/geo+json', href: `${base}?limit=10` },
        { rel: 'next', type: 'text/html', href: `${base}?f=html&offset=10` },
        { rel: 'next', type: 'application/geo+json', href: `${base}?f=json&offset=10` },
      ], base)).toBe(`${base}?f=json&offset=10`);
    });

    test('takes a next link without a type, resolved against the items URL', () => {
      expect(OgcApiFeaturesHelper.getNextLink([{ rel: 'next', href: 'items?cursor=x' }], base))
        .toBe('https://example.com/ogc/v1/collections/c/items?cursor=x');
    });

    test('gives null without a next link', () => {
      expect(OgcApiFeaturesHelper.getNextLink([{ rel: 'prev', href: `${base}?offset=0` }], base)).toBeNull();
      expect(OgcApiFeaturesHelper.getNextLink(undefined, base)).toBeNull();
    });
  });

});
