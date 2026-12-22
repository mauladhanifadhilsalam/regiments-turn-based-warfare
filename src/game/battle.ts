import { createInitialRegiment, generateMap, STARTING_SUPPLY } from './engine';
import { randomStream } from './rng';
import { BattleTerms, Ending, Fate, GameState, Regiment, Reserve, Side, Tile, UnitType } from './types';

/** Everything needed to start a battle. Scenarios are written as one, and a campaign will produce them. */
export interface BattleSetup {
  seed: number;
  /** Where the dice start in the random stream, if generating the map already used some of it. */
  rng?: number;
  terms: BattleTerms;
  map: Tile[][];
  regiments: Regiment[];
  reserves: { 1: Reserve[]; 2: Reserve[] };
}

/** What a finished battle leaves behind. */
export interface BattleResult {
  winner: Side | 'draw';
  ending: Ending;
  /** One sentence for people to read. */
  reason: string;
  turns: number;
  armies: { [side in Side]: { name: string; men: number; left: number } };
  regiments: { id: string; name: string; type: UnitType; owner: number; men: number; left: number; fate: Fate }[];
}

/** An army that leaves the field, broken or by order, loses this share of its remaining men to the pursuit. */
export const PURSUIT_LOSS = 0.05;

const other = (side: number): Side => (side === 1 ? 2 : 1);

export const rosterEntry = ({ id, name, type, owner, men }: Regiment) => ({ id, name, type, owner, men });

const startingSupply = ({ economy, firstPlayer }: BattleTerms, side: Side) =>
  economy !== 'supply' ? 0 : side === firstPlayer ? STARTING_SUPPLY.movesFirst : STARTING_SUPPLY.movesSecond;

export const createBattle = ({ seed, rng = seed, terms, map, regiments, reserves }: BattleSetup): GameState => {
  const everyone = [...regiments, ...reserves[1].map(r => r.regiment), ...reserves[2].map(r => r.regiment)];
  const state: GameState = {
    seed,
    rng,
    nextAnimation: 1,
    raised: { 1: 0, 2: 0 },
    terms,
    map,
    regiments,
    reserves,
    roster: everyone.map(rosterEntry),
    turn: 1,
    currentPlayer: terms.firstPlayer,
    selectedUnitId: null,
    winner: null,
    ending: null,
    animations: [],
    supply: { 1: startingSupply(terms, 1), 2: startingSupply(terms, 2) },
    capturePointOwner: null,
    capturePointTurns: 0,
    groundHeld: { 1: 0, 2: 0 },
    battlefieldLogs: ["Welcome Commander. 19th Century Warfare Simulation Active."],
    cliHistory: [],
    monologueHistory: [],
  };
  return { ...state, capturePointOwner: holderOfAll(state) };
};

// -- where the battle stands -------------------------------------------------

export const ownerAt = (state: GameState, { x, y }: { x: number; y: number }) => state.map[y][x].owner || null;

export const objectiveAt = ({ objectives }: BattleTerms, { x, y }: { x: number; y: number }) => objectives.find(o => o.x === x && o.y === y);

export const objectivesHeld = (state: GameState, side: number) =>
  state.terms.objectives.filter(o => ownerAt(state, o) === side).length;

/** The side that owns every objective, if one does. */
export const holderOfAll = (state: GameState): Side | null =>
  ([1, 2] as const).find(side => state.terms.objectives.length > 0 && objectivesHeld(state, side) === state.terms.objectives.length) ?? null;

const sum = (list: { men: number }[]) => list.reduce((total, r) => total + r.men, 0);

/** All the men a side brought to this battle, reserves included. */
export const menBrought = (state: GameState, side: number) => sum(state.roster.filter(r => r.owner === side));

export const menLeft = (state: GameState, side: number) =>
  sum(state.regiments.filter(r => r.owner === side)) + sum(state.reserves[side].map(r => r.regiment));

/** Share of its men a side has lost, from 0 to 1. */
export const shareLost = (state: GameState, side: number) => 1 - menLeft(state, side) / Math.max(1, menBrought(state, side));

/** Whether a side can start its turns towards winning by holding the objectives. */
export const canWinByHolding = ({ terms }: GameState, side: number) => terms.attacker === null || terms.attacker === side;

// -- how it ends -------------------------------------------------------------

type Outcome = { winner: Side | 'draw'; ending: Ending };

const isDestroyed = (state: GameState, side: Side) =>
  state.reserves[side].length === 0 && !state.regiments.some(r => r.owner === side);

const isBroken = (state: GameState, side: Side) => {
  const { breakPoint } = state.terms.armies[side];
  return breakPoint !== null && menBrought(state, side) - menLeft(state, side) >= breakPoint * menBrought(state, side);
};

/** Whether losses have just decided the battle. If both armies give way together, the side that attacked wins. */
export const outcomeOfLosses = (state: GameState, attacker: number): Outcome | null => {
  for (const loser of [other(attacker), attacker as Side]) {
    if (isDestroyed(state, loser)) return { winner: other(loser), ending: 'destroyed' };
    if (isBroken(state, loser)) return { winner: other(loser), ending: 'broke' };
  }
  return null;
};

/** Who wins when the last turn is over. */
export const outcomeOnTime = (state: GameState): Outcome => {
  const { attacker } = state.terms;
  if (attacker !== null) return { winner: holderOfAll(state) === attacker ? attacker : other(attacker), ending: 'time' };
  // Not who owns more at the very end: whoever moves last could then take ground with nobody left to answer.
  const lead = state.groundHeld[1] - state.groundHeld[2] || shareLost(state, 2) - shareLost(state, 1);
  return { winner: lead > 0 ? 1 : lead < 0 ? 2 : 'draw', ending: 'time' };
};

