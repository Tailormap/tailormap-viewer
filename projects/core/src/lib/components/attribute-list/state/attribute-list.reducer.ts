import * as AttributeListActions from './attribute-list.actions';
import { Action, createReducer, on } from '@ngrx/store';
import { AttributeListState, initialAttributeListState } from './attribute-list.state';
import { AttributeListStateHelper } from './attribute-list-state.helper';
import { StateHelper } from '@tailormap-viewer/shared';
import { AttributeListColumnModel } from '../models/attribute-list-column.model';

const onSetAttributeListVisibility = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.setAttributeListVisibility>,
): AttributeListState => ({
  ...state,
  visible: typeof payload.visible === 'undefined' ? !state.visible : payload.visible,
  highlightedFeature: undefined,
  data: state.data.map(d => ({ ...d, selectedRowId: undefined })),
});

const onChangeAttributeListTabs = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.changeAttributeListTabs>,
): AttributeListState => {
  const tabs = [...state.tabs].filter(t => payload.closedTabs.indexOf(t.id) === -1);
  const newTabs = payload.newTabs.filter(newTab => !tabs.some(t => t.layerId === newTab.layerId));
  const updatedTabs = tabs.concat(newTabs);
  const data = [...state.data].filter(d => payload.closedTabs.indexOf(d.tabId) === -1);
  const newData = payload.newData
    .filter(featureData => !data.some(f => f.id === featureData.id && f.tabId === featureData.tabId));

  let selectedTabId = state.selectedTabId;
  if (updatedTabs.findIndex(t => t.id === selectedTabId) === -1) {
    selectedTabId = updatedTabs.length > 0 ? updatedTabs[0].id : undefined;
  }
  return {
    ...state,
    tabs: updatedTabs,
    data: data.concat(newData),
    selectedTabId,
    highlightedFeature: state.highlightedFeature && payload.closedTabs.indexOf(state.highlightedFeature.tabId) !== -1
      ? undefined
      : state.highlightedFeature,
  };
};

const onSetSelectedTab = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.setSelectedTab>,
): AttributeListState => {
  const currentSelectedTab = state.selectedTabId;
  return {
    ...state,
    data: typeof currentSelectedTab === 'undefined'
      ? state.data
      : state.data.map(data => {
          return data.tabId === currentSelectedTab
            ? { ...data, selectedRowId: undefined }
            : data;
      }),
    selectedTabId: payload.tabId,
    highlightedFeature: currentSelectedTab === payload.tabId ? state.highlightedFeature : undefined,
  };
};

const onLoadData = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.loadData>,
): AttributeListState => ({
  ...state,
  tabs: AttributeListStateHelper.updateTab(
    state.tabs,
    payload.tabId,
    tab => ({ ...tab, loadingData: true, loadingError: undefined, loadingApiError: undefined }),
  ),
});

/** Keeps the order and visibility of the current columns. A source may only know some columns once features have been loaded. */
const addNewColumns = (current: AttributeListColumnModel[], loaded: AttributeListColumnModel[]): AttributeListColumnModel[] => {
  const currentIds = new Set(current.map(c => c.id));
  const newColumns = loaded.filter(c => !currentIds.has(c.id));
  return newColumns.length > 0 ? [ ...current, ...newColumns ] : current;
};

const onLoadDataSuccess = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.loadDataSuccess>,
): AttributeListState => {
  return {
    ...state,
    tabs: AttributeListStateHelper.updateTab(
      state.tabs,
      payload.tabId,
      tab => ({ ...tab, loadingData: false, initialDataLoaded: true }),
    ),
    data: AttributeListStateHelper.updateData(
      state.data,
      payload.data.id,
      data => {
        const pageIndex = typeof payload.data.pageIndex !== 'undefined' ? payload.data.pageIndex : data.pageIndex;
        return {
          ...data,
          errorMessage: payload.data.errorMessage,
          totalCount: payload.data.totalCount,
          pageSize: payload.data.pageSize,
          pageIndex,
          loadedPageIndex: pageIndex,
          rows: payload.data.rows,
          columns: addNewColumns(data.columns, payload.data.columns),
          selectedRowId: undefined,
        };
      },
    ),
  };
};

