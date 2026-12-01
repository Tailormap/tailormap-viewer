import { AttributeListRowModel } from './attribute-list-row.model';
import { AttributeListColumnModel } from './attribute-list-column.model';

export interface LoadAttributeListDataResultModel {
  id: string;
  layerId?: string;
  success: boolean;
  errorMessage?: string;
  /** Message of the API error response, in English and not localized. Shown after errorMessage. */
  apiErrorMessage?: string;
  totalCount: number | null;
  columns: AttributeListColumnModel[];
  rows: AttributeListRowModel[];
  pageSize: number;
  pageIndex?: number;
}
