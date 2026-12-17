import {
  OGC_API_CRS84, OgcApiCollectionModel, OgcApiConformanceModel, OgcApiFeatureCollectionModel, OgcApiFeatureModel, OGC_API_FEATURES_CONFORMANCE,
  OgcApiQueryablesModel,
} from '../models/ogc-api-features';

export const OGC_API_FEATURES_PDOK_URL = 'https://api.pdok.nl/kadaster/brk-bestuurlijke-gebieden/ogc/v1';

export const getOgcApiConformance = (overrides?: Partial<OgcApiConformanceModel>): OgcApiConformanceModel => ({
  conformsTo: [
    'http://www.opengis.net/spec/ogcapi-features-1/1.0/conf/core',
    'http://www.opengis.net/spec/ogcapi-features-1/1.0/conf/geojson',
    OGC_API_FEATURES_CONFORMANCE.CRS,
    OGC_API_FEATURES_CONFORMANCE.FILTER,
    OGC_API_FEATURES_CONFORMANCE.FEATURES_FILTER,
    OGC_API_FEATURES_CONFORMANCE.CQL2_TEXT,
    OGC_API_FEATURES_CONFORMANCE.BASIC_CQL2,
    OGC_API_FEATURES_CONFORMANCE.CASE_INSENSITIVE_COMPARISON,
    OGC_API_FEATURES_CONFORMANCE.BASIC_SPATIAL_FUNCTIONS_PLUS,
    OGC_API_FEATURES_CONFORMANCE.SPATIAL_FUNCTIONS,
  ],
  ...overrides,
});

export const getOgcApiCollection = (overrides?: Partial<OgcApiCollectionModel>): OgcApiCollectionModel => ({
  id: 'gemeentegebied',
  title: 'Gemeentegebied',
  crs: [
    OGC_API_CRS84,
    'http://www.opengis.net/def/crs/EPSG/0/28992',
    'http://www.opengis.net/def/crs/EPSG/0/3857',
  ],
  storageCrs: 'http://www.opengis.net/def/crs/EPSG/0/28992',
  links: [],
  ...overrides,
});

/**
 * The queryables of the PDOK `gemeentegebied` collection. The features also have `code` and `ligt_in_provincie_code`, which aren't
 * queryable.
 */
export const getPdokGemeentegebiedQueryables = (): OgcApiQueryablesModel => ({
  title: 'Gemeentegebied',
  properties: {
    // eslint-disable-next-line @typescript-eslint/naming-convention
    geometry: { 'x-ogc-role': 'primary-geometry', format: 'geometry-multipolygon' },
    identificatie: { description: 'Identificatie.', type: 'string' },
    ligt_in_provincie_naam: { description: 'Provincie naam.', type: 'string' },
    naam: { description: 'Naam.', type: 'string' },
  },
});

/**
 * The queryables of a GeoServer collection (`postgis:begroeidterreindeel`). GeoServer uses the type as `title`, marks geometries only
 * with a `geometry-*` format, and can have more than one geometry.
 */
export const getGeoServerQueryables = (): OgcApiQueryablesModel => ({
  title: 'begroeidterreindeel',
  properties: {
    identificatie: { title: 'string', type: 'string' },
    lv_publicatiedatum: { title: 'DateTime', type: 'string', format: 'date-time' },
    creationdate: { title: 'Date', type: 'string', format: 'date' },
    inonderzoek: { title: 'boolean', type: 'boolean', format: 'boolean' },
    relatievehoogteligging: { title: 'integer', type: 'integer' },
    geom: { title: 'Any geometry', format: 'geometry-any' },
    geom_kruinlijn: { title: 'Any geometry', format: 'geometry-any' },
  },
});

export const getOgcApiFeature = (overrides?: Partial<OgcApiFeatureModel>): OgcApiFeatureModel => ({
  type: 'Feature',
  id: 'gemeentegebied.1',
  properties: {
    code: '0307',
    identificatie: 'GM0307',
    ligt_in_provincie_code: '26',
    ligt_in_provincie_naam: 'Utrecht',
    naam: 'Amersfoort',
  },
  geometry: { type: 'Point', coordinates: [ 155000, 463000 ] },
  ...overrides,
});

export const getOgcApiFeatureCollection = (overrides?: Partial<OgcApiFeatureCollectionModel>): OgcApiFeatureCollectionModel => ({
  type: 'FeatureCollection',
  features: [getOgcApiFeature()],
  links: [],
  numberReturned: 1,
  ...overrides,
});
