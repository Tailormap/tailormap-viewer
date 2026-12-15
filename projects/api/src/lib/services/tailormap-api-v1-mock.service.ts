import { Injectable } from '@angular/core';
import {
  ViewerResponseModel, LayerDetailsModel, MapResponseModel, VersionResponseModel, FeatureModel, ConfigResponseModel,
  SearchResponseModel, AttachmentMetadataModel, BoundsModel, UploadCategoryEnum,
} from '../models';
import { delay, Observable, of, throwError } from 'rxjs';
import { TailormapApiV1ServiceModel } from './tailormap-api-v1.service.model';
import { FeaturesResponseModel } from '../models/features-response.model';
import { UniqueValuesResponseModel } from '../models/unique-values-response.model';
import {
  getViewerResponseData, getFeaturesResponseModel, getLayerDetailsModel, getMapResponseData,
  getUniqueValuesResponseModel,
  getVersionResponseModel, getFeatureModel, getConfigModel, getLayerExtractFormatsModel,
} from '../mock-data';
import { HttpErrorResponse, HttpResponse, HttpStatusCode } from '@angular/common/http';
import { LayerExtractCapabilitiesModel } from '../models/layer-extract-capabilities.model';
import { LayerExtractResponseModel } from '../models/layer-extract-response.model';

@Injectable()
export class TailormapApiV1MockService implements TailormapApiV1ServiceModel {

  public getVersion$(): Observable<VersionResponseModel> {
    return of(getVersionResponseModel());
  }

  public getViewer$(_id?: string): Observable<ViewerResponseModel> {
    return of(getViewerResponseData());
  }

  public getMap$(_applicationId: string): Observable<MapResponseModel> {
    return of(getMapResponseData());
  }

  public getDescribeLayer$(_params: {
    applicationId: string;
    layerId: string;
  }): Observable<LayerDetailsModel> {
    return of(getLayerDetailsModel());
  }

  public getFeatures$(_params: {
    applicationId: string;
    layerId: string;
    x?: number;
    y?: number;
    crs?: string;
    distance?: number;
    __fid?: string;
    simplify?: boolean;
    filter?: string;
    page?: number;
    pageSize?: number;
    sortBy?: string;
    sortOrder?: string;
  }): Observable<FeaturesResponseModel> {
    return of(getFeaturesResponseModel()).pipe(delay(3000));
  }

  public getUniqueValues$(_params: {
    applicationId: string;
    layerId: string;
    attribute: string;
    filter?: string;
  }): Observable<UniqueValuesResponseModel> {
    return of(getUniqueValuesResponseModel());
  }

  public getLayerExtractFormats$(_params: { applicationId: string; layerId: string }): Observable<LayerExtractCapabilitiesModel> {
    return of(getLayerExtractFormatsModel());
  }

  public requestLayerExtract$(_params: {
    applicationId: string;
    layerId: string;
    clientId: string;
    outputFormat: string;
    attributes?: string[];
    filter?: string;
    sort: { column: string; direction: string } | null;
  }): Observable<LayerExtractResponseModel> {
    return of({
      downloadId: crypto.randomUUID(), message: 'Layer extract request received',
    });
  }

  public downloadLayerExtract$(_params: { applicationId: string; layerId: string; downloadId: string }): Observable<HttpResponse<Blob>> {
    return of(new HttpResponse<Blob>({ body: new Blob(['']) }));
  }

  public createFeature$(params: { applicationId: string; layerId: string; feature: FeatureModel }): Observable<FeatureModel> {
    return of(getFeatureModel({ "__fid": params.feature.__fid }));
  }

  public deleteFeature$(_params: { applicationId: string; layerId: string; fid: string }): Observable<HttpStatusCode> {
    return of(HttpStatusCode.NoContent);
  }

  public updateFeature$(params: { applicationId: string; layerId: string; feature: FeatureModel }): Observable<FeatureModel> {
    return of(getFeatureModel({ "__fid": params.feature.__fid }));
  }

