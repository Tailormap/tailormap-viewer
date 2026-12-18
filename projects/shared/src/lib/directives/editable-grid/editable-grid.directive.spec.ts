import { describe, test, expect, vi } from 'vitest';
import { Component, signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { EditableGridDirective } from './editable-grid.directive';
import { GridCellInputDirective } from './grid-cell-input.directive';

@Component({
  imports: [ EditableGridDirective, GridCellInputDirective ],
  template: `
    <table tmEditableGrid (addRow)="addRow()">
      <tr><th>Name</th><th>Value</th><th>Enabled</th></tr>
      @for (row of rows(); track $index; let i = $index) {
        <tr>
          <td>{{ row.name }}</td>
          <td><input tmGridCellInput [attr.aria-label]="'value ' + i" [value]="row.value" (change)="changed($event)" /></td>
          <td><input type="checkbox" [attr.aria-label]="'enabled ' + i" /></td>
        </tr>
      }
    </table>`,
})
class TestGridComponent {
  public rows = signal([{ name: 'a', value: 'one' }, { name: 'b', value: 'two' }]);
  public changes: string[] = [];
  public addRow() {
    this.rows.update(rows => [ ...rows, { name: 'new', value: '' }]);
  }
  public changed($event: Event) {
    this.changes.push(($event.target as HTMLInputElement).value);
  }
}

const setup = async () => {
  const { fixture } = await render(TestGridComponent);
  const value = (i: number) => screen.getByRole<HTMLInputElement>('textbox', { name: `value ${i}` });
  return { component: fixture.componentInstance, value };
};

describe('EditableGridDirective', () => {

  test('sets the grid role', async () => {
    await setup();
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  test('arrow keys move between cells, also to cells without a control, but not to the header', async () => {
    const { value } = await setup();
    value(0).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(value(1)).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('checkbox', { name: 'enabled 1' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByText('b')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    // Not to the header row
    expect(screen.getByText('a')).toHaveFocus();
  });

  test('typing replaces the value, Enter stores it and moves down', async () => {
    const { component, value } = await setup();
    value(0).focus();
    await userEvent.keyboard('xy{Enter}');
    expect(value(0)).toHaveValue('xy');
    expect(component.changes).toContain('xy');
    expect(value(1)).toHaveFocus();
    expect(value(0)).toHaveAttribute('readonly');
  });

  test('F2 edits the value, arrow keys then stay in the input', async () => {
    const { value } = await setup();
    value(0).focus();
    await userEvent.keyboard('{F2}{ArrowLeft}x');
    expect(value(0)).toHaveFocus();
    expect(value(0)).toHaveValue('onxe');
  });

  test('Escape restores the value from before editing', async () => {
    const { component, value } = await setup();
    value(0).focus();
    await userEvent.keyboard('xy{Escape}');
    expect(value(0)).toHaveValue('one');
    expect(value(0)).toHaveAttribute('readonly');
    value(1).focus();
    expect(component.changes).not.toContain('xy');
  });

  test('Delete clears the value', async () => {
    const { component, value } = await setup();
    value(1).focus();
    await userEvent.keyboard('{Delete}');
    expect(value(1)).toHaveValue('');
    expect(component.changes).toEqual(['']);
  });

  test('Enter in the last row adds a row and moves to its first cell with a control', async () => {
    const { component, value } = await setup();
    const addRow = vi.spyOn(component, 'addRow');
    value(1).focus();
    await userEvent.keyboard('{Enter}{Enter}');
    expect(addRow).toHaveBeenCalled();
    await vi.waitFor(() => expect(value(2)).toHaveFocus());
  });

});