/** Ends the battle. An army that breaks or withdraws is pursued off the field. */
export const endBattle = (state: GameState, { winner, ending }: Outcome): GameState => {
  const pursued = winner !== 'draw' && (ending === 'broke' || ending === 'withdrew') ? other(winner) : null;
  return {
    ...state,
    winner,
    ending,
    regiments: state.regiments.map(r => (r.owner === pursued ? { ...r, men: Math.max(1, Math.floor(r.men * (1 - PURSUIT_LOSS))) } : r)),
  };
};

const percent = (share: number) => `${Math.round(share * 100)}%`;

const reasonFor = (state: GameState, winner: Side | 'draw', ending: Ending): string => {
  if (winner === 'draw') return 'Time ran out with nothing to choose between the two armies.';
  const { armies, attacker, holdTurns, objectives } = state.terms;
  const won = armies[winner].name, lost = armies[other(winner)].name;
  const ground = objectives.length === 1 ? `the ${objectives[0].name}` : 'every objective';
  switch (ending) {
    case 'command_center': return `${won} captured the enemy Command Center.`;
    case 'held': return `${won} held ${ground} for ${holdTurns} turns.`;
    case 'destroyed': return `${lost} lost every regiment.`;
    case 'broke': return `${lost} broke and fled, with ${percent(shareLost(state, other(winner)))} of their men lost.`;
    case 'withdrew': return `${lost} withdrew from the field.`;
    case 'time':
      if (attacker === winner) return `${won} held ${ground} when time ran out.`;
      if (attacker !== null) return `${lost} did not take ${ground} in time.`;
      return state.groundHeld[1] === state.groundHeld[2]
        ? `Time ran out with the ground shared equally, and ${won} had lost fewer men.`
        : `Time ran out, and ${won} had held more ground: ${state.groundHeld[winner]} points to ${state.groundHeld[other(winner)]}.`;
  }
};

/** The result of a finished battle, or null while it is still being fought. */
export const getResult = (state: GameState): BattleResult | null => {
  if (state.winner === null || state.ending === null) return null;
  const winner = state.winner as Side | 'draw';
  const army = (side: Side) => ({ name: state.terms.armies[side].name, men: menBrought(state, side), left: menLeft(state, side) });
  return {
    winner,
    ending: state.ending,
    reason: reasonFor(state, winner, state.ending),
    turns: state.turn,
    armies: { 1: army(1), 2: army(2) },
    regiments: state.roster.map(entry => {
      const left = state.regiments.find(r => r.id === entry.id)?.men;
      const waiting = state.reserves[entry.owner].some(r => r.regiment.id === entry.id);
      const fate: Fate = waiting ? 'reserve' : left === undefined ? 'destroyed' : winner === 'draw' || winner === entry.owner ? 'held' : 'withdrew';
      return { ...entry, left: waiting ? entry.men : left ?? 0, fate };
    }),
  };
};

// -- the skirmish --------------------------------------------------------------

export const SKIRMISH_TERMS: BattleTerms = {
  id: 'skirmish',
  title: 'Skirmish',
  situation: 'Two armies meet on open ground. Both can raise fresh regiments for as long as their supply lasts.',
  armies: {
    1: { name: 'Player 1', task: 'Take the Strategic Point, or the enemy Command Center.', front: 'north', breakPoint: null, entry: null },
    2: { name: 'Player 2', task: 'Take the Strategic Point, or the enemy Command Center.', front: 'south', breakPoint: null, entry: null },
  },
  attacker: null,
  objectives: [{ name: 'Strategic Point', x: 10, y: 10 }],
  holdTurns: 5,
  turnLimit: null,
  economy: 'supply',
  firstPlayer: 1,
};

/** The standard battle: a random map that is the same for both sides, 13 regiments a side, and reinforcements for supply. */
export const skirmishSetup = (seed: number): BattleSetup => {
  const rng = randomStream(seed);
  const map = generateMap(rng.next);
  map[19][10] = { x: 10, y: 19, terrain: 'command_center', owner: 1 };
  map[1][10] = { x: 10, y: 1, terrain: 'command_center', owner: 2 };

  const army = (owner: Side, line: number, screen: number, guns: number): Regiment[] => {
    const at = (id: string, type: UnitType, x: number, y: number, index: number) =>
      createInitialRegiment(`p${owner}-${id}`, type, owner, x, y, index, rng.next);
    return [
      ...[5, 7, 9, 11, 13, 15].map((x, i) => at(`l${i + 1}`, 'line_infantry', x, line, i)),
      at('li1', 'light_infantry', 4, screen, 0),
      at('li2', 'light_infantry', 16, screen, 1),
      at('c1', 'cannon', 8, guns, 0),
      at('c2', 'cannon', 12, guns, 1),
      at('h1', 'hussars', 2, line, 0),
      at('h2', 'hussars', 18, line, 1),
      at('ch1', 'chasseurs', 10, guns, 0),
    ];
  };
  const regiments = [...army(2, 3, 4, 2), ...army(1, 17, 16, 18)];
  return { seed, rng: rng.state(), terms: SKIRMISH_TERMS, map, regiments, reserves: { 1: [], 2: [] } };
};

export const createSkirmish = (seed: number) => createBattle(skirmishSetup(seed));
