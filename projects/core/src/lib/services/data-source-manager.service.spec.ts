import { describe, test, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { DataSourceManagerService } from './data-source-manager.service';
import { DataSourceLayerModel, DEFAULT_DATA_SOURCE_ID } from '../models/data-source.model';

const layer: DataSourceLayerModel = { id: 'l1', layerName: 'l1', title: 'L1', filterable: true, hasAttributes: true };
const dataLoader = { getFeatures$: vi.fn(), getLayerDetails$: vi.fn() };

describe('DataSourceManagerService', () => {

  test('sets isDefaultSource and keeps the identity of unchanged layers', async () => {
    const manager = TestBed.inject(DataSourceManagerService);
    const defaultLayers$ = new BehaviorSubject<DataSourceLayerModel[]>([layer]);
    const otherLayer = { ...layer, id: 'other' };
    manager.addSource({ id: DEFAULT_DATA_SOURCE_ID, availableLayers$: defaultLayers$, dataLoader });
    manager.addSource({ id: 'other-source', availableLayers$: new BehaviorSubject([otherLayer]), dataLoader });

    const first = await firstValueFrom(manager.layersWithAttributes$);
    expect(first.map(l => [ l.id, l.isDefaultSource ])).toEqual([[ 'l1', true ], [ 'other', false ]]);

    defaultLayers$.next([layer]);
    const second = await firstValueFrom(manager.layersWithAttributes$);
    expect(second[0]).toBe(first[0]);
    expect(second[1]).toBe(first[1]);
  });

});
