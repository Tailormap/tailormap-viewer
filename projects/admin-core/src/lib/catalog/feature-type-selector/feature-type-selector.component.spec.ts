import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import { FeatureTypeSelectorComponent } from './feature-type-selector.component';
import { CatalogState, catalogStateKey, initialCatalogState } from '../state/catalog.state';
import { createMockStore } from '@ngrx/store/testing';
import { LoadingStateEnum } from '@tailormap-viewer/shared';
import { Store } from '@ngrx/store';
import { ExtendedFeatureTypeModel } from '../models/extended-feature-type.model';
import { FeatureSourceProtocolEnum, getFeatureSource, getFeatureTypeSummary } from '@tailormap-admin/admin-api';
import { ExtendedFeatureSourceModel } from '../models/extended-feature-source.model';
import userEvent from '@testing-library/user-event';
import { CatalogExtendedTypeEnum } from '../models/catalog-extended.model';

const setup = async (status: LoadingStateEnum, layerName?: string, inputs?: { featureSourceId?: number; featureTypeName?: string }) => {
  const featureTypeModel: ExtendedFeatureTypeModel = {
    ...getFeatureTypeSummary({ name: 'ft_1', title: 'some table' }),
    id: '1_ft_1',
    originalId: 'ft_1',
    featureSourceId: '1',
    catalogNodeId: '',
    type: CatalogExtendedTypeEnum.FEATURE_TYPE_TYPE,
    featureSourceProtocol: FeatureSourceProtocolEnum.JDBC,
  };
  const featureSourceModel: ExtendedFeatureSourceModel = {
    ...getFeatureSource({ id: '1', title: 'JDBC source', protocol: FeatureSourceProtocolEnum.JDBC }),
    featureTypesIds: ['ft_1'],
    catalogNodeId: '',
    type: CatalogExtendedTypeEnum.FEATURE_SOURCE_TYPE,
    featureTypeOriginalIds: [],
  };
  const ogcApiFeaturesSourceModel: ExtendedFeatureSourceModel = {
    ...getFeatureSource({ id: '2', title: 'PDOK BestuurlijkeGebieden', protocol: FeatureSourceProtocolEnum.OGC_API_FEATURES }),
    featureTypesIds: [],
    catalogNodeId: '',
    type: CatalogExtendedTypeEnum.FEATURE_SOURCE_TYPE,
    featureTypeOriginalIds: [],
  };
  const catalogState: CatalogState = {
    ...initialCatalogState,
    featureTypes: [featureTypeModel],
    featureSources: [ featureSourceModel, ogcApiFeaturesSourceModel ],
  };
  const store = createMockStore({ initialState: { [catalogStateKey]: catalogState } });
  const dispatch = vi.fn();
  store.dispatch = dispatch;
  const featureTypeSelected = vi.fn();
  const { fixture } = await render(FeatureTypeSelectorComponent, {
    providers: [
      { provide: Store, useValue: store },
    ],
    inputs: { ...inputs, layerName },
    on: { featureTypeSelected: featureTypeSelected },
  });
  return { dispatch, featureTypeSelected, fixture };
};

