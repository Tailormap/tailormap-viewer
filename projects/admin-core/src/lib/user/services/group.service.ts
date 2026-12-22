import { DestroyRef, Injectable, inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, Observable, of, switchMap, take, tap } from 'rxjs';
import {
  ApiResponseHelper, GroupModel, TailormapAdminApiV1Service,
} from '@tailormap-admin/admin-api';
import { AdminSnackbarService } from '../../shared/services/admin-snackbar.service';
import { DebounceHelper, LoadingStateEnum } from '@tailormap-viewer/shared';
import { selectGroups, selectGroupsLoadStatus } from '../state/user.selectors';
import { addGroup, deleteGroup, loadGroupsFailed, loadGroupsStart, loadGroupsSuccess, updateGroup } from '../state/user.actions';
import { Store } from '@ngrx/store';
import { AdminSseService, EventType } from '../../shared/services/admin-sse.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';


@Injectable({
  providedIn: 'root',
})
export class GroupService {
  private adminApiService = inject(TailormapAdminApiV1Service);
  private store$ = inject(Store);
  private adminSnackbarService = inject(AdminSnackbarService);
  private sseService = inject(AdminSseService);
  private destroyRef = inject(DestroyRef);


  private selectedGroup: BehaviorSubject<string | null> = new BehaviorSubject<string | null>(null);
  public selectedGroup$: Observable<string | null> = this.selectedGroup.asObservable();

  public listenForGroupChanges() {
    this.sseService.listenForEvents$<GroupModel>('Group')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(event => {
        if (event.eventType === EventType.ENTITY_CREATED && event.details.object) {
          this.updateGroupState(event.details.object.name, 'add', event.details.object);
        }
        if (event.eventType === EventType.ENTITY_UPDATED && event.details.object) {
          this.updateGroupState(event.details.object.name, 'update', event.details.object);
        }
        if (event.eventType === EventType.ENTITY_DELETED) {
          this.updateGroupState(event.details.id, 'remove');
        }
      });
  }

  public getGroups$(): Observable<GroupModel[]> {
    return this.store$.select(selectGroupsLoadStatus)
      .pipe(
        tap(loadStatus => {
          if (loadStatus === LoadingStateEnum.INITIAL) {
            this.loadGroups();
          }
        }),
        filter(loadStatus => loadStatus === LoadingStateEnum.LOADED),
        switchMap(() => this.store$.select(selectGroups)),
      );
  }

  public loadGroups(): void {
    this.store$.select(selectGroupsLoadStatus)
      .pipe(take(1))
      .subscribe(loadStatus => {
        if (loadStatus === LoadingStateEnum.LOADED || loadStatus === LoadingStateEnum.LOADING) {
          return;
        }
        this.store$.dispatch(loadGroupsStart());
        this.adminApiService.getGroups$()
          .pipe(
            catchError(() => of({ error: $localize `:@@admin-core.groups.error-loading-groups:Error while loading list of groups` })),
          )
          .subscribe(response => {
            if (ApiResponseHelper.isErrorResponse(response)) {
              this.store$.dispatch(loadGroupsFailed({ error: response.error }));
              return;
            }
            this.store$.dispatch(loadGroupsSuccess({ groups: response }));
          });
      });
  }

  public getGroupByName$(name: string): Observable<GroupModel | null> {
    return this.adminApiService.getGroup$(name)
      .pipe(catchError(() => {
        this.adminSnackbarService.showMessage($localize `:@@admin-core.groups.error-loading-group:Error while loading group ${name}`);
        return of(null);
      }));
  }

  public selectGroup(selectedName: string | null) {
    this.selectedGroup.next(selectedName);
  }

  public addOrUpdateGroup$(add: boolean, group: GroupModel) {
    if (add) {
      return this.adminApiService.createGroup$({ group })
        .pipe(
          catchError((response) => {
            this.adminSnackbarService.showMessage($localize `:@@admin-core.groups.error-creating-group:Error while creating group ${group.name}. ${response.error?.message}`);
            return of(null);
          }),
          tap(createdGroup => {
            if (createdGroup) {
              this.updateGroupState(createdGroup.name, 'add', createdGroup);
            }
          }),
        );
    }
    return this.adminApiService.updateGroup$({ name: group.name, group })
      .pipe(
        catchError((response) => {
          this.adminSnackbarService.showMessage($localize `:@@admin-core.groups.error-updating-group:Error while updating group ${group.name}. ${response.error?.message}`);
          return of(null);
        }),
        tap(updatedGroup => {
          if (updatedGroup) {
            this.updateGroupState(updatedGroup.name, 'update', updatedGroup);
          }
        }),
      );
  }

  public deleteGroup$(groupName: string) {
    return this.adminApiService.deleteGroup$(groupName)
      .pipe(
        catchError((response) => {
          this.adminSnackbarService.showMessage($localize `:@@admin-core.groups.error-deleting-group:Error while deleting group ${groupName}. ${response.error?.message}`);
          return of(null);
        }),
        tap(response => {
          if (response) {
            this.updateGroupState(groupName, 'remove');
            if (this.selectedGroup.value === groupName) {
              this.selectedGroup.next(null);
            }
          }
        }),
      );
  }

  private updateGroupState(
    name: string,
    type: 'add' | 'update' | 'remove',
    group?: GroupModel | null,
  ) {
    // Add a small timeout to prevent most duplicate updates to prevent many state updates
    // For data integrity, it should not matter if we update the state twice
    DebounceHelper.debounce(`group-${type}-${name}`, () => {
      if (type === 'add' && group) {
        this.store$.dispatch(addGroup({ group }));
      }
      if (type === 'update' && group) {
        this.store$.dispatch(updateGroup({ group }));
      }
      if (type === 'remove') {
        this.store$.dispatch(deleteGroup({ groupName: name }));
      }
    }, 50);
  }

}
