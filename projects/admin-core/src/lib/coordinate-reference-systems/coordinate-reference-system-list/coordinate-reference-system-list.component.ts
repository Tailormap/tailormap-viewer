import { Component, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { catchError, debounceTime, distinctUntilChanged, map, Observable, of, startWith, switchMap } from 'rxjs';
import { ErrorMessageComponent } from '@tailormap-viewer/shared';
import { SelectedCoordinateReferenceSystemsComponent } from '../selected-coordinate-reference-systems/selected-coordinate-reference-systems.component';
import { CoordinateReferenceSystemService } from '../services/coordinate-reference-system.service';
import {
  CoordinateReferenceSystemModel, CoordinateReferenceSystemPageModel, CoordinateReferenceSystemQueryModel, CoordinateReferenceSystemType,
} from '../models/coordinate-reference-system.model';

type CoordinateReferenceSystemResult =
  | { status: 'loading' }
  | { status: 'loaded'; page: CoordinateReferenceSystemPageModel }
  | { status: 'error'; message: string };

@Component({
  selector: 'tm-admin-coordinate-reference-system-list',
  templateUrl: './coordinate-reference-system-list.component.html',
  styleUrls: ['./coordinate-reference-system-list.component.css'],
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
    MatPaginatorModule,
    MatProgressBarModule,
    ErrorMessageComponent,
    SelectedCoordinateReferenceSystemsComponent,
  ],
})
export class CoordinateReferenceSystemListComponent {
  public static FILTER_DEBOUNCE_TIME = 300;
  public readonly displayedColumns = [ 'code', 'name', 'type', 'unit', 'areaOfUse' ];
  public readonly pageSizeOptions = [ 25, 50, 100 ];
  public readonly typeLabels: Record<CoordinateReferenceSystemType, string> = {
    projected: $localize`:@@admin-core.coordinate-reference-systems.type-projected:Projected`,
    geographic: $localize`:@@admin-core.coordinate-reference-systems.type-geographic:Geographic`,
  };
  public filterControl = new FormControl('', { nonNullable: true });
  public typeControl = new FormControl<CoordinateReferenceSystemType | null>(null);
  public pageSize = signal(25);
  private selectedCoordinateReferenceSystems = viewChild(SelectedCoordinateReferenceSystemsComponent);
  /** Codes of the selected CRSes, to show which rows are already selected. */
  public selectedCodes = computed(() => this.selectedCoordinateReferenceSystems()?.selectedCodes() ?? new Set<string>());
  private coordinateReferenceSystemService = inject(CoordinateReferenceSystemService);
  private filter = toSignal(this.filterControl.valueChanges.pipe(
    debounceTime(CoordinateReferenceSystemListComponent.FILTER_DEBOUNCE_TIME),
    map(value => value.trim()),
    distinctUntilChanged(),
  ), { initialValue: '' });
  private type = toSignal(this.typeControl.valueChanges, { initialValue: null });
  /** Starts at the first page again when the filter, type or page size changes. */
  public pageIndex = linkedSignal({
    source: () => ({ filter: this.filter(), type: this.type(), size: this.pageSize() }),
    computation: () => 0,
  });

  private query = computed<CoordinateReferenceSystemQueryModel>(() => ({
    filter: this.filter(),
    type: this.type(),
    page: this.pageIndex(),
    size: this.pageSize(),
  }));

  private result = toSignal(toObservable(this.query).pipe(
    switchMap(query => this.load$(query)),
  ), { initialValue: { status: 'loading' } as CoordinateReferenceSystemResult });
  public loading = computed(() => this.result().status === 'loading');

  public errorMessage = computed(() => {
    const result = this.result();
    return result.status === 'error' ? result.message : null;
  });

  /** The last loaded page, kept while the next page loads so the table doesn't flicker. */
  private lastPage = linkedSignal<CoordinateReferenceSystemResult, CoordinateReferenceSystemPageModel | null>({
    source: this.result,
    computation: (result, previous) => {
      if (result.status === 'loaded') {
        return result.page;
      }
      return result.status === 'loading' ? previous?.value ?? null : null;
    },
  });

  public coordinateReferenceSystems = computed(() => this.lastPage()?.items ?? []);

  public total = computed(() => this.lastPage()?.total ?? 0);

  private static getErrorMessage(error: unknown): string {
    const message = $localize`:@@admin-core.coordinate-reference-systems.error-loading:Error while loading coordinate reference systems`;
    if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') {
      // For instance, the server returns 503 with a message while the catalogue is still being built after startup
      return `${message}: ${error.error.message}`;
    }
    return message;
  }

  public getTypeLabel(type: string): string {
    return this.typeLabels[type as CoordinateReferenceSystemType] ?? type;
  }

  /** Adds the CRS of a clicked (or activated with the keyboard) row to the bottom of the selected CRSes. */
  public addToSelection(crs: CoordinateReferenceSystemModel, event?: Event) {
    event?.preventDefault();
    this.selectedCoordinateReferenceSystems()?.add(crs);
  }

  public onPageChange(event: PageEvent) {
    if (event.pageSize !== this.pageSize()) {
      this.pageSize.set(event.pageSize);
      return;
    }
    this.pageIndex.set(event.pageIndex);
  }

  private load$(query: CoordinateReferenceSystemQueryModel): Observable<CoordinateReferenceSystemResult> {
    return this.coordinateReferenceSystemService.getCoordinateReferenceSystems$(query).pipe(
      map((page): CoordinateReferenceSystemResult => ({ status: 'loaded', page })),
      catchError((error: unknown) => of<CoordinateReferenceSystemResult>({
        status: 'error',
        message: CoordinateReferenceSystemListComponent.getErrorMessage(error),
      })),
      startWith<CoordinateReferenceSystemResult>({ status: 'loading' }),
    );
  }
}
