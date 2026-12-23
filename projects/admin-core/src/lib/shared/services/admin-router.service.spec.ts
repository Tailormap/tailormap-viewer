import { describe, test, expect, vi } from 'vitest';
import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Route } from '@angular/router';
import { AdminRouterService } from './admin-router.service';

@Injectable()
class TestAdminRouterService extends AdminRouterService {}

describe('AdminRouterService', () => {

  const setup = () => {
    TestBed.configureTestingModule({
      providers: [ provideRouter([]), TestAdminRouterService ],
    });
    return TestBed.inject(TestAdminRouterService);
  };

  test('registers routes', () => {
    const service = setup();
    service.registerRoute('First', { path: 'first' });
    service.registerRoute('Second', { path: 'second' });
    expect(service.getRegisteredRoutes().map(r => r.label)).toEqual([ 'First', 'Second' ]);
  });

  test('ignores a route with a path that is already registered', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const service = setup();
    service.registerRoute('First', { path: 'first' });
    service.registerRoute('First again', { path: 'first' });
    expect(service.getRegisteredRoutes().map(r => r.label)).toEqual(['First']);
    expect(consoleError).toHaveBeenCalledWith('Admin route "first" (First again) is already registered, ignoring it');
  });

  test('adds registered routes to the lazy loaded admin route, not to another admin route before it', () => {
    const loadedAdminRoute: Route = { path: '', children: [] };
    const routes: Array<Route & { _loadedRoutes?: Route[] }> = [
      { path: 'admin', pathMatch: 'full', children: [] },
      { path: 'admin', loadChildren: () => [loadedAdminRoute], _loadedRoutes: [loadedAdminRoute] },
    ];
    TestBed.configureTestingModule({
      providers: [ provideRouter(routes), TestAdminRouterService ],
    });
    const service = TestBed.inject(TestAdminRouterService);
    service.registerRoute('First', { path: 'first' });
    expect(service.activateRegisteredRoutes().map(r => r.path)).toEqual(['first']);
    expect(loadedAdminRoute.children?.map(r => r.path)).toEqual(['first']);
  });

});
