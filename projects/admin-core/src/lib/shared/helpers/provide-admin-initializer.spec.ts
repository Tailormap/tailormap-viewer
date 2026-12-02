import { describe, test, expect, vi } from 'vitest';
import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideAdminInitializer } from './provide-admin-initializer';

describe('provideAdminInitializer', () => {

  const createInjector = (...initializers: Array<() => void>) =>
    createEnvironmentInjector(initializers.map(provideAdminInitializer), TestBed.inject(EnvironmentInjector));

  test('runs an initializer once, however often it is provided', () => {
    const initializer = vi.fn();
    createInjector(initializer);
    createInjector(initializer);
    expect(initializer).toHaveBeenCalledTimes(1);
  });

  test('runs each initializer', () => {
    const first = vi.fn();
    const second = vi.fn();
    createInjector(first, second);
    createInjector(first, second);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

});
