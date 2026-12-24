import { menBrought, menLeft, ownerAt } from './battle';
import { applyCommands } from './commands';
import {
  calculateDamage, getTerrainMpCost, isTargetInFiringLine, resolveAttack, UNIT_COSTS,
} from './engine';
import { computeReach, pathTo } from './reach';
import { randomStream } from './rng';
import { Facing, GameState, Point, Regiment, Side, Tile, UnitType } from './types';

/*
 * A rule-based general. It sees the same battle as everyone else and gives the
 * same text commands, so it needs no rules of its own.
 *
 * It takes its regiments one at a time. For each it scores every tile in reach
 * and everything it could do there: the damage it would do, the damage it would
 * probably take on the enemy's next turn, and how much the ground matters. It
 * does not look further ahead than that.
 */

/** What makes one bot general different from another. */
export interface Temper {
  /** How much its own expected losses weigh against the enemy's. */
  caution: number;
  /** How strongly it is drawn towards ground it wants, per MP of distance. */
  drive: number;
  /** What taking an objective is worth. */
  grip: number;
  /** How closely it stays to ground it has to hold. */
  tether: number;
}

/** The general who commands a side in a given battle. The same battle always gets the same two. */
export const temperOf = (seed: number, side: Side): Temper => {
  const { next } = randomStream(seed * 2 + side);
  next();
  return { caution: 0.35 + next() * 0.5, drive: 0.8 + next() * 1.2, grip: 9 + next() * 9, tether: 1.2 + next() * 1.3 };
};

/**
 * How careful to be in each role. Waiting costs an attacker the battle, and a
 * defender who gives ground to save men loses it too. Found by letting bots with
 * different values play each other.
 */
const CARE = { attacks: 0.6, defends: 0.7, meets: 1.6 };

/** Men count for more as an army comes closer to this share of losses. Used where no break point is set. */
const USUAL_BREAK = 0.4;
/** Worth more than anything else a single regiment can do. */
const DECISIVE = 1000;

const average = () => 0.5;
const distance = (a: Point, b: Point) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const other = (side: Side): Side => (side === 1 ? 2 : 1);
const TURN: [string, Facing][] = [['rtn', 'north'], ['rte', 'east'], ['rts', 'south'], ['rtw', 'west']];
/** Guns fire first and cavalry last, once the enemy has been weakened. */
const ORDER_OF_BATTLE: UnitType[] = ['cannon', 'light_infantry', 'chasseurs', 'line_infantry', 'hussars'];

/** MP it takes to get to a point from every tile, with nobody in the way. */
const marchTo = (map: Tile[][], to: Point, type: UnitType): number[] => {
  const width = map[0].length;
  const cost = new Array<number>(width * map.length).fill(99);
  cost[to.y * width + to.x] = 0;
  const open = [to.y * width + to.x];
  while (open.length) {
    const from = open.shift()!;
    const x = from % width, y = Math.floor(from / width);
    const step = getTerrainMpCost(map[y][x].terrain);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const terrain = map[y + dy]?.[x + dx]?.terrain;
      if (!terrain || (type === 'cannon' && terrain === 'river')) continue;
      const next = from + dy * width + dx;
      if (cost[from] + step >= cost[next]) continue;
      cost[next] = cost[from] + step;
      open.push(next);
    }
  }
  return cost;
};

/** What stays the same while one side plays its turn. */
interface Outlook {
  side: Side;
  temper: Temper;
  caution: number;
  /** Whether this side only has to deny the objectives to the other. */
  defends: boolean;
  /** From just over 0 at the end of the last turn to 1 at the start of the battle. */
  timeLeft: number;
  /** Whether the enemy still gets a turn after this one. */
  answered: boolean;
  /** How close the enemy is to winning by holding, from 0 to 1. */
  alarm: number;
  march: (to: Point, type: UnitType) => number[];
}

const outlookFor = (state: GameState, side: Side, temper: Temper): Outlook => {
  const { attacker, firstPlayer, holdTurns, turnLimit } = state.terms;
  const known = new Map<string, number[]>();
  return {
    side,
    temper,
    caution: temper.caution * (attacker === null ? CARE.meets : attacker === side ? CARE.attacks : CARE.defends),
    defends: attacker !== null && attacker !== side,
    timeLeft: turnLimit === null ? 0.5 : (turnLimit - state.turn) / turnLimit,
    answered: !(state.turn === turnLimit && side !== firstPlayer),
    alarm: state.capturePointOwner === other(side) && attacker !== side ? state.capturePointTurns / holdTurns : 0,
    march: (to, type) => {
      const key = `${to.x}:${to.y}:${type === 'cannon'}`;
      if (!known.has(key)) known.set(key, marchTo(state.map, to, type));
      return known.get(key)!;
    },
  };
};

