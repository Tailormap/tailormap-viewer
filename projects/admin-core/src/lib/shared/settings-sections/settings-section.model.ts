import { RegisteredComponent } from '@tailormap-viewer/shared';

export type SettingsProblemSeverity = 'warning' | 'error';

/**
 * Something wrong with the configuration. Shown, but doesn't block saving (unlike a validation error in a pending update).
 */
export interface SettingsProblemModel {
  severity: SettingsProblemSeverity;
  message: string;
  /** Markdown with an explanation, shown in an expandable row. Localize it like the message. */
  details?: string;
}

export interface SettingsSectionIconModel {
  svgIcon: string;
  /** Tooltip and accessible label. */
  label: string;
  color?: string;
}

/**
 * The short overview of a settings section, shown in the header of a collapsed section (and later in lists).
 */
export interface SettingsSectionSummaryModel {
  text: string;
  icons?: SettingsSectionIconModel[];
  problems?: SettingsProblemModel[];
}

/**
 * Identifies a settings form that sections can be registered for, typed with the item it edits and the lookups its
 * section functions get.
 */
export class SettingsFormKey<TItem, TLookups> {
  // Only here so the type parameters are part of the type: two keys with different items are not assignable
  declare private readonly types?: [ TItem, TLookups ];

  constructor(public readonly id: string) {
  }
}

/**
 * A settings section of a settings form. The component edits the item through the pending-update service of the form;
 * it has no inputs or outputs.
 *
 * `summary` and `applies` are pure: they get the item (with the pending update merged) and the lookups of the form, and
 * don't inject anything, so they also work without rendering the component.
 */
export interface SettingsSectionRegistration<TItem, TLookups> extends RegisteredComponent {
  title: string;
  /** Sections are sorted by order, equal order keeps registration order. A take-over keeps the order of the section it replaces when this is not set. */
  order?: number;
  /** Replace the section with the same type, also when that section is registered later. */
  takeOver?: boolean;
  summary: (item: TItem, lookups: TLookups) => SettingsSectionSummaryModel;
  /** Whether the section applies to the item. Default true. Sections that don't apply are not shown. */
  applies?: (item: TItem, lookups: TLookups) => boolean;
}
