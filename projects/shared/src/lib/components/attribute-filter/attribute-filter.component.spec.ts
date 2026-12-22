import { describe, test, expect, vi } from 'vitest';
import { AttributeFilterComponent } from './attribute-filter.component';
import { render, screen } from '@testing-library/angular';
import { AttributeType } from '@tailormap-viewer/api';
import userEvent from '@testing-library/user-event';
import { FilterConditionEnum } from '@tailormap-viewer/api';
import { MatSelectModule } from '@angular/material/select';
import { MatNativeDateModule } from '@angular/material/core';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { ReactiveFormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { of } from 'rxjs';

describe('AttributeFilterComponent', () => {

  test('should create a filter', async () => {
    const filterChangedFn = vi.fn(() => {});
    await render(AttributeFilterComponent, {
      imports: [ ReactiveFormsModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatNativeDateModule, MatCheckboxModule ],
      inputs: {
        filter: {},
        attributeType: AttributeType.STRING,
      },
      on: { filterChanged: filterChangedFn },
    });
    await userEvent.click(screen.getByLabelText('Select condition'));
    await userEvent.click(await screen.findByText('Contains'));
    await userEvent.type(screen.getByRole('textbox'), 'test');
    await vi.waitFor(() => {
      expect(filterChangedFn).toHaveBeenCalledWith({
        condition: FilterConditionEnum.STRING_LIKE_KEY,
        value: ['test'],
        caseSensitive: false,
        invertCondition: false,
      });
    });
  });

  test('only offers case-sensitive matching when case-insensitive matching is not supported', async () => {
    const filterChangedFn = vi.fn(() => {});
    await render(AttributeFilterComponent, {
      imports: [ ReactiveFormsModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatNativeDateModule, MatCheckboxModule ],
      inputs: {
        filter: { caseSensitive: false },
        attributeType: AttributeType.STRING,
        caseInsensitiveSupported: false,
      },
      on: { filterChanged: filterChangedFn },
    });
    const checkbox = screen.getByRole('checkbox', { name: 'Case sensitive' });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    expect(checkbox).toHaveAccessibleDescription('This layer\'s feature service only supports case-sensitive matching.');
    await userEvent.click(screen.getByLabelText('Select condition'));
    await userEvent.click(await screen.findByText('Contains'));
    await userEvent.type(screen.getByRole('textbox'), 'test');
    await vi.waitFor(() => {
      expect(filterChangedFn).toHaveBeenCalledWith({
        condition: FilterConditionEnum.STRING_LIKE_KEY,
        value: ['test'],
        caseSensitive: true,
        invertCondition: false,
      });
    });
  });

  test('lets the user choose case sensitivity when case-insensitive matching is supported', async () => {
    await render(AttributeFilterComponent, {
      imports: [ ReactiveFormsModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatNativeDateModule, MatCheckboxModule ],
      inputs: {
        filter: {},
        attributeType: AttributeType.STRING,
        caseInsensitiveSupported: true,
      },
    });
    const checkbox = screen.getByRole('checkbox', { name: 'Case sensitive' });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toBeEnabled();
    expect(screen.queryByText('This layer\'s feature service only supports case-sensitive matching.')).not.toBeInTheDocument();
  });

  test('should not render case sensitive for unique values', async () => {
    const filterChangedFn = vi.fn(() => {});
    const uniqueValuesLoader$ = of([ 'value1', 'value2' ]);
    await render(AttributeFilterComponent, {
      imports: [ ReactiveFormsModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatNativeDateModule, MatCheckboxModule ],
      inputs: {
        filter: {},
        attributeType: AttributeType.STRING,
        uniqueValues$: uniqueValuesLoader$,
      },
      on: { filterChanged: filterChangedFn },
    });
    await userEvent.click(screen.getByLabelText('Select condition'));
    expect(screen.queryByText('Case sensitive')).toBeInTheDocument();
    await userEvent.click(await screen.findByText('Choose values'));
    expect(await screen.findByText('value1')).toBeInTheDocument();
    expect(screen.queryByText('Case sensitive')).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('value1'));
    await userEvent.click(screen.getByText('value2'));
    await vi.waitFor(() => {
      expect(filterChangedFn).toHaveBeenCalledWith({
        condition: FilterConditionEnum.UNIQUE_VALUES_KEY,
        value: [ 'value1', 'value2' ],
        caseSensitive: false,
        invertCondition: false,
      });
    });
  });

});
