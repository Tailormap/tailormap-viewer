import { BehaviorSubject, combineLatest, Observable, of, switchMap, take } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  DataSourceApiServiceModel, DataSourceLayerModel, DataSourceModel, DEFAULT_DATA_SOURCE_ID, ManagedDataSourceLayerModel,
} from '../models/data-source.model';
import { Service } from '@angular/core';
import { GetFeaturesParams, GetLayerDetailsParams } from '../models';
import { FeaturesResponseModel, LayerDetailsModel } from '@tailormap-viewer/api';

type DataLoaderAction = keyof DataSourceApiServiceModel;
type DataLoaderParams<K extends DataLoaderAction> = Parameters<DataSourceApiServiceModel[K]>[0];
type DataLoaderResult<K extends DataLoaderAction> =
  DataSourceApiServiceModel[K] extends (params: DataLoaderParams<K>) => Observable<infer R> ? R : never;

@Service()
export class DataSourceManagerService {

  private sources$ = new BehaviorSubject<DataSourceModel[]>([]);

  /**
   * Copies of the layers provided by the sources, keyed on the provided object, so an unchanged layer keeps
   * the same object (identity) across emissions and the copies are garbage collected with the source layers.
   */
  private managedLayers = new WeakMap<DataSourceLayerModel, ManagedDataSourceLayerModel>();

  protected sourcesWithLayer$: Observable<Array<{ source: DataSourceModel; layers: ManagedDataSourceLayerModel[] }>> = this.sources$.asObservable().pipe(
    switchMap(sources => {
      if (sources.length === 0) {
        return of([]);
      }
      return combineLatest(sources.map(source => source.availableLayers$.pipe(map(layers => ({
        source,
        layers: layers.map(layer => this.toManagedLayer(source, layer)),
      })))));
    }),
  );

  public filterableLayers$: Observable<ManagedDataSourceLayerModel[]> = this.getLayers$(l => l.filterable);
  public layersWithAttributes$: Observable<ManagedDataSourceLayerModel[]> = this.getLayers$(l => l.hasAttributes);
  public featureInfoLayers$: Observable<ManagedDataSourceLayerModel[]> = this.getLayers$(l => !!l.featureInfo);

  public addSource(source: DataSourceModel): void {
    this.sources$.next([
      ...this.sources$.getValue(),
      source,
    ]);
  }

  public getFeatures$(params: GetFeaturesParams): Observable<FeaturesResponseModel> {
    return this.executeDataLoaderAction(
      params.layerId,
      'getFeatures$',
      params,
      { features: [], columnMetadata: [], total: null, page: null, pageSize: null, template: null },
    );
  }

  public getDescribeLayer$(params: GetLayerDetailsParams): Observable<LayerDetailsModel | null> {
    return this.executeDataLoaderAction(params.layerId, 'getLayerDetails$', params, null);
  }

  public getLayers$(layerFilter: (layer: ManagedDataSourceLayerModel) => boolean): Observable<ManagedDataSourceLayerModel[]> {
    return this.sourcesWithLayer$.pipe(
      map(sourcesWithLayers => sourcesWithLayers.map(s => s.layers.filter(l => layerFilter(l))).flat()),
    );
  }

  private toManagedLayer(source: DataSourceModel, layer: DataSourceLayerModel): ManagedDataSourceLayerModel {
    let managedLayer = this.managedLayers.get(layer);
    if (!managedLayer) {
      managedLayer = { ...layer, isDefaultSource: source.id === DEFAULT_DATA_SOURCE_ID };
      this.managedLayers.set(layer, managedLayer);
    }
    return managedLayer;
  }

  private executeDataLoaderAction<K extends DataLoaderAction, E = DataLoaderResult<K>>(
    layerId: string,
    dataLoaderAction: K,
    params: DataLoaderParams<K>,
    emptyValue: DataLoaderResult<K> | E,
  ): Observable<DataLoaderResult<K> | E> {
    return this.sourcesWithLayer$
      .pipe(
        take(1),
        switchMap(sourcesWithLayers => {
          const source = sourcesWithLayers.find(s => s.layers.some(l => l.id === layerId));
          if (!source) {
            return of(emptyValue);
          }
          const action = source.source.dataLoader[dataLoaderAction] as
            (actionParams: DataLoaderParams<K>) => Observable<DataLoaderResult<K>>;
          return action.call(source.source.dataLoader, params);
        }),
      );
  }

}
