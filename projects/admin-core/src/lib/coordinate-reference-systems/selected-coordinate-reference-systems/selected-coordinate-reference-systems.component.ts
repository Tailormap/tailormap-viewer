import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector, linkedSignal, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConfigModel } from '@tailormap-admin/admin-api';
import { ConfigService } from '../../config/services/config.service';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { SaveButtonComponent } from '../../shared/components/save-button/save-button.component';
import { CoordinateReferenceSystemModel } from '../models/coordinate-reference-system.model';

/**
 * Shows the coordinate reference systems selected for this Tailormap instance, stored as the JSON value of the
 * configuration with key ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY, and lets the user change and save
 * their order.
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
  private configService = inject(ConfigService);
  private adminSnackbarService = inject(AdminSnackbarService);
  private destroyRef = inject(DestroyRef);
  private injector = inject(Injector);

  private selectedList = viewChild<ElementRef<HTMLElement>>('selectedList');

  private config = toSignal(this.configService.getConfig$(ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY), { initialValue: null });

  private savedCoordinateReferenceSystems = computed<CoordinateReferenceSystemModel[]>(() => {
    const jsonValue = this.config()?.jsonValue;
    return Array.isArray(jsonValue) ? jsonValue as CoordinateReferenceSystemModel[] : [];
  });

  /** The list as edited by the user, reset to the saved list when the configuration (re)loads or is saved. */
  public coordinateReferenceSystems = linkedSignal(() => [...this.savedCoordinateReferenceSystems()]);

  public saving = signal(false);
  // The saving$ observable is used to bind to the save button, so it can show a loading indicator while saving, the button does not support signals directly.
  public saving$ = toObservable(this.saving);

  public selectedCodes = computed(() => new Set(this.coordinateReferenceSystems().map(crs => crs.code)));

  public changed = computed(() => {
    const saved = this.savedCoordinateReferenceSystems().map(crs => crs.code);
    const current = this.coordinateReferenceSystems().map(crs => crs.code);
    return saved.length !== current.length || saved.some((code, idx) => code !== current[idx]);
  });

  public getMoveUpLabel(code: string): string {
    return $localize `:@@admin-core.coordinate-reference-systems.move-up:Move ${code} up`;
  }

  public getMoveDownLabel(code: string): string {
    return $localize `:@@admin-core.coordinate-reference-systems.move-down:Move ${code} down`;
  }

  public getRemoveLabel(code: string): string {
    return $localize `:@@admin-core.coordinate-reference-systems.remove:Remove ${code} from the selection`;
  }

  public drop(event: CdkDragDrop<CoordinateReferenceSystemModel[]>) {
    this.move(event.previousIndex, event.currentIndex);
  }

  public moveUp(index: number) {
    this.move(index, index - 1);
  }

  public moveDown(index: number) {
    this.move(index, index + 1);
  }

  /**
   * Adds a CRS to the bottom of the edited list, unless it is already selected; the change is stored when the list is
   * saved. Returns whether the CRS was added.
   */
  public add(crs: CoordinateReferenceSystemModel): boolean {
    if (this.selectedCodes().has(crs.code)) {
      return false;
    }
    this.coordinateReferenceSystems.update(list => [ ...list, crs ]);
    // Show the added CRS, the list scrolls when it has many items
    afterNextRender(() => {
      const list = this.selectedList()?.nativeElement;
      if (list) {
        list.scrollTop = list.scrollHeight;
      }
    }, { injector: this.injector });
    return true;
  }

  /** Removes a CRS from the edited list; the change is stored when the list is saved. */
  public remove(index: number) {
    this.coordinateReferenceSystems.update(list => list.filter((_crs, idx) => idx !== index));
  }

  public save() {
    if (this.saving()) {
      return;
    }
    const config: ConfigModel = {
      // Keep value and availableForViewer of an existing configuration, the viewer needs the list for a new one
      availableForViewer: true,
      value: null,
      ...this.config(),
      key: ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY,
      jsonValue: [...this.coordinateReferenceSystems()],
    };
    this.saving.set(true);
    this.configService.saveConfig$(config)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.saving.set(false);
        this.adminSnackbarService.showMessage();
      });
  }

  private move(fromIndex: number, toIndex: number) {
    const list = this.coordinateReferenceSystems();
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= list.length) {
      return;
    }
    const updated = [...list];
    moveItemInArray(updated, fromIndex, toIndex);
    this.coordinateReferenceSystems.set(updated);
  }
}
