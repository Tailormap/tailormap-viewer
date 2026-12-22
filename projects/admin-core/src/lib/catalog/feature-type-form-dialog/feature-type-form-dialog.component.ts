import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { FeatureTypeModel } from '@tailormap-admin/admin-api';
import { FeatureTypeFormComponent } from '../feature-type-form/feature-type-form.component';

export interface FeatureTypeFormDialogData {
  featureType: FeatureTypeModel;
  /** The type of the section to expand and scroll to, the others are collapsed. */
  expandedSection?: string;
}

@Component({
    selector: 'tm-admin-feature-type-form-dialog',
    templateUrl: './feature-type-form-dialog.component.html',
    styleUrls: ['./feature-type-form-dialog.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FeatureTypeFormComponent],
})
export class FeatureTypeFormDialogComponent {
  public data = inject<FeatureTypeFormDialogData>(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<FeatureTypeFormDialogComponent, FeatureTypeModel | null>>(MatDialogRef);

  public static open(
    dialog: MatDialog,
    data: FeatureTypeFormDialogData,
  ): MatDialogRef<FeatureTypeFormDialogComponent, FeatureTypeModel | null> {
    return dialog.open(FeatureTypeFormDialogComponent, {
      data,
      width: '90vw',
      // A fixed height, so the dialog does not change size when a section is expanded or collapsed, and there is room for
      // popups such as the slash menu of the template editor, which would otherwise be cut off by a short dialog
      height: '90vh',
    });
  }

  public expandedSections = this.data.expandedSection ? [this.data.expandedSection] : [];

  public cancelled() {
    this.dialogRef.close();
  }

  public saved(featureType: FeatureTypeModel | null) {
    this.dialogRef.close(featureType);
  }

}
