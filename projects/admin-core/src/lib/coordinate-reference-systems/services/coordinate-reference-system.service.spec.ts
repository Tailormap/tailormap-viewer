import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CoordinateReferenceSystemService } from './coordinate-reference-system.service';
import { CoordinateReferenceSystemPageModel } from '../models/coordinate-reference-system.model';

describe('CoordinateReferenceSystemService', () => {
  let service: CoordinateReferenceSystemService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ provideHttpClient(), provideHttpClientTesting() ],
    });
    service = TestBed.inject(CoordinateReferenceSystemService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  test('requests a page without filter and type', () => {
    const response: CoordinateReferenceSystemPageModel = { total: 0, page: 0, size: 50, items: [] };
    let result: CoordinateReferenceSystemPageModel | undefined;
    service.getCoordinateReferenceSystems$({ page: 0, size: 50 }).subscribe(r => result = r);
    const req = httpTestingController.expectOne(r => r.url === CoordinateReferenceSystemService.CRS_URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('50');
    expect(req.request.params.has('filter')).toBe(false);
    expect(req.request.params.has('type')).toBe(false);
    req.flush(response);
    expect(result).toEqual(response);
  });

  test('passes the trimmed filter and type', () => {
    service.getCoordinateReferenceSystems$({ filter: ' 2899 ', type: 'projected', page: 2, size: 25 }).subscribe();
    const req = httpTestingController.expectOne(r => r.url === CoordinateReferenceSystemService.CRS_URL);
    expect(req.request.params.get('filter')).toBe('2899');
    expect(req.request.params.get('type')).toBe('projected');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('25');
    req.flush({ total: 0, page: 2, size: 25, items: [] });
  });

  test('omits a blank filter', () => {
    service.getCoordinateReferenceSystems$({ filter: '   ', page: 0, size: 50 }).subscribe();
    const req = httpTestingController.expectOne(r => r.url === CoordinateReferenceSystemService.CRS_URL);
    expect(req.request.params.has('filter')).toBe(false);
    req.flush({ total: 0, page: 0, size: 50, items: [] });
  });
});
