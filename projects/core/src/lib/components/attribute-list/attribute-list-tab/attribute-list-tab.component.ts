import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { selectAttributeListTab, selectSelectedTab } from '../state/attribute-list.selectors';
import { distinctUntilChanged, map, of, switchMap, take } from 'rxjs';
import { AttributeListDataService } from '../services/attribute-list-data.service';
import { AttributeListTabToolbarComponent } from '../attribute-list-tab-toolbar/attribute-list-tab-toolbar.component';
import { AttributeListContentComponent } from '../attribute-list-content/attribute-list-content.component';
import { AttributeListManagerService } from '../services/attribute-list-manager.service';
import { DEFAULT_ATTRIBUTE_LIST_CAPABILITIES } from '../models/attribute-list-capabilities.model';

@Component({
    selector: 'tm-attribute-list-tab',
    templateUrl: './attribute-list-tab.component.html',
    styleUrls: ['./attribute-list-tab.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ AttributeListTabToolbarComponent, AttributeListContentComponent ],
})
export class AttributeListTabComponent {
  private store$ = inject(Store);
  private attributeListDataService = inject(AttributeListDataService);
  private attributeListManagerService = inject(AttributeListManagerService);

  /**
   * What the source of the selected tab supports. Retrieved here, as both the toolbar and the content (table and filter dialog) need
   * it. Retrieved again when a load error appears or clears: a source may give no capabilities while its metadata fails to load,
   * and the error clears when the data is loaded again.
   */
  public capabilities = toSignal(
    this.store$.select(selectSelectedTab).pipe(
      map(tab => tab?.layerId ? { tabSourceId: tab.tabSourceId, layerId: tab.layerId, loadingFailed: !!tab.loadingError } : null),
      distinctUntilChanged((a, b) => a?.tabSourceId === b?.tabSourceId && a?.layerId === b?.layerId && a?.loadingFailed === b?.loadingFailed),
      switchMap(tab => tab
        ? this.attributeListManagerService.getCapabilities$(tab.tabSourceId, tab.layerId)
        : of(DEFAULT_ATTRIBUTE_LIST_CAPABILITIES)),
    ),
    { initialValue: DEFAULT_ATTRIBUTE_LIST_CAPABILITIES },
  );

  @Input()
  public set id (id: string | undefined) {
    if (id && this._id !== id) {
      this._id = id;
      this.loadDataIfNeeded(id);
    }
  }

  public get id(): string {
    return this._id;
  }

  private _id = '';

  private loadDataIfNeeded(id: string) {
    this.store$.select(selectAttributeListTab(id))
      .pipe(take(1))
      .subscribe(tab => {
        if (!tab || !tab.layerId || tab.initialDataLoaded) {
          return;
        }
        this.attributeListDataService.loadData(id);
      });
  }

}
