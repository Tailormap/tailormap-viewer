import { describe, test, expect } from 'vitest';
import { render } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { TailormapRootComponent } from './tailormap-root.component';

@Component({ selector: 'tm-test-page', template: 'test page' })
class TestPageComponent {}

describe('TailormapRootComponent', () => {

  test('renders the routed page', async () => {
    const { fixture, navigate } = await render(TailormapRootComponent, {
      providers: [provideRouter([{ path: '', component: TestPageComponent }])],
    });
    await navigate('/');
    expect(fixture.nativeElement.textContent).toContain('test page');
  });

});
