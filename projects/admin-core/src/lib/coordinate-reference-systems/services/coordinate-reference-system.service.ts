import { inject, Service } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { TailormapAdminApiV1Service } from '@tailormap-admin/admin-api';
import { CoordinateReferenceSystemPageModel, CoordinateReferenceSystemQueryModel } from '../models/coordinate-reference-system.model';

/** Retrieves the coordinate reference systems from the CoordinateReferenceSystemAdminController. */
@Service()
export class CoordinateReferenceSystemService {
  private httpClient = inject(HttpClient);

  public static CRS_URL = `${TailormapAdminApiV1Service.BASE_URL}/crs`;

  public getCoordinateReferenceSystems$(query: CoordinateReferenceSystemQueryModel): Observable<CoordinateReferenceSystemPageModel> {
    let params = new HttpParams()
      .set('page', query.page)
      .set('size', query.size);
    const filter = query.filter?.trim();
    if (filter) {
      params = params.set('filter', filter);
    }
    if (query.type) {
      params = params.set('type', query.type);
    }
    return this.httpClient.get<CoordinateReferenceSystemPageModel>(CoordinateReferenceSystemService.CRS_URL, { params });
  }
}
