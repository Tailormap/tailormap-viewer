import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { StreetviewComponent } from './streetview.component';
import { getMapServiceMock } from '../../../test-helpers/map-service.mock';
import { projectionServiceProvider } from '../../../test-helpers/projection-service.mock';

describe('StreetviewComponent', () => {

  test('should render', async () => {
    const mapServiceMock = getMapServiceMock(undefined, 'EPSG:28992');
    await render(StreetviewComponent, {
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      imports: [],
      providers: [ mapServiceMock.provider, projectionServiceProvider ],
    });
    expect(mapServiceMock.createTool$).toHaveBeenCalled();
    expect(mapServiceMock.mapService.getProjectionCode$).toHaveBeenCalled();
    expect(screen.getByLabelText('Open Streetview'));
  });

});
