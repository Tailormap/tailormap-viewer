import { EnvironmentProviders, inject, provideEnvironmentInitializer, Service } from '@angular/core';

/**
 * Keeps track of the admin initializers that have run in this app.
 */
@Service()
export class AdminInitializerRegistryService {
  private initializersRun = new Set<() => void>();

  /**
   * Marks an initializer as run.
   *
   * @returns false when it had run already.
   */
  public markRun(initializer: () => void): boolean {
    if (this.initializersRun.has(initializer)) {
      return false;
    }
    this.initializersRun.add(initializer);
    return true;
  }
}

/**
 * An environment initializer that runs once per app, however often it is provided.
 *
 * `provideAdminCore()` is provided by the admin route, but also by extension routes outside the admin that use the admin's
 * services and state (each such route gets its own environment injector, which runs its initializers again). The
 * initializers register routes, components and server event listeners in root services, which must happen only once.
 *
 * @param initializer A function declared once (not an inline arrow function), because it is what identifies the
 * initializer. Runs in an injection context.
 */
export function provideAdminInitializer(initializer: () => void): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    if (inject(AdminInitializerRegistryService).markRun(initializer)) {
      initializer();
    }
  });
}