const onLoadDataFailed = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.loadDataFailed>,
): AttributeListState => {
  return {
    ...state,
    tabs: AttributeListStateHelper.updateTab(
      state.tabs,
      payload.tabId,
      tab => ({ ...tab, loadingData: false, loadingError: payload.data.errorMessage, loadingApiError: payload.data.apiErrorMessage }),
    ),
    data: AttributeListStateHelper.updateData(
      state.data,
      payload.data.id,
      data => ({
        ...data,
        errorMessage: payload.data.errorMessage,
        totalCount: payload.data.totalCount,
        rows: payload.data.rows,
      }),
    ),
  };
};

const onUpdatePage = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.updatePage>,
): AttributeListState => {
  const data = state.data.find(d => d.id === payload.dataId);
  if (!data) {
    return state;
  }
  return {
    ...state,
    tabs: AttributeListStateHelper.updateTab(
      state.tabs,
      data.tabId,
      (tab => ({ ...tab, loadingData: true })),
    ),
    data: AttributeListStateHelper.updateData(
      state.data,
      payload.dataId,
      d => ({ ...d, pageIndex: payload.page }),
    ),
  };
};

const onUpdateSort = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.updateSort>,
): AttributeListState => {
  const data = state.data.find(d => d.id === payload.dataId);
  if (!data) {
    return state;
  }
  return {
    ...state,
    tabs: AttributeListStateHelper.updateTab(
      state.tabs,
      data.tabId,
      (tab => ({ ...tab, loadingData: true })),
    ),
    data: AttributeListStateHelper.updateData(
      state.data,
      payload.dataId,
      d => ({
        ...d,
        sortedColumn: payload.direction !== '' ? payload.column : '',
        sortDirection: payload.direction,
        // The rows on the current page are arbitrary after a re-sort, go back to the first page
        pageIndex: 1,
      }),
    ),
  };
};

const onSetInitialDataSort = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.setInitialDataSort>,
): AttributeListState => {
  return {
    ...state,
    initialDataSort: payload.initialDataSort,
  };
};

const onUpdateRowSelected = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.updateRowSelected>,
): AttributeListState => {
  return {
    ...state,
    highlightedFeature: null,
    data: AttributeListStateHelper.updateData(
      state.data,
      payload.dataId,
      data => ({
        ...data,
        selectedRowId: data.selectedRowId === payload.rowId ? undefined : payload.rowId,
      }),
    ),
  };
};

const onSetHighlightedFeature = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.setHighlightedFeature>,
): AttributeListState => ({
    ...state,
    highlightedFeature: payload.feature,
});

const onChangeColumnPosition = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.changeColumnPosition>,
): AttributeListState => ({
  ...state,
  data: AttributeListStateHelper.updateData(
    state.data,
    payload.dataId,
    data => {
      const columnIdx = data.columns.findIndex(col => col.id === payload.columnId);
      const siblingIndex = payload.previousColumn === null ? 0 : data.columns.findIndex(col => col.id === payload.previousColumn);
      if (columnIdx === -1 || siblingIndex === -1) {
        return data;
      }
      const updatedColumns = [...data.columns];
      const movingDown = columnIdx < siblingIndex;
      const newPosition = payload.previousColumn === null
        ? 0
        : siblingIndex + (movingDown ? 0 : 1);
      updatedColumns.splice(newPosition, 0, updatedColumns.splice(columnIdx, 1)[0]);
      return {
        ...data,
        columns: updatedColumns,
      };
    }),
});

const onToggleColumnVisible = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.toggleColumnVisible>,
): AttributeListState => ({
  ...state,
  data: AttributeListStateHelper.updateData(
    state.data,
    payload.dataId,
    data => ({
      ...data,
      columns: StateHelper.updateArrayItemInState(
        data.columns,
        c => c.id === payload.columnId,
        c => ({ ...c, visible: !c.visible }),
      ),
    }),
  ),
});

