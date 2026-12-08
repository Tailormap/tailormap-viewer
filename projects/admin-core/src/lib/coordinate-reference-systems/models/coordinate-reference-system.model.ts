import { BoundsModel } from '@tailormap-viewer/api';

export type CoordinateReferenceSystemType = 'projected' | 'geographic';

/** Summary of a coordinate reference system (CRS) known to GeoTools, see `CrsInfo` in the admin API. */
export interface CoordinateReferenceSystemModel {
  code: string;
  name: string;
  type: CoordinateReferenceSystemType;
  unit?: string | null;
  areaOfUse?: string | null;
  bounds?: BoundsModel | null;
}

/** A page of coordinate reference systems matching a filter, see `CrsPage` in the admin API. */
export interface CoordinateReferenceSystemPageModel {
  total: number;
  page: number;
  size: number;
  items: CoordinateReferenceSystemModel[];
}

export interface CoordinateReferenceSystemQueryModel {
  filter?: string;
  type?: CoordinateReferenceSystemType | null;
  page: number;
  size: number;
}