/** What one man of a side is worth. It rises as the army comes closer to breaking. */
const worthOfMan = (state: GameState, side: Side) => {
  const limit = (state.terms.armies[side].breakPoint ?? USUAL_BREAK) * menBrought(state, side);
  const spare = 1 - (menBrought(state, side) - menLeft(state, side)) / limit;
  return 100 / limit / Math.max(0.5, Math.min(1, spare + 0.25));
};

/** A way an enemy regiment could hurt whoever stands on a tile on its next turn, from where it would probably do so. */
interface Threat { foe: string; from: Regiment; chance: number; melee?: 'charge' }

const threatsTo = (tile: Point, foes: Regiment[]): Threat[] => {
  const threats: Threat[] = [];
  for (const foe of foes) {
    const d = distance(foe, tile);
    /** The foe on the near side of the tile, at most this far from it. */
    const cameTo = (reach: number): Regiment => {
      const step = (gap: number) => Math.sign(gap) * Math.min(reach, Math.abs(gap));
      return { ...foe, x: tile.x + step(foe.x - tile.x), y: tile.y + step(foe.y - tile.y), isEntrenched: false, isBoxFormation: false };
    };
    // Every attack costs 1 MP, and so does leaving earthworks or breaking up a square. Hills and corners cost some more.
    const march = foe.isPalisaded ? 0 : (foe.maxMp - (foe.isEntrenched || foe.isBoxFormation ? 2 : 1)) * 0.8;
    if (d <= foe.range) {
      threats.push({ foe: foe.id, from: foe, chance: isTargetInFiringLine(foe, tile.x, tile.y) ? 0.8 : foe.isPalisaded ? 0 : 0.5 });
    } else if (d <= foe.range + march) {
      // Guess that it stops at its full range.
      threats.push({ foe: foe.id, from: cameTo(foe.range), chance: 0.4 });
    }
    if (foe.type === 'line_infantry' && d <= 1 + march) threats.push({ foe: foe.id, from: cameTo(1), chance: d === 1 ? 0.8 : 0.5, melee: 'charge' });
  }
  return threats;
};

/** Men a regiment will probably lose before it can act again. A foe that can fire or charge does whichever hurts more. */
const expectedLoss = (unit: Regiment, terrain: Tile['terrain'], threats: Threat[]) => {
  let sum = 0, worst = 0, foe = '';
  for (const t of threats) {
    const loss = t.chance * calculateDamage(t.from, unit, terrain, average, t.melee);
    if (t.foe !== foe) { sum += worst; worst = 0; foe = t.foe; }
    worst = Math.max(worst, loss);
  }
  return Math.min(unit.men, sum + worst);
};

