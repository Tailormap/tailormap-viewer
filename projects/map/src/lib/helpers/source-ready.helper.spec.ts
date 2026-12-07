import { describe, test, expect, vi } from 'vitest';
import { Source } from 'ol/source.js';
import { waitForSourcesReady$ } from './source-ready.helper';

class TestSource extends Source {
  public updateState(state: 'loading' | 'ready' | 'error') {
    this.setState(state);
  }
}

const createSource = (state: 'loading' | 'ready' | 'error') => new TestSource({ state });

describe('waitForSourcesReady$', () => {

  test('emits right away when no source is loading', () => {
    const next = vi.fn();
    const complete = vi.fn();
    waitForSourcesReady$([ createSource('ready'), createSource('error') ], 1000).subscribe({ next, complete });
    expect(next).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  test('emits right away for no sources', () => {
    const next = vi.fn();
    waitForSourcesReady$([], 1000).subscribe(next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  test('emits when all loading sources become ready or error', () => {
    const source1 = createSource('loading');
    const source2 = createSource('loading');
    const next = vi.fn();
    const complete = vi.fn();
    waitForSourcesReady$([ source1, source2, createSource('ready') ], 1000).subscribe({ next, complete });
    expect(next).not.toHaveBeenCalled();
    source1.updateState('ready');
    expect(next).not.toHaveBeenCalled();
    source2.updateState('error');
    expect(next).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  test('emits on timeout when a source keeps loading', () => {
    vi.useFakeTimers();
    const source = createSource('loading');
    const next = vi.fn();
    const complete = vi.fn();
    waitForSourcesReady$([source], 1000).subscribe({ next, complete });
    vi.advanceTimersByTime(999);
    expect(next).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledTimes(1);
    source.updateState('ready');
    expect(next).toHaveBeenCalledTimes(1);
  });

  test('stops listening when unsubscribed', () => {
    vi.useFakeTimers();
    const source = createSource('loading');
    const next = vi.fn();
    const subscription = waitForSourcesReady$([source], 1000).subscribe(next);
    subscription.unsubscribe();
    source.updateState('ready');
    vi.advanceTimersByTime(1000);
    expect(next).not.toHaveBeenCalled();
    expect(source.hasListener('change')).toBe(false);
  });

});
