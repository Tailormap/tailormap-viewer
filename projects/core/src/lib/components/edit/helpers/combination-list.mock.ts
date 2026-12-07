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

export const groupLists: CombinationListModel[] = [ groupSpeciesList, groupBehaviourList, groupStageList, groupMaterialList ];
