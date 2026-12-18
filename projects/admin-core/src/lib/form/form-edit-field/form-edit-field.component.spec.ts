import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideEnvironmentInitializer } from '@angular/core';
import { provideMockStore } from '@ngrx/store/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { getFeatureType } from '@tailormap-admin/admin-api';
import { AttributeType, FormFieldControlTypeEnum } from '@tailormap-viewer/api';
import { FormEditFieldComponent } from './form-edit-field.component';
import { selectDraftFormSelectedField } from '../state/form.selectors';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { registerFeatureTypeSections } from '../../catalog/feature-type-sections/feature-type-sections.registration';

const featureType = getFeatureType({
  writeable: true,
  attributes: [ 'group', 'species' ].map(name => ({ id: name, name, type: AttributeType.STRING })),
  settings: { combinationLists: [{ attributes: [ 'group', 'species' ], rows: [[ 'Birds', 'Sparrow' ]] }] },
});

const setup = async (registerSections: boolean) => {
  const dialog = { open: vi.fn(() => ({ afterClosed: () => of(null) })) };
  await render(FormEditFieldComponent, {
    inputs: { featureType },
    providers: [
      provideMockStore({
        selectors: [{
          selector: selectDraftFormSelectedField,
          value: { name: 'species', label: 'Species', controlType: FormFieldControlTypeEnum.SELECT },
        }],
      }),
      { provide: MatDialog, useValue: dialog },
      { provide: AdminSnackbarService, useValue: { showMessage: vi.fn() } },
      ...(registerSections ? [provideEnvironmentInitializer(registerFeatureTypeSections)] : []),
    ],
  });
  return { dialog };
};

describe('FormEditFieldComponent', () => {

  test('opens the feature type settings with the combination lists section expanded', async () => {
    const { dialog } = await setup(true);
    expect(await screen.findByText(/Options from combination list \(group, species\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show combination lists' }));
    expect(dialog.open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      data: { featureType, expandedSection: 'combinationLists' },
    }));
  });

  test('has no link when no combination lists section is registered', async () => {
    await setup(false);
    expect(await screen.findByText(/Options from combination list/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show combination lists' })).not.toBeInTheDocument();
  });

});
