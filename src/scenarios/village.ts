import { BattleTerms } from '../game/types';
import { drawMap, heldBy, recruiter, Scenario } from './build';

const MAP = drawMap([
  '....................',
  '..ff..........h.....',
  '...f.........hh..f..',
  '......f..........ff.',
  '....................',
  '.f.......bb.....f...',
  '.ff.....bb.b........',
  '========bbOb========',
  '........b.bb....h...',
  '...........b....hh..',
  '....h...............',
  '...hh.....f.....f...',
  '..........ff........',
  '.f..................',
  '.ff......h.......f..',
  '.........hh......ff.',
  '....................',
  '....................',
  '...f........f.......',
  '....................',
]);

const terms: BattleTerms = {
  id: 'village',
  title: 'The Village',
  situation: 'A French brigade has fortified a village on the main road. The British must have the road before nightfall. One more French regiment is marching towards the sound of the guns.',
  armies: {
    1: { name: 'The British', task: 'Storm the village. Hold the church for 3 turns, or when time runs out, or break the French.', front: 'north', breakPoint: 0.4, entry: null },
    2: { name: 'The French', task: 'Keep the church until time runs out, or break the British. One more regiment arrives on turn 5.', front: 'south', breakPoint: 0.4, entry: { x: 10, y: 0 } },
  },
  attacker: 1,
  objectives: [{ name: 'Church', x: 10, y: 7 }],
  holdTurns: 3,
  turnLimit: 10,
  economy: 'reserves',
  firstPlayer: 1,
};

export const village: Scenario = {
  terms,
  summary: 'Village defence. The British attack, the French hold on.',
  setup: seed => {
    const british = recruiter(1, 'north'), french = recruiter(2, 'south');
    return {
      seed,
      terms,
      map: heldBy(MAP, 2, terms.objectives),
      regiments: [
        british('line_infantry', 6, 17),
        british('line_infantry', 8, 17),
        british('line_infantry', 10, 17),
        british('line_infantry', 12, 17),
        british('line_infantry', 14, 17),
        british('line_infantry', 11, 19),
        british('line_infantry', 9, 16),
        british('light_infantry', 5, 16),
        british('light_infantry', 15, 16),
        british('cannon', 9, 18),
        british('cannon', 11, 18),
        british('hussars', 2, 17),
        british('chasseurs', 17, 17),
        french('line_infantry', 8, 8),
        french('line_infantry', 11, 9),
        french('line_infantry', 10, 7),
        french('line_infantry', 13, 7),
        french('light_infantry', 10, 8),
        french('cannon', 9, 5),
        french('hussars', 5, 5),
      ],
      reserves: {
        1: [],
        2: [{ regiment: french('line_infantry'), arrives: 5 }],
      },
    };
  },
};
