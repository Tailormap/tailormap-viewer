import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AttributeType, GeometryType } from '@tailormap-viewer/api';
import { AttributeDescriptorModel, FeatureTypeSettingsModel } from '@tailormap-admin/admin-api';
import { FeatureTypeAttributesComponent } from './feature-type-attributes.component';

const attributes: AttributeDescriptorModel[] = [
  { id: '1', name: 'id', type: AttributeType.INTEGER },
  { id: '2', name: 'soort', type: AttributeType.STRING },
  { id: '3', name: 'datum', type: AttributeType.DATE },
];

const setup = async (editableAttributes: string[]) => {
  const attributeEditableChanged = vi.fn();
  const aliasesChanged = vi.fn();
  const featureTypeSettings: FeatureTypeSettingsModel = { editableAttributes };
  const { rerender } = await render(FeatureTypeAttributesComponent, {
    inputs: { attributes, primaryKeyAttributeName: 'id', featureTypeSettings, writable: true, showFullSettings: true },
    on: { attributeEditableChanged, aliasesChanged },
  });
  // The first row of checkboxes is the header: "enabled" and "editable"
  const editableHeaderCheckbox = screen.getAllByRole('checkbox')[1];
  return { attributeEditableChanged, aliasesChanged, editableHeaderCheckbox, rerender };
};

describe('FeatureTypeAttributesComponent', () => {

  test('checking all attributes as editable leaves out the primary key', async () => {
    const { attributeEditableChanged, editableHeaderCheckbox } = await setup([]);
    await userEvent.click(editableHeaderCheckbox);
    expect(attributeEditableChanged).toHaveBeenCalledWith([
      { attribute: 'soort', checked: true },
      { attribute: 'datum', checked: true },
    ]);
  });

  test('all attributes except the primary key editable shows as all checked', async () => {
    const { editableHeaderCheckbox } = await setup([ 'soort', 'datum' ]);
    expect(editableHeaderCheckbox).toBeChecked();
    expect(editableHeaderCheckbox).not.toBePartiallyChecked();
  });

  test('unchecking all attributes as editable includes the primary key', async () => {
    const { attributeEditableChanged, editableHeaderCheckbox } = await setup([ 'id', 'soort', 'datum' ]);
    await userEvent.click(editableHeaderCheckbox);
    expect(attributeEditableChanged).toHaveBeenCalledWith([
      { attribute: 'id', checked: false },
      { attribute: 'soort', checked: false },
      { attribute: 'datum', checked: false },
    ]);
  });

  test('aliases are edited like a spreadsheet', async () => {
    const { aliasesChanged } = await setup([]);
    expect(screen.getByRole('grid')).toBeInTheDocument();
    expect(screen.getAllByRole('gridcell').length).toBeGreaterThan(0);
    const aliasInputs = screen.getAllByRole('textbox');
    aliasInputs[0].focus();
    await userEvent.keyboard('Id{Enter}Soort{Escape}{ArrowDown}Datum{Enter}');
    expect(aliasesChanged).toHaveBeenLastCalledWith([
      { attribute: 'id', alias: 'Id' },
      { attribute: 'soort', alias: undefined },
      { attribute: 'datum', alias: 'Datum' },
    ]);
    expect(aliasInputs[2]).toHaveFocus();
  });

  test('clears the row selection when the attributes change', async () => {
    const { rerender } = await setup([]);
    const row = () => screen.getByText('soort').closest('mat-row');
    await userEvent.click(screen.getByText('soort'));
    expect(row()).toHaveClass('selected');
    // Another feature type with an attribute with the same name
    await rerender({ inputs: { attributes: [...attributes] }, partialUpdate: true });
    expect(row()).not.toHaveClass('selected');
  });

  describe('geometry type for new features', () => {

    const renderWithGeometry = async (type: AttributeType, writable = true) => {
      const newFeatureGeometryTypeChanged = vi.fn();
      await render(FeatureTypeAttributesComponent, {
        inputs: {
          attributes: [ ...attributes, { id: '4', name: 'geom', type }],
          primaryKeyAttributeName: 'id',
          defaultGeometryAttribute: 'geom',
          featureTypeSettings: { newFeatureGeometryType: GeometryType.POINT },
          writable,
          showFullSettings: true,
        },
        on: { newFeatureGeometryTypeChanged },
      });
      return { newFeatureGeometryTypeChanged };
    };

    test('can be selected for a generic default geometry attribute', async () => {
      const { newFeatureGeometryTypeChanged } = await renderWithGeometry(AttributeType.GEOMETRY);
      const select = screen.getByRole('combobox', { name: 'Geometry type for new features' });
      expect(await within(select).findByText('Point')).toBeInTheDocument();
      await userEvent.click(select);
      await userEvent.click(await screen.findByRole('option', { name: 'Polygon (also rectangle and square)' }));
      expect(newFeatureGeometryTypeChanged).toHaveBeenCalledWith(GeometryType.POLYGON);
      await userEvent.click(select);
      await userEvent.click(await screen.findByRole('option', { name: 'Any (point, line or polygon)' }));
      expect(newFeatureGeometryTypeChanged).toHaveBeenLastCalledWith(null);
    });

    test('marks the default geometry attribute, and explains it when there are more', async () => {
      await render(FeatureTypeAttributesComponent, {
        inputs: {
          attributes: [ ...attributes, { id: '4', name: 'geom', type: AttributeType.POLYGON }, { id: '5', name: 'geom_line', type: AttributeType.LINESTRING }],
          defaultGeometryAttribute: 'geom',
          showFullSettings: true,
        },
      });
      expect(screen.getByText('Default')).toBeInTheDocument();
      expect(screen.getByText(/Tailormap uses one geometry per feature/)).toBeInTheDocument();
    });

    test('is not shown for a typed geometry attribute', async () => {
      await renderWithGeometry(AttributeType.POLYGON);
      expect(screen.queryByRole('combobox', { name: 'Geometry type for new features' })).not.toBeInTheDocument();
    });

    test('is not shown for a read-only feature type', async () => {
      await renderWithGeometry(AttributeType.GEOMETRY, false);
      expect(screen.queryByRole('combobox', { name: 'Geometry type for new features' })).not.toBeInTheDocument();
    });

  });

});