/** The best thing a regiment can do now, as its first order, or null to leave it as it is. */
const nextOrder = (state: GameState, unit: Regiment, look: Outlook, mayMove: boolean): string | null => {
  const { side, temper, caution, defends, timeLeft, answered, alarm } = look;
  const { objectives } = state.terms;
  const foes = state.regiments.filter(r => r.owner !== side);
  const mates = state.regiments.filter(r => r.owner === side && r.id !== unit.id);
  const width = state.map[0].length;
  const isGun = unit.type === 'cannon';

  const manOfOurs = worthOfMan(state, side), manOfTheirs = worthOfMan(state, other(side));
  const breakPoint = state.terms.armies[other(side)].breakPoint;
  const menToBreak = breakPoint === null ? Infinity : menLeft(state, other(side)) - (1 - breakPoint) * menBrought(state, other(side));

  // The ground this regiment cares about: what is still to be taken, or else what is to be kept.
  const wanted = objectives.filter(o => ownerAt(state, o) !== side);
  const kept = objectives.filter(o => ownerAt(state, o) === side);
  const goals = defends ? (wanted.length && !isGun ? wanted : objectives) : wanted.length ? wanted : kept;
  const here = unit.y * width + unit.x;
  const goal = goals.map(o => look.march(o, unit.type)).sort((a, b) => a[here] - b[here])[0];
  // Where every turn of holding ground counts, there is no reason to wait for the end.
  const urgency = state.terms.attacker === null ? 1.1 : 1.6 - timeLeft;
  const grip = temper.grip * (urgency + 2 * alarm);

  const worthOfGround = (tile: Tile, k: number) => {
    let worth = 0;
    const isObjective = objectives.some(o => same(o, tile));
    if (isObjective) worth += tile.owner === side ? 2 : grip;
    if (tile.terrain === 'supply_node' && tile.owner !== side) worth += 4;
    if (tile.terrain === 'command_center' && tile.owner !== side) worth += DECISIVE;
    if (defends) {
      const nearest = Math.min(...(kept.length ? kept : objectives).map(o => distance(o, tile)));
      worth -= (isGun ? 0.4 : temper.tether) * Math.max(0, nearest - 2);
    } else if (goal) {
      worth -= temper.drive * urgency * (isGun ? 0.5 * Math.max(0, goal[k] - 5) : goal[k]);
    }
    return worth + 0.35 * Math.min(4, mates.filter(m => distance(m, tile) <= 2).length);
  };

  let best: { order: string | null; score: number } = { order: null, score: -Infinity };
  const consider = (order: string | null, score: number) => {
    // Doing nothing wins a tie, so that a regiment does not fidget.
    if (score > best.score + (order ? 1e-6 : -1e-6)) best = { order, score };
  };

  // To march, it first has to climb out of its earthworks. That is then the order to give now.
  const marcher = unit.isEntrenched ? { ...unit, isEntrenched: false, mp: unit.mp - 1 } : unit;
  const reach = mayMove && !unit.isBoxFormation && !unit.isPalisaded && marcher.mp > 0 ? computeReach(marcher, state) : null;
  for (const [k, cost] of reach ? reach.cost : [[here, 0] as const]) {
    const tile = state.map[Math.floor(k / width)][k % width];
    const moved = k !== here;
    let facing = unit.facing;
    if (moved) {
      const path = pathTo(reach!, tile.x, tile.y)!;
      const last = path[path.length - 1], before = path[path.length - 2] ?? unit;
      facing = last.x > before.x ? 'east' : last.x < before.x ? 'west' : last.y > before.y ? 'south' : 'north';
    }
    const there: Regiment = moved ? { ...marcher, x: tile.x, y: tile.y, facing, mp: marcher.mp - cost } : unit;
    const ground = worthOfGround(tile, k);
    const threats = answered ? threatsTo(tile, foes) : [];
    const mayDigIn = tile.terrain !== 'capture_point' && !there.isEntrenched;

    /** Scores standing here as `after`, digging in or forming a square if that helps. The first order decides what is done now. */
    const settle = (after: Regiment, gain: number, first: string | null) => {
      const loss = (as: Regiment) => caution * manOfOurs * expectedLoss(as, tile.terrain, threats);
      const go = !moved ? first : unit.isEntrenched ? `ent ${unit.id}` : `mv ${unit.id} ${tile.x}:${tile.y}`;
      consider(go, ground + gain - loss(after));
      if (after.mp < 1 || !threats.length) return;
      if (mayDigIn) consider(go ?? `ent ${unit.id}`, ground + gain - loss({ ...after, isEntrenched: true }));
      if (unit.type === 'line_infantry' && !after.isBoxFormation && threats.some(t => t.from.type === 'hussars' || t.from.type === 'chasseurs')) {
        // The square has to be broken up again before the regiment can go anywhere.
        consider(go ?? `box ${unit.id}`, ground + gain - 1 - loss({ ...after, isBoxFormation: true }));
      }
    };

    const facings: [string | null, Regiment][] = [[null, there]];
    if (unit.type === 'line_infantry' && !unit.isBoxFormation && there.mp >= 1) {
      for (const [turn, way] of TURN) if (way !== facing) facings.push([`${turn} ${unit.id}`, { ...there, facing: way, mp: there.mp - 1 }]);
    }
    for (const [turn, stance] of facings) {
      settle(stance, 0, turn);
      if (unit.hasAttacked || stance.mp < 1) continue;
      for (const foe of foes) {
        if (distance(foe, stance) > unit.range || !isTargetInFiringLine(stance, foe.x, foe.y)) continue;
        const { damage: dealt, counterDamage: taken } = resolveAttack(stance, foe, state.map, average);
        let gain = manOfTheirs * dealt - manOfOurs * taken;
        if (dealt >= foe.men) gain += 2;
        if (dealt >= menToBreak) gain += DECISIVE;
        // Shoot them off ground that we want.
        if (objectives.some(o => same(o, foe))) gain += manOfTheirs * dealt * 0.6;
        settle({ ...stance, men: Math.max(1, unit.men - taken), mp: stance.mp - 1 }, gain, turn ?? `eg ${unit.id} ${foe.id}`);
      }
    }
    if (unit.isBoxFormation && there.mp >= 2) settle({ ...there, isBoxFormation: false, mp: there.mp - 1 }, 1, `box ${unit.id}`);
  }
  return best.order;
};

