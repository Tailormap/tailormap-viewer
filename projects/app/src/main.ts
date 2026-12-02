import { bootstrapApplication } from '@angular/platform-browser';
import { provideTailormap, TailormapRootComponent } from '@tailormap-viewer/core';
import { environment } from './environments/environment';

bootstrapApplication(TailormapRootComponent, {
  providers: [
    provideTailormap(environment),
  ],
}).catch(error => console.error(error));
