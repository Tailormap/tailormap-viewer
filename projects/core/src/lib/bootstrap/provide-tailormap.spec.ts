import { describe, test, expect } from 'vitest';
import { InjectionToken, Provider } from '@angular/core';
import { ENVIRONMENT_CONFIG } from '@tailormap-viewer/api';
import { provideTailormap } from './provide-tailormap';

const ENVIRONMENT_TOKEN = new InjectionToken<string>('environment');

const isEnvironmentConfigProvider = (provider: unknown) =>
  typeof provider === 'object' && provider !== null && (provider as { provide?: unknown }).provide === ENVIRONMENT_CONFIG;

describe('provideTailormap', () => {

  test('puts the environment providers after the core, so they can override core tokens', () => {
    const environmentProvider: Provider = { provide: ENVIRONMENT_TOKEN, useValue: 'devtools' };
    const providers = provideTailormap({ production: false, viewerBaseUrl: 'http://localhost:4200/app/', providers: [environmentProvider] });
    const coreIndex = providers.findIndex(isEnvironmentConfigProvider);
    expect(coreIndex).toBeGreaterThan(-1);
    expect(providers.indexOf(environmentProvider)).toBeGreaterThan(-1);
    expect(providers.indexOf(environmentProvider)).toBeGreaterThan(coreIndex);
  });

  test('passes only production and viewerBaseUrl to the core', () => {
    const providers = provideTailormap({ production: true, viewerBaseUrl: '/app/', providers: [] });
    expect(providers.find(isEnvironmentConfigProvider)).toEqual({
      provide: ENVIRONMENT_CONFIG,
      useValue: { production: true, viewerBaseUrl: '/app/' },
    });
  });

  test('works without environment providers', () => {
    expect(provideTailormap({ production: false, viewerBaseUrl: '/app/' }).some(isEnvironmentConfigProvider)).toBe(true);
  });

});
