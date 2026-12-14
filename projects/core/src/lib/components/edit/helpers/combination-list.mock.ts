import { CombinationListModel } from '@tailormap-viewer/api';

/** Lists on one group attribute, as for an observation of a species. */
export const groupSpeciesList: CombinationListModel = {
  attributes: [ 'group', 'species' ],
  rows: [
    [ 'Birds', 'House sparrow' ],
    [ 'Birds', 'Blackbird' ],
    [ 'Mammals', 'Badger' ],
    [ 'Mammals', 'Hedgehog' ],
    [ 'Survey', 'Badger' ],
  ],
};

export const groupBehaviourList: CombinationListModel = {
  attributes: [ 'group', 'behaviour' ],
  rows: [
    [ 'Birds', 'Singing' ],
    [ 'Birds', 'Dead' ],
    [ 'Mammals', 'Dead' ],
    [ 'Mammals', 'Tracks' ],
  ],
};

export const groupStageList: CombinationListModel = {
  attributes: [ 'group', 'stage' ],
  rows: [
    [ 'Birds', 'Egg' ],
    [ 'Birds', 'Adult' ],
  ],
};

export const groupMaterialList: CombinationListModel = {
  attributes: [ 'group', 'material' ],
  rows: [
    [ 'Survey', 'Camera' ],
    [ 'Survey', 'Trap' ],
  ],
};

/** A list with three attributes. */
export const abcList: CombinationListModel = {
  attributes: [ 'a', 'b', 'c' ],
  rows: [
    [ '1', 'x', 'p' ],
    [ '1', 'y', 'q' ],
    [ '2', 'x', 'q' ],
  ],
};

/** A list where one value of the first attribute has one value of the second. */
export const surveyorEmailList: CombinationListModel = {
  attributes: [ 'surveyor', 'email' ],
  rows: [
    [ 'One', 'one@example.com' ],
    [ 'Four', 'four@example.com' ],
    [ 'Four', 'survey@example.com' ],
  ],
};

/** A list with an integer attribute; values in a combination list are always strings. */
export const groupAmountList: CombinationListModel = {
  attributes: [ 'group', 'amount' ],
  rows: [
    [ 'Birds', '1' ],
    [ 'Birds', '3' ],
  ],
};

/**
 * A decision tree with empty cells: "No" for present ends it, after present "Yes" the next question is open, and
 * opening "Yes" ends it. The outcome follows from the answers.
 */
export const decisionTreeList: CombinationListModel = {
  attributes: [ 'present', 'opening', 'height', 'outcome' ],
  rows: [
    [ 'No', '', '', 'Absent' ],
    [ 'Yes', 'Yes', '', 'Unsuitable' ],
    [ 'Yes', 'No', 'Low', 'Unsuitable' ],
    [ 'Yes', 'No', 'High', 'Suitable' ],
  ],
};

/**
 * Two decision trees which share their first questions: the shared questions are a common prefix of both lists, so
 * they are answered once and an early end fills both outcomes.
 */
export const sharedPrefixLists: CombinationListModel[] = [ 'cavity', 'crack' ].map(type => ({
  attributes: [ 'present', 'opening', `${type}Present`, `${type}Outcome` ],
  rows: [
    [ 'No', '', '', 'Absent' ],
    [ 'Yes', 'Yes', '', 'Unsuitable' ],
    [ 'Yes', 'No', 'No', 'Absent' ],
    [ 'Yes', 'No', 'Yes', 'Suitable' ],
  ],
}));

export const groupLists: CombinationListModel[] = [ groupSpeciesList, groupBehaviourList, groupStageList, groupMaterialList ];
