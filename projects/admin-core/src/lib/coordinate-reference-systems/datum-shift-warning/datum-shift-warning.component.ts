import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TooltipDirective } from '@tailormap-viewer/shared';

/** Warning icon with a tooltip, for a coordinate reference system without a datum shift to WGS84. */
@Component({
  selector: 'tm-admin-datum-shift-warning',
  templateUrl: './datum-shift-warning.component.html',
  styleUrls: ['./datum-shift-warning.component.css'],
  imports: [
    MatIconModule,
    TooltipDirective,
  ],
})
export class DatumShiftWarningComponent {
  // eslint-disable-next-line max-len
  public readonly message = $localize `:@@admin-core.coordinate-reference-systems.no-datum-shift:No datum shift to WGS 84 is known for this coordinate reference system. Locations may be off by tens to hundreds of meters when combined with layers in another coordinate reference system.`;
}
