// Shared Vitest setup file. A workspace's own `test-setup.ts` imports its app polyfills and then this file.
// zone.js itself is loaded by the unit-test builder, from the "polyfills" option of the app in angular.json.
// Plain JS because the Angular unit-test builder does not compile TypeScript from node_modules.
import 'zone.js/testing';
import '@testing-library/jest-dom/vitest';
import { TextEncoder, TextDecoder } from 'util';
import { vi, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MockStore } from '@ngrx/store/testing';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';

globalThis.TextEncoder = TextEncoder;
globalThis.TextDecoder = TextDecoder;

window.ResizeObserver =
  window.ResizeObserver ||
  vi.fn(class {
    disconnect = vi.fn();
    observe = vi.fn();
    unobserve = vi.fn();
  });

window.IntersectionObserver =
  window.IntersectionObserver ||
  vi.fn(class {
    disconnect = vi.fn();
    observe = vi.fn();
    unobserve = vi.fn();
  });

window.EventSource = window.EventSource || vi.fn(class {
  close = vi.fn();
});

/** @returns {Storage} */
const createMockStorage = () => {
  /** @type {Record<string, string>} */
  let store = {};
  return {
    get length() {
      return Object.keys(store).length;
    },
    key(index) {
      return Object.keys(store)[index] ?? null;
    },
    getItem(key) {
      return store[key] ?? null;
    },
    setItem(key, value) {
      store[key] = value;
    },
    removeItem(key) {
      delete store[key];
    },
    clear() {
      store = {};
    },
  };
};

Object.defineProperty(window, 'localStorage', { value: createMockStorage() });
Object.defineProperty(window, 'sessionStorage', { value: createMockStorage() });

Element.prototype.scrollTo = Element.prototype.scrollTo || (() => {});
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});

// Registers a fake MatIconRegistry for every test so `<mat-icon svgIcon="...">` never tries to
// fetch a real SVG over HttpClient (which logs a "Error retrieving icon" console error for any
// icon name that isn't registered in the test). Runs before each test's own `TestBed.configureTestingModule`
// call (e.g. via `render(...)` from @testing-library/angular), which merges its `imports` into this
// one - so specs no longer need to import `MatIconTestingModule` themselves, though doing so is
// still harmless.
beforeEach(() => {
  TestBed.configureTestingModule({
    imports: [MatIconTestingModule],
    providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
  });
});

// Tests share one module graph per worker (`isolate: false`), so fake timers left on by a spec would leak into the next file.
// `MockStore.overrideSelector` mutates the module-level selector itself (`setResult`), and stores created
// with `createMockStore` are never reset. Track every overridden selector and reset it after each test.
const overriddenSelectors = new Set();
const originalOverrideSelector = MockStore.prototype.overrideSelector;
MockStore.prototype.overrideSelector = function (...args) {
  const selector = originalOverrideSelector.apply(this, args);
  overriddenSelectors.add(selector);
  return selector;
};

afterEach(() => {
  vi.useRealTimers();
  // Undo vi.spyOn on shared objects (e.g. static helpers) so stubs do not leak into later spec files.
  vi.restoreAllMocks();
  overriddenSelectors.forEach(selector => {
    selector.release();
    selector.clearResult();
  });
  overriddenSelectors.clear();
});
