import { describe, test, expect } from 'vitest';
import { render } from '@testing-library/angular';
import { DrawingStyleIconComponent } from './drawing-style-icon.component';
import { DrawingFeatureStyleModel, DrawingFeatureTypeEnum } from '../../../map';

const getSvgFromImage = (container: Element) => {
  const img = container.querySelector('img');
  expect(img).not.toBeNull();
  const src = img?.getAttribute('src') || '';
  expect(src.startsWith('data:image/svg+xml,')).toBe(true);
  return decodeURIComponent(src.substring('data:image/svg+xml,'.length));
};

describe('DrawingStyleIconComponent', () => {

  test('renders the style as a data URL image', async () => {
    const { container } = await render(DrawingStyleIconComponent, {
      inputs: { type: DrawingFeatureTypeEnum.POLYGON, featureStyle: { strokeColor: '#ff0000' } },
    });
    const svg = getSvgFromImage(container);
    expect(svg).toContain('<svg');
    expect(svg).toContain('<path');
    expect(svg).toContain('stroke: rgb(255, 0, 0)');
    expect(container.querySelector('svg')).toBeNull();
  });

  test('does not put style values into the DOM as markup', async () => {
    const maliciousStyle = { fillColor: '"><img src=x onerror="alert(1)">' } as unknown as DrawingFeatureStyleModel;
    const { container } = await render(DrawingStyleIconComponent, {
      inputs: { type: DrawingFeatureTypeEnum.CIRCLE, featureStyle: maliciousStyle },
    });
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('[onerror]')).toBeNull();
  });

  test('renders nothing without a style', async () => {
    const { container } = await render(DrawingStyleIconComponent, {
      inputs: { type: DrawingFeatureTypeEnum.LINE, featureStyle: null },
    });
    expect(container.querySelector('img')).toBeNull();
  });

});
