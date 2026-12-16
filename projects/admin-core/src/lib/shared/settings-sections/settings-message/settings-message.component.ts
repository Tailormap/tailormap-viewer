import { Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

export type SettingsMessageSeverity = 'info' | 'warning' | 'error';

/**
 * A bordered message with a severity icon, for problems and information about a settings form.
 */
@Component({
  selector: 'tm-admin-settings-message',
  templateUrl: './settings-message.component.html',
  styleUrls: ['./settings-message.component.css'],
  imports: [MatIcon],
  host: {
    // eslint-disable-next-line @typescript-eslint/naming-convention
    '[class]': '"settings-message settings-message--" + severity()',
  },
})
export class SettingsMessageComponent {
  public severity = input<SettingsMessageSeverity>('info');

  public icon = computed(() => this.severity() === 'info' ? 'info' : 'admin_warning');

  public label = computed(() => {
    switch (this.severity()) {
      case 'error': return $localize `:@@admin-core.settings-sections.problem-error:Error:`;
      case 'warning': return $localize `:@@admin-core.settings-sections.problem-warning:Warning:`;
      default: return $localize `:@@admin-core.settings-sections.info:Information:`;
    }
  });
}
