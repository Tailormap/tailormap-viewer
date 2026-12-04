import { describe, test, expect, vi, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DialogService } from './dialog.service';
import { ViewerLayoutService } from '../../../services/viewer-layout/viewer-layout.service';
import { VIEWER_ROOT_ELEMENT } from '../../../viewer-instance/viewer-root-element.token';

const setOffset = (el: HTMLElement, left: number, width: number) => {
  Object.defineProperty(el, 'offsetLeft', { configurable: true, value: left });
  Object.defineProperty(el, 'offsetWidth', { configurable: true, value: width });
};

describe('DialogService', () => {
  let root: HTMLElement;
  let service: DialogService;

  beforeEach(() => {
    root = document.createElement('div');
    root.style.setProperty('--body-margin', '16px');
    root.innerHTML = `
      <div class="map-controls-left"></div>
      <div class="map-controls-right"><tm-background-layer-toggle></tm-background-layer-toggle></div>`;
    // Viewport of 1000px: left controls 16-216, toggle controls 600-984
    setOffset(root.querySelector<HTMLElement>('.map-controls-left')!, 16, 200);
    setOffset(root.querySelector<HTMLElement>('.map-controls-right')!, 600, 384);
    TestBed.configureTestingModule({
      providers: [
        { provide: VIEWER_ROOT_ELEMENT, useValue: root },
        { provide: ViewerLayoutService, useValue: { setLeftPadding: vi.fn(), setRightPadding: vi.fn() } },
      ],
    });
    service = TestBed.inject(DialogService);
  });

  test('keeps toggle labels when there is room', () => {
    service.registerDialog(300, 0);
    expect(root.classList.contains('hide-toggle-labels')).toBe(false);
  });

  test('hides toggle labels when a left dialog pushes the controls into the toggle', () => {
    service.registerDialog(400, 0);
    expect(root.classList.contains('hide-toggle-labels')).toBe(true);
  });

  test('hides toggle labels when a right dialog pushes the toggle into the controls', () => {
    const id = service.registerDialog(0, 400);
    expect(root.classList.contains('hide-toggle-labels')).toBe(true);
    service.unregisterDialog(id);
    expect(root.classList.contains('hide-toggle-labels')).toBe(false);
  });
});