  public getConfig$<T>(key: string): Observable<ConfigResponseModel<T>> {
    return of(getConfigModel<T>({ key }));
  }

  public getProjectionWKT$(): Observable<ConfigResponseModel<string>> {
    return of(getConfigModel<string>({
      key: 'EPSG:3857',
      // eslint-disable-next-line max-len
      value: 'PROJCS["WGS 84 / Pseudo-Mercator", GEOGCS["WGS 84", DATUM["World Geodetic System 1984", SPHEROID["WGS 84", 6378137.0, 298.257223563, AUTHORITY["EPSG","7030"]], AUTHORITY["EPSG","6326"]], PRIMEM["Greenwich", 0.0, AUTHORITY["EPSG","8901"]], UNIT["degree", 0.017453292519943295], AXIS["Geodetic latitude", NORTH], AXIS["Geodetic longitude", EAST], AUTHORITY["EPSG","4326"]], PROJECTION["Popular Visualisation Pseudo Mercator", AUTHORITY["EPSG","1024"]], PARAMETER["semi_minor", 6378137.0], PARAMETER["latitude_of_origin", 0.0], PARAMETER["central_meridian", 0.0], PARAMETER["scale_factor", 1.0], PARAMETER["false_easting", 0.0], PARAMETER["false_northing", 0.0], UNIT["m", 1.0], AXIS["Easting", EAST], AXIS["Northing", NORTH], AUTHORITY["EPSG","3857"]]',
    }));
  }

  public search$(_params: { applicationId: string; layerId: string; query: string; start?: number }): Observable<SearchResponseModel> {
    return of({ start: 0, documents: [], maxScore: 0, total: 0 });
  }

  public getLatestUpload$(category: string): Observable<any> {
    switch (category) {
      case UploadCategoryEnum.DRAWING_STYLE:
        return of({
          styles: [{
            'type': 'IMAGE', 'style': {
              'markerImage': '/uploads/drawing-style-image/07d2f7aa-6eb1-442a-822d-896514a9bc0d/drinkwater.svg',
              'description': 'Drinkwater',
              'marker': 'circle',
              'markerSize': 11,
              'markerRotation': 0,
              'markerFillColor': 'rgb(0, 136, 85)',
              'markerStrokeColor': 'rgb(255, 255, 255)',
              'markerStrokeWidth': 1,
              'label': '',
              'labelSize': 8,
              'labelColor': 'rgb(0, 0, 0)',
              'labelOutlineColor': 'rgb(255, 255, 255)',
              'fillOpacity': 30,
              'strokeColor': 'rgb(98, 54, 255)',
              'strokeWidth': 3,
              'strokeOpacity': 100,
              'fillColor': 'rgb(98, 54, 255)',
            },
          }],
        });
      default:
        // return a 404 error by default
        return throwError(() => new HttpErrorResponse({
          status: HttpStatusCode.NotFound,
          statusText: 'Not Found',
        }));
    }
  }

  public addAttachment$(_params: {
    applicationId: string;
    layerId: string;
    featureId: string;
    attribute: string;
    file: File;
    description: string | undefined;
  }): Observable<any> {
    return of({ id: crypto.randomUUID() });
  }

  public listAttachments$(_params: { applicationId: string; layerId: string; featureId: string }): Observable<AttachmentMetadataModel[]> {
    return of([]);
  }

  public getAttachmentUrl(params: { applicationId: string; layerId: string; attachmentId: string }): string {
    return 'url-to-attachment/' + params.attachmentId;
  }

  public deleteAttachment$(_params: { applicationId: string; layerId: string; attachmentId: string }): any {
    return of();
  }

  public retrieveZoomToExtentBounds$(_params: { applicationId: string; layerId: string; filter?: string }): Observable<BoundsModel> {
    return of({
      minx: 130015, miny: 459147, maxx: 130997, maxy: 460030,
    });
  }
}