/** Brings on everything it can: its own reserves, or fresh line infantry, which is the best value for supply. */
function* raise(state: GameState): Generator<string, GameState, GameState> {
  const side = state.currentPlayer;
  if (state.terms.economy === 'reserves') {
    for (const { regiment, arrives } of state.reserves[side]) {
      if (arrives <= state.turn && !applyCommands(state, `spawn ${regiment.id}`).error) state = yield `spawn ${regiment.id}`;
    }
    return state;
  }
  while (state.supply[side] >= UNIT_COSTS.line_infantry && !applyCommands(state, 'spawn line_infantry').error) {
    state = yield 'spawn line_infantry';
  }
  return state;
}

/** Puts a regiment on its own command centre when an enemy could walk into it next turn. */
function* guardHeadquarters(state: GameState, look: Outlook, posted: Set<string>): Generator<string, GameState, GameState> {
  const center = state.map.flat().find(t => t.terrain === 'command_center' && t.owner === look.side);
  if (!center) return state;
  const at = center.y * state.map[0].length + center.x;
  const inDanger = state.regiments.some(r => r.owner !== look.side && look.march(center, r.type)[r.y * state.map[0].length + r.x] <= r.maxMp + 1);
  if (!inDanger) return state;
  const guard = state.regiments.find(r => r.owner === look.side && same(r, center));
  if (guard) {
    posted.add(guard.id);
    return state;
  }
  const nearest = state.regiments
    .filter(r => r.owner === look.side && !r.isBoxFormation && !r.isPalisaded)
    .map(r => ({ id: r.id, cost: computeReach(r, state).cost.get(at) ?? Infinity }))
    .sort((a, b) => a.cost - b.cost)[0];
  if (nearest && nearest.cost < Infinity) {
    posted.add(nearest.id);
    state = yield `mv ${nearest.id} ${center.x}:${center.y}`;
  }
  return state;
}

/**
 * Plays one turn for the side to move, one order at a time. Pass the battle back
 * in after each order. The last order is `end`, unless the battle ends first.
 */
export function* botTurn(state: GameState, temper?: Temper): Generator<string, void, GameState> {
  const side = state.currentPlayer as Side;
  const look = outlookFor(state, side, temper ?? temperOf(state.seed, side));
  const posted = new Set<string>();

  state = yield* guardHeadquarters(state, look, posted);
  // The second round is for regiments that were blocked, or found nothing to shoot at the first time.
  for (const round of [1, 2]) {
    const turnOrder = state.regiments
      .filter(r => r.owner === side && (round === 1 || !r.hasAttacked))
      .sort((a, b) => ORDER_OF_BATTLE.indexOf(a.type) - ORDER_OF_BATTLE.indexOf(b.type));
    for (const { id } of turnOrder) {
      let mayMove = !posted.has(id);
      for (;;) {
        if (state.winner) return;
        const unit = state.regiments.find(r => r.id === id);
        if (!unit || unit.mp <= 0) break;
        const order = nextOrder(state, unit, look, mayMove);
        if (!order) break;
        if (order.startsWith('mv')) mayMove = false;
        state = yield order;
      }
    }
  }
  if (state.winner) return;
  // Last, because the regiments near the command centre have now made room.
  yield* raise(state);
  yield 'end';
}

/** Plays a whole turn for the side to move, with nobody watching. */
export const playBotTurn = (state: GameState, temper?: Temper): GameState => {
  const turn = botTurn(state, temper);
  for (let step = turn.next(); step.done !== true; step = turn.next(state)) state = applyCommands(state, step.value).newState;
  return state;
};
