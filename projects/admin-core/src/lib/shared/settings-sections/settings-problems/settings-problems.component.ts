import { Component, input } from '@angular/core';
import { MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle } from '@angular/material/expansion';
import { AsyncPipe } from '@angular/common';
import { MarkdownToHtmlPipe } from '@tailormap-viewer/shared';
import { SettingsProblemModel } from '../settings-section.model';
import { SettingsMessageComponent } from '../settings-message/settings-message.component';

/**
 * A list of problems, each a message with its severity. A problem with details gets an expandable row.
 */
@Component({
  selector: 'tm-admin-settings-problems',
  templateUrl: './settings-problems.component.html',
  styleUrls: ['./settings-problems.component.css'],
  imports: [ MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle, MarkdownToHtmlPipe, AsyncPipe, SettingsMessageComponent ],
})
export class SettingsProblemsComponent {
  public problems = input<SettingsProblemModel[] | undefined>([]);
}
