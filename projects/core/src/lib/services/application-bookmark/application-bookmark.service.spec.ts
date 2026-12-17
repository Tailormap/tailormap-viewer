import { describe, test, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { provideMockStore } from '@ngrx/store/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { TAILORMAP_CROSS_ORIGIN_API_SERVICE } from '@tailormap-viewer/api';
import { ApplicationBookmarkService } from './application-bookmark.service';
import { ApplicationBookmarkFragments } from './application-bookmark-fragments';
import { BookmarkService } from '../bookmark/bookmark.service';
import { ReadableVisibilityBookmarkHandlerService } from './bookmark-fragment-handlers/readable-visibility-bookmark-handler.service';
import { FeatureSelectionBookmarkService } from './feature-selection-bookmark.service';
import { MobileLayoutService } from '../viewer-layout/mobile-layout.service';
import { getMapServiceMock } from '../../test-helpers/map-service.mock';
import { getFullInitialAppState } from '../../test-helpers/full-app-state.mock';
import { ViewerActiveService } from '../viewer-active.service';

const setup = () => {
  const navigate = vi.fn();
  const fragment$ = new BehaviorSubject<string | null>('@1,2,3');
  TestBed.configureTestingModule({
    providers: [
      provideMockStore({ initialState: getFullInitialAppState() }),
      getMapServiceMock(null, 'EPSG:4326', { setCenterAndZoom: vi.fn() }).provider,
      { provide: ActivatedRoute, useValue: { fragment: fragment$ } },
      { provide: Router, useValue: { navigate } },
      { provide: ReadableVisibilityBookmarkHandlerService, useValue: { updateBookmarkOnMapChanges: vi.fn(), updateMapOnBookmarkChanges: vi.fn() } },
      { provide: FeatureSelectionBookmarkService, useValue: {} },
      { provide: MobileLayoutService, useValue: { setMobileLayoutBookmark: vi.fn() } },
      { provide: TAILORMAP_CROSS_ORIGIN_API_SERVICE, useValue: { getFeatureSelectionMessage$: () => new Subject() } },
    ],
  });
  const viewerActiveService = TestBed.inject(ViewerActiveService);
  viewerActiveService.setActive(false);
  const service = TestBed.inject(ApplicationBookmarkService);
  const bookmarkService = TestBed.inject(BookmarkService);
  const setBookmark = vi.spyOn(bookmarkService, 'setBookmark');
  return { viewerActiveService, bookmarkService, setBookmark, navigate, fragment$ };
};

describe('ApplicationBookmarkService', () => {

  test('reads the fragment and updates the URL while the viewer is active', () => {
    const { viewerActiveService, bookmarkService, setBookmark, navigate } = setup();
    viewerActiveService.setActive(true);
    expect(setBookmark).toHaveBeenCalledWith('@1,2,3');
    bookmarkService.updateFragment(ApplicationBookmarkFragments.MOBILE_LAYOUT_BOOKMARK_DESCRIPTOR, '1');
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ fragment: expect.stringContaining('1') }));
  });

  test('does not read the fragment or update the URL after the viewer is left', () => {
    const { viewerActiveService, bookmarkService, setBookmark, navigate, fragment$ } = setup();
    viewerActiveService.setActive(true);
    viewerActiveService.setActive(false);
    setBookmark.mockClear();
    navigate.mockClear();
    fragment$.next(null);
    bookmarkService.updateFragment(ApplicationBookmarkFragments.MOBILE_LAYOUT_BOOKMARK_DESCRIPTOR, '1');
    expect(setBookmark).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  test('reads the current fragment again when the viewer is shown again', () => {
    const { viewerActiveService, setBookmark, fragment$ } = setup();
    viewerActiveService.setActive(true);
    viewerActiveService.setActive(false);
    fragment$.next('@4,5,6');
    setBookmark.mockClear();
    viewerActiveService.setActive(true);
    expect(setBookmark).toHaveBeenCalledWith('@4,5,6');
  });

});
