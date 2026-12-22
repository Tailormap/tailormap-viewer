import { describe, test, expect } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SettingsSectionRegistryService } from './settings-section-registry.service';
import { SettingsFormKey, SettingsSectionRegistration } from './settings-section.model';

@Component({ selector: 'tm-admin-test-section', template: '' })
class TestSectionComponent {}

const form = new SettingsFormKey<{ name: string }, object>('test');

const section = (type: string, extra: Partial<SettingsSectionRegistration<{ name: string }, object>> = {}): SettingsSectionRegistration<{ name: string }, object> => ({
  type,
  title: type,
  component: TestSectionComponent,
  summary: () => ({ text: type }),
  ...extra,
});

const setup = () => TestBed.inject(SettingsSectionRegistryService);

describe('SettingsSectionRegistryService', () => {

  test('sorts sections by order, equal order keeps registration order', () => {
    const registry = setup();
    registry.registerSection(form, section('c', { order: 300 }));
    registry.registerSection(form, section('a', { order: 100 }));
    registry.registerSection(form, section('b1', { order: 200 }));
    registry.registerSection(form, section('b2', { order: 200 }));
    registry.registerSection(form, section('last'));
    expect(registry.getSections(form)().map(s => s.type)).toEqual([ 'a', 'b1', 'b2', 'c', 'last' ]);
  });

  test('keeps the sections of each form apart', () => {
    const registry = setup();
    registry.registerSection(form, section('a'));
    expect(registry.getSections(new SettingsFormKey<object, object>('other'))()).toEqual([]);
  });

  test('a take-over replaces the section and keeps its order, whatever the registration order', () => {
    const registry = setup();
    registry.registerSection(form, section('a', { order: 100 }));
    registry.registerSection(form, section('lists', { takeOver: true, title: 'Editor' }));
    registry.registerSection(form, section('lists', { order: 50, title: 'Read-only' }));
    const sections = registry.getSections(form)();
    expect(sections.map(s => [ s.type, s.title, s.order ])).toEqual([[ 'lists', 'Editor', 50 ], [ 'a', 'a', 100 ]]);
  });

  test('tells whether a section is registered, and deregisters it', () => {
    const registry = setup();
    const hasSection = registry.hasSection(form, 'a');
    expect(hasSection()).toBe(false);
    registry.registerSection(form, section('a'));
    expect(hasSection()).toBe(true);
    registry.deregisterSection(form, 'a');
    expect(hasSection()).toBe(false);
  });

});
