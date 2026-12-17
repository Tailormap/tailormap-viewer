import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { AttributeType } from '@tailormap-viewer/api';
import { AttributeListTableComponent } from './attribute-list-table.component';
import { AttributeListColumnModel } from '../models/attribute-list-column.model';
import { AttributeListCapabilitiesModel, DEFAULT_ATTRIBUTE_LIST_CAPABILITIES } from '../models/attribute-list-capabilities.model';

const columns: AttributeListColumnModel[] = [
  { id: 'name', label: 'Name', type: AttributeType.STRING, visible: true },
];

const setup = async (sort: { column: string; direction: string } | null) => {
  const setSort = vi.fn();
  await render(AttributeListTableComponent, {
    inputs: { columns, rows: [], sort },
    on: { setSort },
  });
  return { setSort };
};

describe('AttributeListTableComponent', () => {

  test('clicking the sort button sorts ascending once', async () => {
    const { setSort } = await setup(null);
    await userEvent.click(screen.getByRole('button', { name: 'Sort by Name' }));
    expect(setSort).toHaveBeenCalledTimes(1);
    expect(setSort).toHaveBeenCalledWith({ columnId: 'name', direction: 'asc' });
  });

  test('clicking the header cell sorts ascending', async () => {
    const { setSort } = await setup(null);
    await userEvent.click(screen.getByText('Name'));
    expect(setSort).toHaveBeenCalledTimes(1);
    expect(setSort).toHaveBeenCalledWith({ columnId: 'name', direction: 'asc' });
  });

  test('toggles from ascending to descending', async () => {
    const asc = await setup({ column: 'name', direction: 'asc' });
    await userEvent.click(screen.getByRole('button', { name: 'Sort by Name' }));
    expect(asc.setSort).toHaveBeenCalledWith({ columnId: 'name', direction: 'desc' });
  });

  test('toggles from descending to none', async () => {
    const desc = await setup({ column: 'name', direction: 'desc' });
    await userEvent.click(screen.getByRole('button', { name: 'Sort by Name' }));
    expect(desc.setSort).toHaveBeenCalledWith({ columnId: 'name', direction: '' });
  });

  describe('with capabilities from the source', () => {

    const twoColumns: AttributeListColumnModel[] = [
      { id: 'name', label: 'Name', type: AttributeType.STRING, visible: true },
      { id: 'remarks', label: 'Remarks', type: AttributeType.STRING, visible: true },
    ];

    const setupWithCapabilities = async (capabilities: AttributeListCapabilitiesModel) => {
      const setSort = vi.fn();
      await render(AttributeListTableComponent, {
        inputs: { columns: twoColumns, rows: [], sort: null, capabilities },
        on: { setSort },
      });
      return { setSort };
    };

    test('shows sort and filter buttons for every column without attribute lists', async () => {
      await setupWithCapabilities(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES);
      expect(screen.getByRole('button', { name: 'Sort by Name' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sort by Remarks' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Filter on Name' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Filter on Remarks' })).toBeInTheDocument();
    });

    test('only shows sort and filter buttons for the listed columns', async () => {
      const { setSort } = await setupWithCapabilities({
        ...DEFAULT_ATTRIBUTE_LIST_CAPABILITIES,
        sortableAttributes: ['name'],
        filterableAttributes: ['remarks'],
      });
      expect(screen.getByRole('button', { name: 'Sort by Name' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Sort by Remarks' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Filter on Name' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Filter on Remarks' })).toBeInTheDocument();
      // Clicking the header of a column that can't be sorted doesn't sort
      await userEvent.click(screen.getByText('Remarks'));
      expect(setSort).not.toHaveBeenCalled();
    });

    test('shows no sort and filter buttons for empty attribute lists', async () => {
      await setupWithCapabilities({
        ...DEFAULT_ATTRIBUTE_LIST_CAPABILITIES,
        sortableAttributes: [],
        filterableAttributes: [],
      });
      expect(screen.queryByRole('button', { name: /^Sort by/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Filter on/ })).not.toBeInTheDocument();
    });

  });

});
