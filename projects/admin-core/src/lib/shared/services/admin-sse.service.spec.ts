import { describe, test, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AuthenticatedUserService, TAILORMAP_SECURITY_API_V1_SERVICE, TailormapSecurityApiV1MockService } from '@tailormap-viewer/api';
import { AdminSseService } from './admin-sse.service';

const setup = () => {
  const close = vi.fn();
  const eventSource = vi.spyOn(window, 'EventSource').mockImplementation(function () {
    return { close } as unknown as EventSource;
  });
  eventSource.mockClear();
  TestBed.configureTestingModule({
    providers: [{ provide: TAILORMAP_SECURITY_API_V1_SERVICE, useClass: TailormapSecurityApiV1MockService }],
  });
  const authenticatedUserService = TestBed.inject(AuthenticatedUserService);
  TestBed.inject(AdminSseService);
  return { authenticatedUserService, eventSource, close };
};

describe('AdminSseService', () => {

  test('does not connect for an anonymous user', () => {
    const { authenticatedUserService, eventSource } = setup();
    authenticatedUserService.setUserDetails({ isAuthenticated: false });
    expect(eventSource).not.toHaveBeenCalled();
  });

  test('does not connect for a logged in user without the admin role', () => {
    const { authenticatedUserService, eventSource } = setup();
    authenticatedUserService.setUserDetails({ isAuthenticated: true, username: 'user', roles: ['user'] });
    expect(eventSource).not.toHaveBeenCalled();
  });

  test('connects for an admin user and closes the connection after logout', () => {
    const { authenticatedUserService, eventSource, close } = setup();
    authenticatedUserService.setUserDetails({ isAuthenticated: true, username: 'admin', roles: ['admin'] });
    expect(eventSource).toHaveBeenCalledTimes(1);
    authenticatedUserService.setUserDetails({ isAuthenticated: false });
    expect(close).toHaveBeenCalled();
  });

});
