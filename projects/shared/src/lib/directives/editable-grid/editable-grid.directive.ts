import { afterNextRender, Directive, ElementRef, inject, Injector, output } from '@angular/core';

const ROW_SELECTOR = 'tr, [role="row"]';
const FOCUSABLE_SELECTOR = 'input:not([disabled]), button:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Header rows are left out of the navigation: a header row in a `<thead>`, or with only header cells (a mat-table header row). */
const isHeaderRow = (row: Element) =>
  row.closest('thead') !== null || Array.from(row.children).every(cell => cell.tagName === 'TH' || cell.getAttribute('role') === 'columnheader');

/** Whether the target is a text input in editing mode, where the arrow keys move the cursor in the text. */
const isEditingText = (target: EventTarget | null) =>
  (target instanceof HTMLInputElement && !target.readOnly && ![ 'checkbox', 'radio', 'button' ].includes(target.type))
  || target instanceof HTMLTextAreaElement;

/**
 * Keyboard navigation like a spreadsheet for a table: a native `<table>` or a `mat-table`. The table keeps its own data and cells; this
 * directive only moves the focus.
 *
 * The arrow keys move to the cell above, below, left or right, Home and End to the first and last cell of the row. Header rows are skipped. A cell is focused through
 * its first focusable control (a text input, a checkbox, a button), or the cell itself when it has none, such as a read-only or disabled
 * cell. Keys a control handles itself (`preventDefault()`, as a `mat-select` does) and keys in a text input that is being edited are left
 * alone.
 *
 * Text inputs get the selected and editing modes of a spreadsheet with {@link GridCellInputDirective}.
 */
@Directive({
  selector: '[tmEditableGrid]',
  host: {
    'class': 'tm-editable-grid',
    // eslint-disable-next-line @typescript-eslint/naming-convention
    '(keydown)': 'onKeydown($event)',
  },
})
export class EditableGridDirective {
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);

  /**
   * Emitted when Enter stores a value in the last row. Add a row to the data: the grid then moves to its first cell, like Enter in the
   * other rows moves down.
   */
  public addRow = output<void>();

  constructor() {
    // Not as a host attribute: a mat-table sets its role to 'table' unless the template sets one, and its cells take the role 'gridcell'
    // instead of 'cell' when they are created, so this must be set before that
    this.elementRef.nativeElement.setAttribute('role', 'grid');
  }

  public onKeydown($event: KeyboardEvent) {
    if ($event.defaultPrevented || $event.ctrlKey || $event.metaKey || $event.altKey || isEditingText($event.target)) {
      return;
    }
    const position = this.getPosition($event.target as Element);
    if (!position) {
      return;
    }
    const { row, column } = position;
    switch ($event.key) {
      case 'ArrowUp': this.focusCell(row - 1, column); break;
      case 'ArrowDown': this.focusCell(row + 1, column); break;
      case 'ArrowLeft': this.focusCell(row, column - 1); break;
      case 'ArrowRight': this.focusCell(row, column + 1); break;
      case 'Home': this.focusCell(row, 0); break;
      case 'End': this.focusCell(row, this.getRows()[row].children.length - 1); break;
      default: return;
    }
    $event.preventDefault();
  }

  /**
   * Moves down in the same column, or in the last row emits {@link addRow} and moves to the first cell of the added row that has a control,
   * skipping cells such as a row number.
   */
  public moveDown(element: Element) {
    const position = this.getPosition(element);
    if (!position) {
      return;
    }
    const nextRow = position.row + 1;
    if (nextRow === this.getRows().length) {
      this.addRow.emit();
      afterNextRender(() => this.focusFirstControl(nextRow), { injector: this.injector });
      return;
    }
    this.focusCell(nextRow, position.column);
  }

  private getRows(): HTMLElement[] {
    return Array.from(this.elementRef.nativeElement.querySelectorAll<HTMLElement>(ROW_SELECTOR)).filter(row => !isHeaderRow(row));
  }

  private getPosition(element: Element): { row: number; column: number } | null {
    const rowElement = element.closest(ROW_SELECTOR);
    const row = this.getRows().findIndex(r => r === rowElement);
    if (!rowElement || row === -1) {
      return null;
    }
    const column = Array.from(rowElement.children).findIndex(cell => cell.contains(element));
    return { row, column };
  }

  private focusFirstControl(row: number) {
    const cells = Array.from(this.getRows()[row]?.children ?? []);
    const column = cells.findIndex(cell => cell.querySelector(FOCUSABLE_SELECTOR));
    this.focusCell(row, Math.max(column, 0));
  }

  private focusCell(row: number, column: number) {
    const cell = this.getRows()[row]?.children[column] as HTMLElement | undefined;
    if (!cell) {
      return;
    }
    const control = cell.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    if (control) {
      control.focus();
      return;
    }
    cell.tabIndex = -1;
    cell.focus();
  }
}

