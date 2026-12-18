import { Directive, ElementRef, inject } from '@angular/core';
import { EditableGridDirective } from './editable-grid.directive';

/**
 * A text input in a {@link EditableGridDirective} cell, with the two modes of a spreadsheet cell:
 * - selected (the input is read-only): typing replaces the value and starts editing, Enter, F2 or a double-click starts editing the value,
 *   Delete or Backspace clears it, the arrow keys move to another cell;
 * - editing: the arrow keys move the cursor in the text, Enter stores the value and moves down, Escape restores the value it had before
 *   editing.
 *
 * Works with `[formControlName]`, `[formControl]` and a `(change)` handler. Changes made by the keys above dispatch the `input` and `change`
 * events a user edit would. Enter dispatches `change`, and the browser may dispatch another one when the input loses focus, so a `(change)`
 * handler must allow an unchanged value.
 */
@Directive({
  selector: 'input[tmGridCellInput]',
  host: {
    'class': 'tm-grid-cell-input',
    'readonly': '',
    // eslint-disable-next-line @typescript-eslint/naming-convention
    '(keydown)': 'onKeydown($event)',
    // eslint-disable-next-line @typescript-eslint/naming-convention
    '(dblclick)': 'startEditing()',
    // eslint-disable-next-line @typescript-eslint/naming-convention
    '(blur)': 'stopEditing()',
  },
})
export class GridCellInputDirective {
  private input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private grid = inject(EditableGridDirective);

  private valueBeforeEditing = '';

  public onKeydown($event: KeyboardEvent) {
    if (!this.input.readOnly) {
      if ($event.key === 'Enter') {
        $event.preventDefault();
        this.stopEditing();
        if (this.input.value !== this.valueBeforeEditing) {
          this.dispatch('change');
        }
        this.grid.moveDown(this.input);
      } else if ($event.key === 'Escape') {
        // Also keeps a dialog around the grid open
        $event.preventDefault();
        $event.stopPropagation();
        if (this.input.value !== this.valueBeforeEditing) {
          this.input.value = this.valueBeforeEditing;
          this.dispatch('input');
        }
        this.stopEditing();
      }
      return;
    }
    switch ($event.key) {
      case 'Enter':
      case 'F2':
        this.startEditing();
        break;
      case 'Delete':
      case 'Backspace':
        if (this.input.value !== '') {
          this.input.value = '';
          this.dispatch('input');
          this.dispatch('change');
        }
        break;
      default:
        if ($event.key.length !== 1 || $event.ctrlKey || $event.metaKey || $event.altKey) {
          return;
        }
        this.startEditing();
        this.input.value = $event.key;
        this.dispatch('input');
    }
    $event.preventDefault();
  }

  public startEditing() {
    if (!this.input.readOnly) {
      return;
    }
    this.valueBeforeEditing = this.input.value;
    // Directly instead of with a binding: the next key can come before change detection runs
    this.input.readOnly = false;
    this.input.setSelectionRange(this.input.value.length, this.input.value.length);
  }

  public stopEditing() {
    this.input.readOnly = true;
  }

  private dispatch(type: 'input' | 'change') {
    this.input.dispatchEvent(new Event(type, { bubbles: true }));
  }
}
