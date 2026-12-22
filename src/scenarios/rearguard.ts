import { BattleTerms } from '../game/types';
import { drawMap, heldBy, recruiter, Scenario } from './build';

const MAP = drawMap([
  '..f.........r...ff..',
  '.ff.........r....f..',
  '............r.......',
  '......h.....r..h....',
  '.....hh....rr..hh...',
  '...........r........',
  '..f.....f..r....f...',
  '..ff....ff.r...ff...',
  '...........r..b.....',
  '.....bb....r..bb....',
  '======O======O======',
  '...........r........',
  '.f.........r...f....',
  '.ff....f...r..ff....',
  '.......ff..rr.......',
  '............r....h..',
  '....h.......r...hh..',
  '...hh.......r.......',
  '............r..f....',
  '........f...r.......',
]);

const terms: BattleTerms = {
  id: 'rearguard',
  title: 'The Rearguard',
  situation: 'The British army is retreating east, and its rearguard must keep the French off its heels. The French come from the west. The only bridge carries the road over a river that infantry can ford slowly and cannon cannot ford at all.',
  armies: {
    1: { name: 'The British', task: 'Buy time. The French need both the Toll House and the Bridgehead, so deny them either one until time runs out.', front: 'west', breakPoint: 0.4, entry: null },
    2: { name: 'The French', task: 'Take the Toll House and force the crossing to the Bridgehead before time runs out, or break the rearguard.', front: 'east', breakPoint: 0.4, entry: null },
  },
  attacker: 2,
  objectives: [{ name: 'Toll House', x: 6, y: 10 }, { name: 'Bridgehead', x: 13, y: 10 }],
  holdTurns: 2,
  turnLimit: 8,
  economy: 'reserves',
  firstPlayer: 2,
};

export const rearguard: Scenario = {
  terms,
  summary: 'Delaying action. A small British force defends a bridge.',
  setup: seed => {
    const british = recruiter(1, 'west'), french = recruiter(2, 'east');
    return {
      seed,
      terms,
      map: heldBy(MAP, 1, terms.objectives),
      regiments: [
        british('line_infantry', 12, 9),
        british('line_infantry', 12, 11),
        british('line_infantry', 13, 10),
        british('line_infantry', 14, 11),
        british('light_infantry', 6, 9),
        british('light_infantry', 13, 8),
        british('cannon', 15, 10),
        british('chasseurs', 6, 11),
        french('line_infantry', 1, 7),
        french('line_infantry', 1, 9),
        french('line_infantry', 1, 11),
        french('line_infantry', 1, 13),
        french('line_infantry', 0, 10),
        french('light_infantry', 2, 8),
        french('light_infantry', 2, 12),
        french('cannon', 1, 10),
        french('hussars', 1, 5),
        french('hussars', 1, 15),
      ],
      reserves: { 1: [], 2: [] },
    };
  },
};
