import { describe, test, expect } from 'vitest';
import { CombinationListHelper } from './combination-list.helper';
import {
  abcList, decisionTreeList, groupAmountList, groupLists, sharedPrefixLists, surveyorEmailList,
} from './combination-list.mock';

describe('CombinationListHelper', () => {

  describe('toValue', () => {
    test('converts values to strings', () => {
      expect(CombinationListHelper.toValue(3)).toBe('3');
      expect(CombinationListHelper.toValue('3')).toBe('3');
      expect(CombinationListHelper.toValue('Birds')).toBe('Birds');
    });

    test('empty values are null', () => {
      expect(CombinationListHelper.toValue('')).toBeNull();
      expect(CombinationListHelper.toValue('  ')).toBeNull();
      expect(CombinationListHelper.toValue(null)).toBeNull();
      expect(CombinationListHelper.toValue(undefined)).toBeNull();
    });
  });

  test('getAttributes', () => {
    expect(CombinationListHelper.getAttributes([ ...groupLists, abcList ]))
      .toEqual(new Set([ 'group', 'species', 'behaviour', 'stage', 'material', 'a', 'b', 'c' ]));
    expect(CombinationListHelper.getAttributes([])).toEqual(new Set());
  });

  describe('getOptions', () => {
    test('first attribute has all its values, in order of first occurrence', () => {
      expect(CombinationListHelper.getOptions('group', {}, groupLists)).toEqual([ 'Birds', 'Mammals', 'Survey' ]);
    });

    test('nothing filled before the attribute: all values, each once', () => {
      expect(CombinationListHelper.getOptions('species', {}, groupLists)).toEqual([ 'House sparrow', 'Blackbird', 'Badger', 'Hedgehog' ]);
    });

    test('filtered by the filled attribute before it', () => {
      expect(CombinationListHelper.getOptions('species', { group: 'Mammals' }, groupLists)).toEqual([ 'Badger', 'Hedgehog' ]);
    });

    test('not filtered by a filled attribute after it', () => {
      expect(CombinationListHelper.getOptions('group', { species: 'Badger' }, groupLists)).toEqual([ 'Birds', 'Mammals', 'Survey' ]);
    });

    test('no options when no row fits', () => {
      expect(CombinationListHelper.getOptions('stage', { group: 'Mammals' }, groupLists)).toEqual([]);
    });

    test('an empty value matches', () => {
      expect(CombinationListHelper.getOptions('stage', { group: null }, groupLists)).toEqual([ 'Egg', 'Adult' ]);
    });

    test('filtered by all filled attributes before it', () => {
      expect(CombinationListHelper.getOptions('c', { a: '1' }, [abcList])).toEqual([ 'p', 'q' ]);
      expect(CombinationListHelper.getOptions('c', { a: '1', b: 'y' }, [abcList])).toEqual(['q']);
      expect(CombinationListHelper.getOptions('c', { b: 'x' }, [abcList])).toEqual([ 'p', 'q' ]);
    });

    test('an attribute in no list has no options', () => {
      expect(CombinationListHelper.getOptions('remark', {}, groupLists)).toEqual([]);
    });

    test('an attribute in two lists has the values that fit both', () => {
      const lists = [
        { attributes: [ 'group', 'species' ], rows: [[ 'Birds', 'Blackbird' ], [ 'Mammals', 'Badger' ], [ 'Mammals', 'Hedgehog' ]] },
        { attributes: [ 'habitat', 'species' ], rows: [[ 'Forest', 'Badger' ], [ 'Forest', 'Blackbird' ]] },
      ];
      expect(CombinationListHelper.getOptions('species', { group: 'Mammals', habitat: 'Forest' }, lists)).toEqual(['Badger']);
      expect(CombinationListHelper.getOptions('species', { group: 'Mammals' }, lists)).toEqual([ 'Badger', 'Hedgehog' ]);
    });
  });

  describe('getNoLongerFitting', () => {
    test('filled attributes after the changed one that no longer fit', () => {
      const values = { group: 'Mammals', species: 'Blackbird', behaviour: 'Dead', stage: 'Egg' };
      expect(CombinationListHelper.getNoLongerFitting('group', values, groupLists)).toEqual([ 'species', 'stage' ]);
    });

    test('attributes before the changed one are not checked', () => {
      expect(CombinationListHelper.getNoLongerFitting('species', { group: 'Birds', species: 'Badger' }, groupLists)).toEqual([]);
    });

    test('checked left to right as if the earlier ones were already cleared', () => {
      expect(CombinationListHelper.getNoLongerFitting('a', { a: '2', b: 'y', c: 'q' }, [abcList])).toEqual(['b']);
    });

    test('empty attributes are never returned', () => {
      expect(CombinationListHelper.getNoLongerFitting('group', { group: 'Mammals', species: null, stage: '' }, groupLists)).toEqual([]);
    });

    test('values are compared as strings', () => {
      expect(CombinationListHelper.getNoLongerFitting('group', { group: 'Birds', amount: CombinationListHelper.toValue(3) }, [groupAmountList]))
        .toEqual([]);
    });
  });

  describe('getAutoFill', () => {
    test('fills a fillable attribute with exactly one option', () => {
      expect(CombinationListHelper.getAutoFill({ surveyor: 'One' }, [surveyorEmailList], new Set(['email'])))
        .toEqual({ email: 'one@example.com' });
    });

    test('does not fill with more than one option', () => {
      expect(CombinationListHelper.getAutoFill({ surveyor: 'Four' }, [surveyorEmailList], new Set(['email']))).toEqual({});
    });

    test('does not fill an attribute that is not fillable', () => {
      expect(CombinationListHelper.getAutoFill({ surveyor: 'One' }, [surveyorEmailList], new Set())).toEqual({});
    });

    test('repeats until stable', () => {
      expect(CombinationListHelper.getAutoFill({ a: '2' }, [abcList], new Set([ 'b', 'c' ]))).toEqual({ b: 'x', c: 'q' });
    });

    test('an empty attribute that is not fillable matches', () => {
      expect(CombinationListHelper.getAutoFill({ a: '2' }, [abcList], new Set(['c']))).toEqual({ c: 'q' });
    });

    test('does not fill when nothing is filled before the attribute', () => {
      const lists = [{ attributes: [ 'a', 'b' ], rows: [[ '1', 'x' ]] }];
      expect(CombinationListHelper.getAutoFill({}, lists, new Set([ 'a', 'b' ]))).toEqual({});
    });

    test('does not overwrite a filled attribute', () => {
      expect(CombinationListHelper.getAutoFill({ surveyor: 'One', email: 'other@example.com' }, [surveyorEmailList], new Set(['email'])))
        .toEqual({});
    });
  });

  describe('lists with the same attributes in opposite order', () => {
    // Configuration error: the lists do not have the same combinations. It must not lock up the form.
    const groupStage = { attributes: [ 'group', 'stage' ], rows: [[ 'Birds', 'Adult' ], [ 'Birds', 'Egg' ], [ 'Mammals', 'Adult' ]] };
    const stageGroup = { attributes: [ 'stage', 'group' ], rows: [[ 'Adult', 'Birds' ], [ 'Egg', 'Birds' ], [ 'Larva', 'Insects' ]] };
    const lists = [ groupStage, stageGroup ];

    test('either attribute can be filled first and limits the other', () => {
      expect(CombinationListHelper.getOptions('group', { stage: 'Egg' }, lists)).toEqual(['Birds']);
      expect(CombinationListHelper.getOptions('stage', { group: 'Mammals' }, lists)).toEqual(['Adult']);
    });

    test('a value the other list does not combine with clears the other attribute once', () => {
      expect(CombinationListHelper.getNoLongerFitting('stage', { group: 'Mammals', stage: 'Adult' }, lists)).toEqual(['group']);
      expect(CombinationListHelper.getNoLongerFitting('group', { group: 'Mammals', stage: 'Egg' }, lists)).toEqual(['stage']);
    });

    test('auto-fill ends', () => {
      const fillable = new Set([ 'group', 'stage' ]);
      expect(CombinationListHelper.getAutoFill({ stage: 'Egg' }, lists, fillable)).toEqual({ group: 'Birds' });
      expect(CombinationListHelper.getAutoFill({ group: 'Mammals' }, lists, fillable)).toEqual({ stage: 'Adult' });
      // The filled value does not fit the first list, but auto-fill does not clear, so it ends
      expect(CombinationListHelper.getAutoFill({ stage: 'Larva' }, lists, fillable)).toEqual({ group: 'Insects' });
    });
  });

  describe('empty cells', () => {
    const lists = [decisionTreeList];

    test('are never an option', () => {
      expect(CombinationListHelper.getOptions('opening', {}, lists)).toEqual([ 'Yes', 'No' ]);
      expect(CombinationListHelper.getOptions('height', {}, lists)).toEqual([ 'Low', 'High' ]);
    });

    test('an attribute with only empty cells in the fitting rows has no options', () => {
      expect(CombinationListHelper.getOptions('opening', { present: 'No' }, lists)).toEqual([]);
      expect(CombinationListHelper.getOptions('height', { present: 'No' }, lists)).toEqual([]);
      expect(CombinationListHelper.getOptions('height', { present: 'Yes', opening: 'Yes' }, lists)).toEqual([]);
    });

    test('the next question is open on the continuing answer', () => {
      expect(CombinationListHelper.getOptions('opening', { present: 'Yes' }, lists)).toEqual([ 'Yes', 'No' ]);
      expect(CombinationListHelper.getOptions('height', { present: 'Yes', opening: 'No' }, lists)).toEqual([ 'Low', 'High' ]);
    });

    test('a filled value does not match an empty cell', () => {
      expect(CombinationListHelper.getOptions('outcome', { present: 'No', opening: 'Yes' }, lists)).toEqual([]);
    });

    test('answers after an ending answer no longer fit', () => {
      const values = { present: 'No', opening: 'No', height: 'High', outcome: 'Suitable' };
      expect(CombinationListHelper.getNoLongerFitting('present', values, lists)).toEqual([ 'opening', 'height', 'outcome' ]);
    });

    test('the outcome is filled in', () => {
      const fillable = new Set(['outcome']);
      expect(CombinationListHelper.getAutoFill({ present: 'No' }, lists, fillable)).toEqual({ outcome: 'Absent' });
      expect(CombinationListHelper.getAutoFill({ present: 'Yes', opening: 'Yes' }, lists, fillable)).toEqual({ outcome: 'Unsuitable' });
      expect(CombinationListHelper.getAutoFill({ present: 'Yes', opening: 'No', height: 'High' }, lists, fillable))
        .toEqual({ outcome: 'Suitable' });
      expect(CombinationListHelper.getAutoFill({ present: 'Yes' }, lists, fillable)).toEqual({});
    });
  });

  describe('decision trees with a shared prefix', () => {
    const lists = sharedPrefixLists;
    const fillable = new Set([ 'cavityOutcome', 'crackOutcome' ]);

    test('a shared question has the options of both lists', () => {
      expect(CombinationListHelper.getOptions('opening', { present: 'Yes' }, lists)).toEqual([ 'Yes', 'No' ]);
      expect(CombinationListHelper.getOptions('opening', { present: 'No' }, lists)).toEqual([]);
    });

    test('the questions per type open after the shared questions', () => {
      expect(CombinationListHelper.getOptions('cavityPresent', { present: 'Yes', opening: 'Yes' }, lists)).toEqual([]);
      expect(CombinationListHelper.getOptions('crackPresent', { present: 'Yes', opening: 'No' }, lists)).toEqual([ 'No', 'Yes' ]);
    });

    test('an early end fills both outcomes', () => {
      expect(CombinationListHelper.getAutoFill({ present: 'Yes', opening: 'Yes' }, lists, fillable))
        .toEqual({ cavityOutcome: 'Unsuitable', crackOutcome: 'Unsuitable' });
    });

    test('after the shared questions each type fills its own outcome', () => {
      const values = { present: 'Yes', opening: 'No', cavityPresent: 'Yes', crackPresent: 'No' };
      expect(CombinationListHelper.getAutoFill(values, lists, fillable))
        .toEqual({ cavityOutcome: 'Suitable', crackOutcome: 'Absent' });
    });

    test('changing a shared question clears the later answers in both lists', () => {
      const values = { present: 'Yes', opening: 'Yes', cavityPresent: 'Yes', cavityOutcome: 'Suitable', crackOutcome: 'Absent' };
      expect(CombinationListHelper.getNoLongerFitting('opening', values, lists))
        .toEqual([ 'cavityPresent', 'cavityOutcome', 'crackOutcome' ]);
    });
  });

});
