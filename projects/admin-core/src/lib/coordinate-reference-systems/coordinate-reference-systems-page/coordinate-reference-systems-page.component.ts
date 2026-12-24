import { Component, computed, DestroyRef, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { moveItemInArray } from '@angular/cdk/drag-drop';
import { ConfigModel } from '@tailormap-admin/admin-api';
import { AdminProjectionsHelper } from '../../application/helpers/admin-projections-helper';
import { ApplicationService } from '../../application/services/application.service';
import { ConfigService } from '../../config/services/config.service';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { CrsInfoModel } from '../models/crs-info.model';
import {
  ReorderEvent, SelectedCoordinateReferenceSystemsComponent,
} from '../selected-coordinate-reference-systems/selected-coordinate-reference-systems.component';
import { CoordinateReferenceSystemListComponent } from '../coordinate-reference-system-list/coordinate-reference-system-list.component';

/**
 * Page to select the coordinate reference systems for this Tailormap instance from the list of all known CRSes. The
 * selection is stored as the JSON value of the configuration with key ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY.
 */
@Component({
  selector: 'tm-admin-coordinate-reference-systems-page',
  templateUrl: './coordinate-reference-systems-page.component.html',
  styleUrls: ['./coordinate-reference-systems-page.component.css'],
  imports: [
    SelectedCoordinateReferenceSystemsComponent,
    CoordinateReferenceSystemListComponent,
  ],
})
export class CoordinateReferenceSystemsPageComponent {
  private configService = inject(ConfigService);
  private applicationService = inject(ApplicationService);
  private adminSnackbarService = inject(AdminSnackbarService);
  private destroyRef = inject(DestroyRef);

  private config = toSignal(this.configService.getConfig$(ConfigService.COORDINATE_REFERENCE_SYSTEM_CONFIG_KEY), { initialValue: null });

  private savedCoordinateReferenceSystems = computed<CrsInfoModel[]>(() => {
    const jsonValue = this.config()?.jsonValue;
    return Array.isArray(jsonValue) ? jsonValue as CrsInfoModel[] : [];
  });

  /** The selection as edited by the user, reset to the saved selection when the configuration (re)loads or is saved. */
  public coordinateReferenceSystems = linkedSignal(() => [...this.savedCoordinateReferenceSystems()]);

  public saving = signal(false);

  private applications = toSignal(this.applicationService.getApplications$(), { initialValue: null });

  /** Where each CRS is used in the applications, by CRS code. Null when the applications are not loaded. */
  public crsUsage = computed<Map<string, string[]> | null>(() => {
    const applications = this.applications();
    return applications === null ? null : AdminProjectionsHelper.getCrsUsage(applications);
  });

  public selectedCodes = computed(() => new Set(this.coordinateReferenceSystems().map(crs => crs.code)));

  public changed = computed(() => {
    const saved = this.savedCoordinateReferenceSystems().map(crs => crs.code);
    const current = this.coordinateReferenceSystems().map(crs => crs.code);
    return saved.length !== current.length || saved.some((code, idx) => code !== current[idx]);
  });

  constructor() {
    // Also retries when loading the applications failed before
    this.applicationService.loadApplications();
  }

  /** Adds a CRS to the bottom of the selection, unless it is already selected. */
  public add(crs: CrsInfoModel) {
    if (this.selectedCodes().has(crs.code)) {
      return;
    }
    this.coordinateReferenceSystems.update(list => [ ...list, crs ]);
  }

  public remove(index: number) {
    this.coordinateReferenceSystems.update(list => list.filter((_crs, idx) => idx !== index));
  }

  public reorder(event: ReorderEvent) {
    const updated = [...this.coordinateReferenceSystems()];
    moveItemInArray(updated, event.previousIndex, event.currentIndex);
    this.coordinateReferenceSystems.set(updated);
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
      .subscribe(savedConfig => {
        this.saving.set(false);
        // The config service shows a message when saving failed, keep the changes of the user then
        if (savedConfig) {
          this.adminSnackbarService.showMessage();
        }
      });
  }
}
