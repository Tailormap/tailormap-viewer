import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Root component of a Tailormap application: `bootstrapApplication(TailormapRootComponent, ...)` in main.ts, see
 * `provideTailormap()`. The page's index.html must contain a `<tm-root>` element.
 */
@Component({
  selector: 'tm-root',
  templateUrl: './tailormap-root.component.html',
  imports: [RouterOutlet],
})
export class TailormapRootComponent {}
