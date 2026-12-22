import { vi } from 'vitest';
import { AuthenticatedUserService } from '@tailormap-viewer/api';
import { of } from 'rxjs';

export class AuthenticatedUserTestHelper {

  public static provideAuthenticatedUserServiceWithUser() {
    return AuthenticatedUserTestHelper.provideAuthenticatedUserService(true, ['some-user']);
  }

  public static provideAuthenticatedUserServiceWithAdminUser() {
    return AuthenticatedUserTestHelper.provideAuthenticatedUserService(true, ['admin']);
  }

  public static provideAuthenticatedUserService(isAuthenticated: boolean, roles: string[], username?: string) {
    return {
      provide: AuthenticatedUserService,
      useValue: {
        getUserDetails$: vi.fn(() => of({ isAuthenticated, roles, username })),
        isAdminUser$: vi.fn(() => of(roles.includes('admin'))),
      },
    };
  }

}