describe('FeatureTypeSelectorComponent', () => {

  test('should trigger change when selecting source & feature type', async () => {
    const { dispatch, featureTypeSelected } = await setup(LoadingStateEnum.LOADED);
    expect(dispatch).not.toHaveBeenCalled();
    expect(await screen.queryAllByRole('combobox')).toHaveLength(2);
    await userEvent.click((await screen.findAllByRole('combobox'))[0]);
    await userEvent.click(await screen.findByRole('option', { name: 'JDBC source' }));
    await userEvent.click((await screen.findAllByRole('combobox'))[1]);
    await userEvent.click(await screen.findByRole('option', { name: 'some table' }));
    expect(featureTypeSelected).toHaveBeenCalledWith({
      featureSourceId: 1,
      featureTypeName: 'ft_1',
    });
  });

  test('should trigger change when selecting source & having layerName with corresponding feature type', async () => {
    const { featureTypeSelected } = await setup(LoadingStateEnum.LOADED, 'ft_1');
    await userEvent.click((await screen.findAllByRole('combobox'))[0]);
    await userEvent.click(await screen.findByRole('option', { name: 'JDBC source' }));
    expect(featureTypeSelected).toHaveBeenNthCalledWith(1, {
      featureSourceId: 1,
      featureTypeName: undefined,
    });
    expect(featureTypeSelected).toHaveBeenNthCalledWith(2, {
      featureSourceId: 1,
      featureTypeName: 'ft_1',
    });
  });

  test('should show the feature type drop-down for a source that is not an OGC API - Features source', async () => {
    await setup(LoadingStateEnum.LOADED, 'ft_1');
    await userEvent.click((await screen.findAllByRole('combobox'))[0]);
    await userEvent.click(await screen.findByRole('option', { name: 'JDBC source' }));
    expect(await screen.findAllByRole('combobox')).toHaveLength(2);
    expect(screen.queryByRole('textbox', { name: 'Collection id' })).not.toBeInTheDocument();
  });

  test('should show a collection id field for an OGC API - Features source, filled in with the layer name', async () => {
    const { featureTypeSelected } = await setup(LoadingStateEnum.LOADED, 'Gemeentegebied');
    await userEvent.click((await screen.findAllByRole('combobox'))[0]);
    await userEvent.click(await screen.findByRole('option', { name: 'PDOK BestuurlijkeGebieden' }));
    const collectionIdField = await screen.findByRole('textbox', { name: 'Collection id' });
    expect(collectionIdField).toHaveValue('Gemeentegebied');
    expect(collectionIdField).toHaveAttribute('placeholder', 'Gemeentegebied');
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(featureTypeSelected).toHaveBeenLastCalledWith({
      featureSourceId: 2,
      featureTypeName: 'Gemeentegebied',
      featureTypeId: undefined,
    });
  });

  test('should store the entered collection id, and no name when the field is empty', async () => {
    const { featureTypeSelected } = await setup(LoadingStateEnum.LOADED, 'Gemeentegebied');
    await userEvent.click((await screen.findAllByRole('combobox'))[0]);
    await userEvent.click(await screen.findByRole('option', { name: 'PDOK BestuurlijkeGebieden' }));
    const collectionIdField = await screen.findByRole('textbox', { name: 'Collection id' });
    await userEvent.clear(collectionIdField);
    expect(featureTypeSelected).toHaveBeenLastCalledWith({
      featureSourceId: 2,
      featureTypeName: undefined,
      featureTypeId: undefined,
    });
    await userEvent.type(collectionIdField, 'gemeentegebied');
    expect(featureTypeSelected).toHaveBeenLastCalledWith({
      featureSourceId: 2,
      featureTypeName: 'gemeentegebied',
      featureTypeId: undefined,
    });
  });

  test('should show the stored collection id', async () => {
    const { featureTypeSelected } = await setup(LoadingStateEnum.LOADED, 'Gemeentegebied', { featureSourceId: 2, featureTypeName: 'gemeentegebied' });
    expect(await screen.findByRole('textbox', { name: 'Collection id' })).toHaveValue('gemeentegebied');
    expect(featureTypeSelected).not.toHaveBeenCalled();
  });

  test('should show the stored collection id when it is the layer name', async () => {
    const { featureTypeSelected } = await setup(LoadingStateEnum.LOADED, 'Gemeentegebied', { featureSourceId: 2, featureTypeName: 'Gemeentegebied' });
    expect(await screen.findByRole('textbox', { name: 'Collection id' })).toHaveValue('Gemeentegebied');
    expect(featureTypeSelected).not.toHaveBeenCalled();
  });

  test('should show an empty collection id field with the layer name as placeholder when no name is stored', async () => {
    const { featureTypeSelected } = await setup(LoadingStateEnum.LOADED, 'Gemeentegebied', { featureSourceId: 2 });
    const collectionIdField = await screen.findByRole('textbox', { name: 'Collection id' });
    expect(collectionIdField).toHaveValue('');
    expect(collectionIdField).toHaveAttribute('placeholder', 'Gemeentegebied');
    expect(featureTypeSelected).not.toHaveBeenCalled();
  });

  test('should keep what the admin types when the parent passes the emitted collection id back', async () => {
    const { featureTypeSelected, fixture } = await setup(LoadingStateEnum.LOADED, 'gemeentegebied');
    featureTypeSelected.mockImplementation((value: { featureSourceId?: number; featureTypeName?: string }) => {
      fixture.componentRef.setInput('featureSourceId', value.featureSourceId);
      fixture.componentRef.setInput('featureTypeName', value.featureTypeName);
    });
    await userEvent.click((await screen.findAllByRole('combobox'))[0]);
    await userEvent.click(await screen.findByRole('option', { name: 'PDOK BestuurlijkeGebieden' }));
    const collectionIdField = await screen.findByRole('textbox', { name: 'Collection id' });
    expect(collectionIdField).toHaveValue('gemeentegebied');
    await userEvent.clear(collectionIdField);
    expect(collectionIdField).toHaveValue('');
    await userEvent.type(collectionIdField, 'a b ');
    expect(collectionIdField).toHaveValue('a b ');
    expect(featureTypeSelected).toHaveBeenLastCalledWith({ featureSourceId: 2, featureTypeName: 'a b', featureTypeId: undefined });
  });

});
