import { afterRenderEffect, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SaveButtonComponent } from '../../shared/components/save-button/save-button.component';
import { DatumShiftWarningComponent } from '../datum-shift-warning/datum-shift-warning.component';
import { CrsInfoModel } from '../models/crs-info.model';

export interface ReorderEvent {
  previousIndex: number;
  currentIndex: number;
}

/**
 * Shows the selected coordinate reference systems, and lets the user reorder and remove them and save the selection. A CRS
 * that is used in an application can't be removed, because the application could not be saved or its settings not be shown anymore.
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
    DatumShiftWarningComponent,
  ],
})
export class SelectedCoordinateReferenceSystemsComponent {
  public coordinateReferenceSystems = input.required<CrsInfoModel[]>();
  /** Where each CRS is used in the applications, by CRS code. Nothing can be removed while this is not known (null). */
  public crsUsage = input<Map<string, string[]> | null>(null);
  /** Whether the selection differs from the saved selection. */
  public changed = input(false);
  public saving = input(false);

  public remove = output<number>();
  public reorder = output<ReorderEvent>();
  public save = output<void>();

  // The save button does not support signals, so it gets an observable to show a loading indicator while saving
  public saving$ = toObservable(this.saving);

  private static MAX_USAGES_IN_LABEL = 5;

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

  public canRemove(code: string): boolean {
    const crsUsage = this.crsUsage();
    return crsUsage !== null && !crsUsage.has(code);
  }

  public removeAt(index: number, code: string) {
    // The disabled button is interactive to show the tooltip, so it still gets clicks
    if (this.canRemove(code)) {
      this.remove.emit(index);
    }
  }

  public getRemoveLabel(code: string): string {
    const crsUsage = this.crsUsage();
    if (crsUsage === null) {
      return $localize `:@@admin-core.coordinate-reference-systems.remove-applications-not-loaded:${code} cannot be removed until the applications are loaded`;
    }
    const usages = crsUsage.get(code);
    if (usages) {
      const max = SelectedCoordinateReferenceSystemsComponent.MAX_USAGES_IN_LABEL;
      const labels = usages.slice(0, max).join(', ') + (usages.length > max ? ', …' : '');
      return $localize `:@@admin-core.coordinate-reference-systems.remove-in-use:${code} cannot be removed because it is used by: ${labels}`;
    }
    return $localize `:@@admin-core.coordinate-reference-systems.remove:Remove ${code} from the selection`;
  }

  public drop(event: CdkDragDrop<CrsInfoModel[]>) {
    if (event.previousIndex !== event.currentIndex) {
      this.reorder.emit({ previousIndex: event.previousIndex, currentIndex: event.currentIndex });
    }
  }
}