const onToggleAllColumnsVisible = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.toggleAllColumnsVisible>,
): AttributeListState => ({
  ...state,
  data: AttributeListStateHelper.updateData(
    state.data,
    payload.dataId,
    data => {
      const someInvisible = data.columns.some(c => !c.visible);
      return {
        ...data,
        columns: data.columns.map(c => ({ ...c, visible: someInvisible })),
      };
    },
  ),
});

const onSetSelectedDataId = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.setSelectedDataId>,
): AttributeListState => ({
  ...state,
  tabs: AttributeListStateHelper.updateTab(
    state.tabs,
    payload.tabId,
    tab => ({ ...tab, loadingData: true, selectedDataId: payload.dataId }),
  ),
});

const onUpdateRowChecked = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.updateRowChecked>,
): AttributeListState => {
  return {
    ...state,
    data: AttributeListStateHelper.updateData(
      state.data,
      payload.dataId,
      data => {
        const isChecked = data.checkedRows.some(r => r.id === payload.rowId);
        if (isChecked === payload.checked) {
          return data;
        }
        if (payload.checked) {
          const row = data.rows.find(r => r.id === payload.rowId);
          if (!row?.__fid) {
            return data;
          }
          return {
            ...data,
            checkedRows: [ ...data.checkedRows, { id: payload.rowId, __fid: row.__fid }],
          };
        }
        return {
          ...data,
          checkedRows: data.checkedRows.filter(r => r.id !== payload.rowId),
        };
      },
    ),
  };
};

const onUpdateAllRowsChecked = (
  state: AttributeListState,
  payload: ReturnType<typeof AttributeListActions.updateAllRowsChecked>,
): AttributeListState => {
  return {
    ...state,
    data: AttributeListStateHelper.updateData(
      state.data,
      payload.dataId,
      data => {
        if (payload.checked) {
          const existingIds = new Set(data.checkedRows.map(r => r.id));
          const newCheckedRows = data.rows
            .filter(r => !existingIds.has(r.id))
            .map(r => ({ id: r.id, __fid: r.__fid ?? '' }));
          return {
            ...data,
            checkedRows: [ ...data.checkedRows, ...newCheckedRows ],
          };
        }
        const rowSet = new Set(data.rows.map(r => r.id));
        return {
          ...data,
          checkedRows: data.checkedRows.filter(r => !rowSet.has(r.id)),
        };
      },
    ),
  };
};

const attributeListReducerImpl = createReducer<AttributeListState>(
  initialAttributeListState,
  on(AttributeListActions.setAttributeListVisibility, onSetAttributeListVisibility),
  on(AttributeListActions.changeAttributeListTabs, onChangeAttributeListTabs),
  on(AttributeListActions.setSelectedTab, onSetSelectedTab),
  on(AttributeListActions.loadData, onLoadData),
  on(AttributeListActions.loadDataSuccess, onLoadDataSuccess),
  on(AttributeListActions.loadDataFailed, onLoadDataFailed),
  on(AttributeListActions.updatePage, onUpdatePage),
  on(AttributeListActions.updateSort, onUpdateSort),
  on(AttributeListActions.setInitialDataSort, onSetInitialDataSort),
  on(AttributeListActions.updateRowSelected, onUpdateRowSelected),
  on(AttributeListActions.changeColumnPosition, onChangeColumnPosition),
  on(AttributeListActions.toggleColumnVisible, onToggleColumnVisible),
  on(AttributeListActions.toggleAllColumnsVisible, onToggleAllColumnsVisible),
  on(AttributeListActions.setHighlightedFeature, onSetHighlightedFeature),
  on(AttributeListActions.setSelectedDataId, onSetSelectedDataId),
  on(AttributeListActions.updateRowChecked, onUpdateRowChecked),
  on(AttributeListActions.updateAllRowsChecked, onUpdateAllRowsChecked),
);
export const attributeListReducer = (state: AttributeListState | undefined, action: Action) => attributeListReducerImpl(state, action);
