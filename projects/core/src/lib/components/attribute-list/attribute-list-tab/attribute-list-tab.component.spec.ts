import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/angular';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { AttributeListTabComponent } from './attribute-list-tab.component';
import { selectAttributeListTab, selectSelectedTab } from '../state/attribute-list.selectors';
import { createDummyAttributeListTab } from '../state/mocks/attribute-list-state-test-data';
import { AttributeListManagerService } from '../services/attribute-list-manager.service';
import { AttributeListDataService } from '../services/attribute-list-data.service';
import { AttributeListCapabilitiesModel, DEFAULT_ATTRIBUTE_LIST_CAPABILITIES } from '../models/attribute-list-capabilities.model';
import { attributeListStateKey, initialAttributeListState } from '../state/attribute-list.state';

const sourceCapabilities: AttributeListCapabilitiesModel = {
  sortableAttributes: ['name'],
  filterableAttributes: [],
  caseInsensitiveFilter: false,
  jumpToPage: false,
  uniqueValues: false,
};

const setup = async () => {
  const tab = createDummyAttributeListTab({ tabSourceId: 'test-source', layerId: 'layer-1', initialDataLoaded: true });
  const getCapabilities$ = vi.fn((_tabSourceId: string, layerId: string) => {
    return of(layerId === 'layer-1' ? sourceCapabilities : DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
  });
  const { container, fixture } = await render(AttributeListTabComponent, {
    inputs: { id: tab.id },
    providers: [
      provideMockStore({
        initialState: { [attributeListStateKey]: { ...initialAttributeListState, tabs: [tab] } },
        selectors: [
          { selector: selectSelectedTab, value: tab },
          { selector: selectAttributeListTab(tab.id), value: tab },
        ],
      }),
      { provide: AttributeListManagerService, useValue: { getCapabilities$ } },
      { provide: AttributeListDataService, useValue: { loadData: vi.fn() } },
    ],
    configureTestBed: tb => tb.overrideComponent(AttributeListTabComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } }),
  });
  // With NO_ERRORS_SCHEMA the inputs of the (not rendered) child components are set as properties on their elements
  const getCapabilitiesOf = (selector: string) => {
    return (container.querySelector(selector) as unknown as { capabilities: AttributeListCapabilitiesModel }).capabilities;
  };
  return { getCapabilities$, getCapabilitiesOf, fixture, tab };
};

describe('AttributeListTabComponent', () => {

  it('passes the capabilities of the source for the selected tab to the toolbar and the content', async () => {
    const { getCapabilities$, getCapabilitiesOf } = await setup();
    expect(getCapabilities$).toHaveBeenCalledTimes(1);
    expect(getCapabilities$).toHaveBeenCalledWith('test-source', 'layer-1');
    expect(getCapabilitiesOf('tm-attribute-list-tab-toolbar')).toEqual(sourceCapabilities);
    expect(getCapabilitiesOf('tm-attribute-list-content')).toEqual(sourceCapabilities);
  });

  it('gets the capabilities again when a load error appears or clears', async () => {
    const { getCapabilities$, tab } = await setup();
    const store = TestBed.inject(MockStore);
    store.overrideSelector(selectSelectedTab, { ...tab, loadingError: 'Failed' });
    store.refreshState();
    expect(getCapabilities$).toHaveBeenCalledTimes(2);
    store.overrideSelector(selectSelectedTab, { ...tab, loadingData: true });
    store.refreshState();
    expect(getCapabilities$).toHaveBeenCalledTimes(3);
    store.overrideSelector(selectSelectedTab, { ...tab, loadingData: false });
    store.refreshState();
    expect(getCapabilities$).toHaveBeenCalledTimes(3);
  });

  it('gets the capabilities again when another layer is selected, not while loading without errors', async () => {
    const { getCapabilities$, getCapabilitiesOf, fixture, tab } = await setup();
    const store = TestBed.inject(MockStore);
    store.overrideSelector(selectSelectedTab, { ...tab, loadingData: true });
    store.refreshState();
    expect(getCapabilities$).toHaveBeenCalledTimes(1);
    store.overrideSelector(selectSelectedTab, { ...tab, loadingData: false });
    store.refreshState();
    expect(getCapabilities$).toHaveBeenCalledTimes(1);
    store.overrideSelector(selectSelectedTab, { ...tab, id: '2', layerId: 'layer-2' });
    store.refreshState();
    fixture.detectChanges();
    expect(getCapabilities$).toHaveBeenCalledTimes(2);
    expect(getCapabilitiesOf('tm-attribute-list-tab-toolbar')).toEqual(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
    expect(getCapabilitiesOf('tm-attribute-list-content')).toEqual(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
  });

});
