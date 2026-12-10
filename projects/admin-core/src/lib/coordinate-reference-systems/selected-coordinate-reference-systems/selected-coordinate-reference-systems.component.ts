import { afterRenderEffect, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SaveButtonComponent } from '../../shared/components/save-button/save-button.component';
import { CoordinateReferenceSystemModel } from '../models/coordinate-reference-system.model';

export interface ReorderEvent {
  previousIndex: number;
  currentIndex: number;
}

/**
 * Shows the selected coordinate reference systems, and lets the user reorder and remove them and save the selection.
 */
@Component({
  selector: 'tm-admin-selected-coordinate-reference-systems',
  templateUrl: './selected-coordinate-reference-systems.component.html',
  styleUrls: ['./selected-coordinate-reference-systems.component.css'],
  imports: [
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    SaveButtonComponent,
  ],
})
export class SelectedCoordinateReferenceSystemsComponent {
  public coordinateReferenceSystems = input.required<CoordinateReferenceSystemModel[]>();
  /** Whether the selection differs from the saved selection. */
  public changed = input(false);
  public saving = input(false);

  public remove = output<number>();
  public reorder = output<ReorderEvent>();
  public save = output<void>();

  // The save button does not support signals, so it gets an observable to show a loading indicator while saving
  public saving$ = toObservable(this.saving);

  private selectedList = viewChild<ElementRef<HTMLElement>>('selectedList');
  private previousCodes: string[] = [];

  constructor() {
    // Show a CRS that was added to the bottom, the list scrolls when it has many items
    afterRenderEffect(() => {
      const codes = this.coordinateReferenceSystems().map(crs => crs.code);
      const added = codes.length === this.previousCodes.length + 1 && this.previousCodes.every((code, idx) => code === codes[idx]);
      this.previousCodes = codes;
      const list = this.selectedList()?.nativeElement;
      if (added && list) {
        list.scrollTop = list.scrollHeight;
      }
    });
  }

  public getRemoveLabel(code: string): string {
    return $localize `:@@admin-core.coordinate-reference-systems.remove:Remove ${code} from the selection`;
  }

  public drop(event: CdkDragDrop<CoordinateReferenceSystemModel[]>) {
    if (event.previousIndex !== event.currentIndex) {
      this.reorder.emit({ previousIndex: event.previousIndex, currentIndex: event.currentIndex });
    }
  }
}
