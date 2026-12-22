import { BattleTerms, Point, Regiment, Side } from '../game/types';
import { drawMap, recruiter, Scenario, turnedAround } from './build';

const MAP = drawMap(turnedAround([
  '........f...........',
  '..ff............hh..',
  '..f.............h...',
  '........h.....f.....',
  '.....f..h....ff.....',
  'h...............f...',
  'hh....f....h........',
  '.......ff..hh...f...',
  '....bb.....h....ff..',
  '....bO..f.==========',
]));

const terms: BattleTerms = {
  id: 'meeting',
  title: 'The Two Farms',
  situation: 'Two advance guards run into each other on the same road. The rest of each army is close behind and arrives over the next turns. Two farms command the road, and neither army holds them yet.',
  armies: {
    1: { name: 'The British', task: 'Take the farms and keep them, or break the French army.', front: 'north', breakPoint: 0.4, entry: { x: 9, y: 19 } },
    2: { name: 'The French', task: 'Take the farms and keep them, or break the British army.', front: 'south', breakPoint: 0.4, entry: { x: 10, y: 0 } },
  },
  attacker: null,
  objectives: [{ name: 'West Farm', x: 5, y: 9 }, { name: 'East Farm', x: 14, y: 10 }],
  holdTurns: 3,
  turnLimit: 10,
  economy: 'reserves',
  firstPlayer: 1,
};

/** Both armies are the same. The French see the field turned around. */
const army = (side: Side) => {
  const raise = recruiter(side, terms.armies[side].front);
  const at = ({ x, y }: Point) => (side === 1 ? [x, y] : [19 - x, 19 - y]) as [number, number];
  const regiments: Regiment[] = [
    raise('line_infantry', ...at({ x: 8, y: 17 })),
    raise('line_infantry', ...at({ x: 11, y: 17 })),
    raise('light_infantry', ...at({ x: 6, y: 16 })),
    raise('hussars', ...at({ x: 3, y: 17 })),
    raise('chasseurs', ...at({ x: 14, y: 16 })),
  ];
  const reserves = [
    { regiment: raise('line_infantry'), arrives: 2 },
    { regiment: raise('cannon'), arrives: 2 },
    { regiment: raise('line_infantry'), arrives: 3 },
    { regiment: raise('line_infantry'), arrives: 3 },
    { regiment: raise('light_infantry'), arrives: 4 },
  ];
  return { regiments, reserves };
};

export const meeting: Scenario = {
  id: terms.id,
  title: terms.title,
  summary: 'Meeting engagement. Two equal armies arrive piece by piece.',
  setup: seed => {
    const british = army(1), french = army(2);
    return { seed, terms, map: MAP, regiments: [...british.regiments, ...french.regiments], reserves: { 1: british.reserves, 2: french.reserves } };
  },
};
