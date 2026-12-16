import { computed, Service, Signal, signal } from '@angular/core';
import { SettingsFormKey, SettingsSectionRegistration } from './settings-section.model';

// The registry holds the registrations of every form, each with its own item and lookups types
type AnyRegistration = SettingsSectionRegistration<any, any>;

/**
 * The settings sections registered for each settings form, by built-in code and extensions alike.
 */
@Service()
export class SettingsSectionRegistryService {

  private registrations = signal<ReadonlyMap<string, AnyRegistration[]>>(new Map());

  /**
   * Registers a section. A registration with the type of an existing one replaces it, unless the existing one is a
   * take-over and the new one is not: a take-over wins whatever the order of registration.
   */
  public registerSection<TItem, TLookups>(form: SettingsFormKey<TItem, TLookups>, registration: SettingsSectionRegistration<TItem, TLookups>) {
    this.registrations.update(current => {
      const updated = new Map(current);
      updated.set(form.id, [ ...(current.get(form.id) ?? []), registration ]);
      return updated;
    });
  }

  public deregisterSection<TItem, TLookups>(form: SettingsFormKey<TItem, TLookups>, type: string) {
    this.registrations.update(current => {
      const updated = new Map(current);
      updated.set(form.id, (current.get(form.id) ?? []).filter(r => r.type !== type));
      return updated;
    });
  }

  /** The sections of a form in order, with take-overs applied. */
  public getSections<TItem, TLookups>(form: SettingsFormKey<TItem, TLookups>): Signal<SettingsSectionRegistration<TItem, TLookups>[]> {
    return computed(() => SettingsSectionRegistryService.resolveSections(this.registrations().get(form.id) ?? []));
  }

  public hasSection<TItem, TLookups>(form: SettingsFormKey<TItem, TLookups>, type: string): Signal<boolean> {
    return computed(() => (this.registrations().get(form.id) ?? []).some(r => r.type === type));
  }

  private static resolveSections(registrations: AnyRegistration[]): AnyRegistration[] {
    // Each type keeps the position of its first registration, so equal order keeps registration order
    const byType = new Map<string, AnyRegistration>();
    registrations.forEach(registration => {
      const existing = byType.get(registration.type);
      if (!existing) {
        byType.set(registration.type, registration);
        return;
      }
      if (existing.takeOver && !registration.takeOver) {
        byType.set(registration.type, { ...existing, order: existing.order ?? registration.order });
        return;
      }
      byType.set(registration.type, { ...registration, order: registration.order ?? existing.order });
    });
    return Array.from(byType.values())
      .map((registration, index) => ({ registration, index }))
      .sort((a, b) => (a.registration.order ?? Number.MAX_SAFE_INTEGER) - (b.registration.order ?? Number.MAX_SAFE_INTEGER) || a.index - b.index)
      .map(({ registration }) => registration);
  }

}
