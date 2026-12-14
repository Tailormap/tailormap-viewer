import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { ApplicationPageComponent } from './application-page.component';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { provideMockStore } from '@ngrx/store/testing';
import { APP_BASE_HREF } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { ApplicationService } from '../../application/services/application.service';
const initialState = {
  //eslint-disable-next-line @typescript-eslint/naming-convention
  'admin-application': {
    applicationsLoadStatus: 'IDLE',
  },
};

describe('ApplicationPageComponent', () => {
  test('should render', async () => {
    await render(ApplicationPageComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      imports: [],
      providers: [
        provideMockStore({ initialState }),
        provideHttpClient(),
        { provide: APP_BASE_HREF, useValue: '' },
        { provide: ApplicationService, useValue: { loadApplications: vi.fn() } },
      ],
    });
    expect(await screen.findByText('Applications')).toBeInTheDocument();
  });
});
