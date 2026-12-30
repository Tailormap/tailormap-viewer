import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideEnvironmentInitializer } from '@angular/core';
import { DeferBlockBehavior } from '@angular/core/testing';
import { FeatureTypeFormComponent } from './feature-type-form.component';
import { of } from 'rxjs';
import {
  FeatureSourceModel, FeatureSourceProtocolEnum, FeatureTypeModel, FeatureTypeSettingsModel, TailormapAdminApiV1Service,
} from '@tailormap-admin/admin-api';
import { FeatureSourceService } from '../services/feature-source.service';
import { createMockStore } from '@ngrx/store/testing';
import { catalogStateKey, initialCatalogState } from '../state/catalog.state';
import { ExtendedFeatureSourceModel } from '../models/extended-feature-source.model';
import { CatalogExtendedTypeEnum } from '../models/catalog-extended.model';
import { Store } from '@ngrx/store';
import { provideHttpClient } from '@angular/common/http';
import { registerFeatureTypeSections } from '../feature-type-sections/feature-type-sections.registration';
import { FeatureTypeSettingsService } from '../feature-type-sections/feature-type-settings.service';

const setup = async (
  wfsUrl?: string,
  settings: FeatureTypeSettingsModel = { attributeSettings: {} },
  expandedSections: string[] = [],
  writeable = false,
) => {
  const featureTypeModel: FeatureTypeModel = {
    attributes: [],
    defaultGeometryAttribute: null,
    primaryKeyAttribute: null,
    settings,
    id: '1_ft_1',
    name: 'ft_1',
    title: 'some table',
    writeable,
  };
  const featureSourceService = {
    updateFeatureSource$: vi.fn(() => of({})),
    updateFeatureType$: vi.fn((_id: string, update: Partial<FeatureTypeModel>) => of({ ...featureTypeModel, ...update })),
  };
  const featureSources: ExtendedFeatureSourceModel[] = wfsUrl ? [{
    id: '1',
    type: CatalogExtendedTypeEnum.FEATURE_SOURCE_TYPE,
    title: 'Some WFS',
    protocol: FeatureSourceProtocolEnum.WFS,
    catalogNodeId: 'node-1',
    featureTypesIds: ['1_ft_1'],
    featureTypeOriginalIds: ['1_ft_1'],
  }] : [];
  const draftFeatureSource: FeatureSourceModel | null = wfsUrl ? {
    id: '1',
    type: 'feature-source',
    title: 'Some WFS',
    protocol: FeatureSourceProtocolEnum.WFS,
    url: wfsUrl,
    featureTypes: [featureTypeModel],
  } : null;
  const mockStore = createMockStore({
    initialState: { [catalogStateKey]: { ...initialCatalogState, featureSources, draftFeatureSource } },
  });
  const { fixture } = await render(FeatureTypeFormComponent, {
    deferBlockBehavior: DeferBlockBehavior.Playthrough,
    imports: [],
    inputs: {
      featureType: featureTypeModel,
      expandedSections,
    },
    providers: [
      { provide: FeatureSourceService, useValue: featureSourceService },
      { provide: Store, useValue: mockStore },
      provideHttpClient(),
      provideEnvironmentInitializer(registerFeatureTypeSections),
      // Used by the attachment attributes section
      { provide: TailormapAdminApiV1Service, useValue: { getServerConfig$: () => of({ multipart: { maxFileSize: 0 } }) } },
    ],
  });
  const settingsService = fixture.debugElement.injector.get(FeatureTypeSettingsService);
  return { featureSourceService, featureTypeModel, settingsService };
};

describe('FeatureTypeFormComponent', () => {

  test('should render', async () => {
    await setup();
    expect(await screen.findByText('Details for feature type some table')).toBeInTheDocument();
  });

  test('should warn for a WFS version other than 2.0.0', async () => {
    await setup('https://example.com/wfs?service=WFS&VERSION=1.1.0');
    expect(await screen.findByText(/Only WFS version 2\.0\.0 is supported/)).toBeInTheDocument();
  });

  test('should not warn for WFS 2.0.0', async () => {
    await setup('https://example.com/wfs?service=WFS&VERSION=2.0.0');
    expect(await screen.findByText(/not editable because editing is only supported for JDBC/)).toBeInTheDocument();
    expect(screen.queryByText(/Only WFS version 2\.0\.0 is supported/)).not.toBeInTheDocument();
  });

  test('should keep the settings it does not change when saving', async () => {
    const combinationLists = [{ attributes: [ 'group', 'species' ], rows: [[ 'Birds', 'Blackbird' ]] }];
    const { featureSourceService, settingsService } = await setup(undefined, { attributeSettings: {}, combinationLists, hideAttributes: ['a'] });
    settingsService.updateSettings({ attributeSettings: { group: { title: 'Group' } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    expect(featureSourceService.updateFeatureType$).toHaveBeenCalledWith('1_ft_1', {
      settings: { attributeSettings: { group: { title: 'Group' } }, combinationLists, hideAttributes: ['a'] },
    });
  });

  test('should disable Save while a section has a validation error', async () => {
    const { settingsService } = await setup();
    settingsService.updateSettings({ hideAttributes: ['a'] });
    settingsService.setValidationErrors('attachmentAttributes', ['Something is invalid']);
    expect(await screen.findByText('Something is invalid')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    settingsService.setValidationErrors('attachmentAttributes', []);
    expect(await screen.findByRole('button', { name: 'Save' })).toBeEnabled();
  });

  test('sections are collapsed except the requested one, with a summary of their contents', async () => {
    await setup(undefined, { hideAttributes: ['a'] }, ['attributes']);
    expect(await screen.findByRole('button', { name: /Feature info template/ })).toHaveAttribute('aria-expanded', 'false');
    const attributes = screen.getByRole('button', { name: /Attributes/ });
    expect(attributes).toHaveAttribute('aria-expanded', 'true');
    expect(attributes).toHaveTextContent('Total: 0, hidden: 1');
  });

  test('shows the sections for editing only for a writeable feature type', async () => {
    await setup();
    expect(await screen.findByRole('button', { name: /Attributes/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Combination lists/ })).not.toBeInTheDocument();
  });

  test('lists the combination lists read-only', async () => {
    const combinationLists = [{ attributes: [ 'group', 'species' ], rows: [[ 'Birds', 'Blackbird' ], [ 'Birds', 'Sparrow' ]] }];
    await setup(undefined, { combinationLists }, ['combinationLists'], true);
    expect(await screen.findByRole('button', { name: /Combination lists/ })).toHaveTextContent('Lists: 1, rows: 2');
    expect(screen.getByText('group, species (2 rows)')).toBeInTheDocument();
  });

  test('expands and collapses all sections', async () => {
    await setup(undefined, {}, [], true);
    const sectionButtons = async () => [ 'Feature info template', 'Attributes', 'Attachment attributes', 'Combination lists' ]
      .map(name => screen.getByRole('button', { name: new RegExp(name) }));
    await userEvent.click(await screen.findByRole('button', { name: 'Expand all sections' }));
    (await sectionButtons()).forEach(button => expect(button).toHaveAttribute('aria-expanded', 'true'));
    await userEvent.click(screen.getByRole('button', { name: 'Collapse all sections' }));
    (await sectionButtons()).forEach(button => expect(button).toHaveAttribute('aria-expanded', 'false'));
  });

  test('the empty row of the attachment attributes is not a validation error', async () => {
    const { settingsService } = await setup(undefined, {}, ['attachmentAttributes'], true);
    expect(await screen.findByRole('button', { name: /Attachment attributes/ })).toHaveAttribute('aria-expanded', 'true');
    settingsService.updateSettings({ hideAttributes: ['a'] });
    expect(await screen.findByRole('button', { name: 'Save' })).toBeEnabled();
    expect(settingsService.validationErrors()).toEqual([]);
  });

  test('saves changes to both the template text and the option to start with collapsed attributes', async () => {
    // The visual editor does not run in jsdom
    vi.spyOn(window.localStorage, 'getItem').mockReturnValue('source');
    const template = { template: 'Some', markupLanguage: 'markdown', templateLanguage: 'simple' };
    const { featureSourceService } = await setup(undefined, { template }, ['template']);
    const editor = await screen.findByRole('textbox');
    await userEvent.type(editor, ' changed');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Collapse the attribute list in feature info by default' }));
    await userEvent.type(editor, ' text');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(featureSourceService.updateFeatureType$).toHaveBeenCalledWith('1_ft_1', {
      settings: { template: { ...template, template: 'Some changed text', attributesCollapsed: true } },
    });
  });

});
