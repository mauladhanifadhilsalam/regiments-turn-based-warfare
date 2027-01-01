import { Battle, Facing, GameEvent, Regiment, Tile, UnitType } from './types';
import {
  Dice, applyAttack, bumpTally, canStrike, facingAfter, fightEvents, fightNotes, findPath, getZoCStatus,
  isTargetInFiringLine, raiseRegiment, rangeAt, resolveAttack, snapshot, supplyIncome,
} from './engine';
import { UNITS, isAfloat, isCavalry, isGuns, isHeavyInfantry } from './units';

/*
 * The one rulebook: every order there is, who may be given it, and what becomes of it. Clicks,
 * buttons, typed commands and AI generals all end up in `giveOrder`. Nothing here knows of the
 * page or of what a screen keeps to itself, so it also runs where there is no screen.
 */

type Spot = { x: number; y: number };

/** An order to the army whose turn it is, or to one regiment of it by its id. The short names are those of the typed commands. */
export type Order =
  | { type: 'mv'; unit: string; to: Spot }
  | { type: 'eg'; unit: string; target: string }
  | { type: 'face'; unit: string; facing: Facing | 'left' | 'right' }
  | { type: 'ent' | 'box' | 'pal' | 'hold'; unit: string }
  | { type: 'spawn'; kind: UnitType; at?: Spot }
  | { type: 'end' };

export type Refusal = { error: string };

/** What became of an order that was carried out. */
export interface Outcome<S> {
  state: S;
  /** The answer to whoever gave it. */
  note: string;
  /** What the battle log now says of it, in the order it happened. */
  log: string[];
  /** What both views of the field play. */
  events: GameEvent[];
}

/** An outcome as the orders below give it: `log` and `events` only where there are any. */
type Result<S> = Refusal | (Pick<Outcome<S>, 'state' | 'note'> & Partial<Outcome<S>>);

/** How many lines the battle log keeps. */
const LOG_LINES = 20;

/** A battle with more in its log: `lines` in the order they happened, the last of them on top. */
export const withLog = <S extends Battle>(state: S, lines: string[]): S =>
  lines.length ? { ...state, battlefieldLogs: [...[...lines].reverse(), ...state.battlefieldLogs].slice(0, LOG_LINES) } : state;

/**
 * Carries out an order for the player whose turn it is, or says why it cannot be done; then
 * nothing has changed. `roll` is where the luck of a fight comes from.
 */
export const giveOrder = <S extends Battle>(state: S, order: Order, roll: Dice = Math.random): Refusal | Outcome<S> => {
  if (state.winner) return { error: `The battle is over: Player ${state.winner} has won.` };
  const done = carryOut(state, order, roll);
  if ('error' in done) return done;
  const { note, log = [], events = [] } = done;
  return { state: withLog(done.state, log), note, log, events };
};

const carryOut = <S extends Battle>(state: S, order: Order, roll: Dice): Result<S> => {
  if (order.type === 'end') return endTurn(state);
  if (order.type === 'spawn') return callUp(state, order.kind, order.at, roll);
  const unit = ownRegiment(state, order.unit);
  if ('error' in unit) return unit;
  switch (order.type) {
    case 'mv': return march(state, unit, order.to);
    case 'eg': return engage(state, unit, order.target, roll);
    case 'face': return turnTo(state, unit, order.facing);
    case 'ent': return entrench(state, unit);
    case 'box': return formSquare(state, unit);
    case 'pal': return palisade(state, unit);
    // A deliberate choice to keep a regiment where it is; it still may fight this turn.
    case 'hold': return { state: changed(state, unit, { holding: true }), note: `[${unit.id}] holds its ground this turn.` };
  }
};

/** A regiment of the player whose turn it is, by its id, or why it cannot be given an order. */
export const ownRegiment = (state: Battle, id: string): Regiment | Refusal => {
  const unit = state.regiments.find(r => r.id === id);
  if (!unit) return { error: `Unit "${id}" not found.` };
  return unit.owner === state.currentPlayer ? unit : { error: `Unit "${id}" belongs to P${unit.owner}.` };
};

const nameOf = (r: Regiment) => `[${r.id}] ${r.name}`;
const at = (r: Regiment) => ({ fromX: r.x, fromY: r.y });

/** A battle in which one regiment is no longer as it was. */
const changed = <S extends Battle>(state: S, unit: Regiment, now: Partial<Regiment>): S =>
  ({ ...state, regiments: state.regiments.map(r => (r === unit ? { ...r, ...now } : r)) });

/** The refusal of an order for want of movement points. */
const spent = (unit: Regiment, need: string): Refusal => ({ error: `Insufficient MP: ${need}, and ${nameOf(unit)} has ${unit.mp}.` });

// -- Marching ------------------------------------------------------------------------

/** March to a tile by the cheapest way, and take what is there. */
const march = <S extends Battle>(state: S, unit: Regiment, to: Spot): Result<S> => {
  const { map, regiments } = state, who = nameOf(unit), tile = map[to.y]?.[to.x], place = `${to.x}:${to.y}`;
  if (!tile) return { error: `There is no tile ${place}.` };
  if (unit.isPalisaded) return { error: `${who} cannot march while palisaded. Remove the palisades first ('pal', all its MP).` };
  if (unit.isBoxFormation) return { error: `${who} cannot march in Box Formation. Disband it first ('box', 1 MP).` };
  if (unit.isEntrenched) return { error: `${who} is entrenched. Leave the earthworks first ('ent', 1 MP).` };
  if (unit.x === to.x && unit.y === to.y) return { state, note: `[${unit.id}] is already at ${place}.` };

  const way = findPath(unit, to, unit, regiments, map);
  if (!way) return { error: noWay(state, unit, to) };
  if (way.cost > unit.mp) {
    const corner = !isAfloat(unit) && Math.abs(unit.x - to.x) === 1 && Math.abs(unit.y - to.y) === 1;
    return spent(unit, `the march to ${place}${corner ? ' (a corner tile is two steps)' : ''} takes ${way.cost}`);
  }

  // Riding through a gap in an enemy line costs some of the men, but never the last of them.
  const log: string[] = [], events: GameEvent[] = [];
  let { men, facing } = unit, from: Spot = unit;
  for (const step of way.path) {
    facing = facingAfter(from, step, facing);
    const { takesDamage, shooters } = getZoCStatus(step.x, step.y, unit, regiments);
    if (takesDamage) {
      const damage = Math.floor(men * 0.15);
      men -= damage;
      log.push(`${who} took fire in the gap in the enemy line at (${step.x}, ${step.y}): ${damage} men lost.`);
      events.push({ type: 'gauntlet', ...at(unit), toX: step.x, toY: step.y, damage, unitType: unit.type, shooters });
    }
    from = step;
  }
  log.push(`${who} moved to (${to.x}, ${to.y}).`);
  events.push({ type: 'move', ...at(unit), toX: to.x, toY: to.y, unitType: unit.type });

  const there = changed(state, unit, { x: to.x, y: to.y, men, facing, mp: unit.mp - way.cost });
  const taken = tile.owner === unit.owner ? null : capture(there, tile, unit.owner);
  if (taken) log.push(`${who} has captured ${taken.what}!`);
  return { state: taken?.state ?? there, note: `Moved [${unit.id}] to (${to.x},${to.y}). Cost: ${way.cost} MP.`, log, events };
};

/** What a player gains whose regiment steps on a tile, if the tile is worth anything. */
const capture = <S extends Battle>(state: S, tile: Tile, owner: number): { state: S; what: string } | null => {
  const held = () => ({ ...state, map: state.map.map(row => row.map(t => (t === tile ? { ...t, owner } : t))) });
  switch (tile.terrain) {
    case 'command_center': return { state: { ...state, winner: owner }, what: 'the enemy Command Center' };
    case 'supply_node': return { state: held(), what: 'a Supply Node' };
    // The enemy's turns there no longer count.
    case 'capture_point': return { state: { ...held(), capturePointOwner: owner, capturePointTurns: 0 }, what: 'the central Capture Point' };
    default: return null;
  }
};

/** Why no way leads to a tile. */
const noWay = ({ regiments }: Battle, unit: Regiment, to: Spot) => {
  const place = `${to.x}:${to.y}`, there = regiments.find(r => r.x === to.x && r.y === to.y);
  if (there) return `${place} is taken by ${nameOf(there)}.`;
  if (isAfloat(unit)) return 'No way there by water. Boats move only along the river and cannot stop under a bridge.';
  if (!getZoCStatus(to.x, to.y, unit, regiments).canPass) return `${place} is a gap in an enemy line: only cavalry and boats can pass there.`;
  return `No way to ${place}: the enemy or other regiments close every path.`;
};

// -- Fighting ------------------------------------------------------------------------

const engage = <S extends Battle>(state: S, unit: Regiment, targetId: string, roll: Dice): Result<S> => {
  const { map, regiments } = state, who = nameOf(unit), target = regiments.find(r => r.id === targetId);
  if (!target) return { error: `Target "${targetId}" not found.` };
  const them = nameOf(target);
  if (target.owner === unit.owner) return { error: `${them} is on your own side.` };
  if (unit.hasAttacked) return { error: `${who} has already attacked this turn.` };
  if (unit.mp < 1) return spent(unit, 'attacking costs 1');
  const away = Math.max(Math.abs(unit.x - target.x), Math.abs(unit.y - target.y)), range = rangeAt(unit, map);
  if (away > range) return { error: `${them} is out of range: ${away} tiles away, and ${who} reaches ${range}.` };
  if (!canStrike(unit, target)) return { error: `${who} cannot ride out to ${them}: only fire reaches a boat.` };
  if (!isTargetInFiringLine(unit, target.x, target.y)) return { error: `${them} is outside the firing arc of ${who}, which faces ${unit.facing}.` };

  const fight = resolveAttack(unit, target, map, regiments, roll);
  const { damage, counterDamage, bayonet, grenades } = fight;
  const steel = bayonet ? ` with ${grenades ? 'grenades and ' : ''}${UNITS[unit.type].steel ?? 'the bayonet'}` : '';
  const verb = bayonet ? 'charged' : 'engaged';
  const log = [`${who} ${verb} ${them}${steel}. Men lost: [${target.id}] ${damage}, [${unit.id}] ${counterDamage}.`];
  if (target.isBoxFormation && isCavalry(unit)) {
    log.push(UNITS[unit.type].breaksSquares
      ? `[${unit.id}]'s lances reach over the bayonets of [${target.id}]'s square!`
      : `[${target.id}]'s square holds firm against the cavalry!`);
  }
  log.push(...fightNotes(unit, target, fight));
  if (damage >= target.men && !fight.prisoners) log.push(`${them} has been routed!`);
  if (counterDamage >= unit.men) log.push(`${who} has been routed!`);
  return {
    state: applyAttack(state, unit.id, target.id, fight),
    note: `[${unit.id}] ${verb} [${target.id}]${steel}.`,
    log,
    events: fightEvents(unit, target, fight),
  };
};

// -- Standing ------------------------------------------------------------------------

const CLOCKWISE: Facing[] = ['north', 'east', 'south', 'west'];

/** Turning is told to whoever ordered it and shown on the field, but kept out of the battle log. */
const turnTo = <S extends Battle>(state: S, unit: Regiment, way: Facing | 'left' | 'right'): Result<S> => {
  if (unit.mp < 1) return spent(unit, 'turning costs 1');
  if (unit.isPalisaded) return { error: `${nameOf(unit)} cannot turn while palisaded.` };
  const facing = way === 'left' || way === 'right' ? CLOCKWISE[(CLOCKWISE.indexOf(unit.facing) + (way === 'right' ? 1 : 3)) % 4] : way;
  if (facing === unit.facing) return { state, note: `[${unit.id}] is already facing ${facing}.` };
  return { state: changed(state, unit, { facing, mp: unit.mp - 1 }), note: `[${unit.id}] rotated to face ${facing}.` };
};

const entrench = <S extends Battle>(state: S, unit: Regiment): Result<S> => {
  const who = nameOf(unit);
  if (isAfloat(unit)) return { error: `${who} cannot dig in: it is a boat.` };
  if (unit.isEntrenched) {
    // The regiment can march on with what it has left.
    if (unit.mp < 1) return spent(unit, 'leaving the earthworks costs 1');
    return { state: changed(state, unit, { isEntrenched: false, mp: unit.mp - 1 }), note: `[${unit.id}] left its earthworks.`, log: [`${who} has left its earthworks.`] };
  }
  if (state.map[unit.y][unit.x].terrain === 'capture_point') return { error: 'Nobody can entrench on the Capture Point.' };
  if (unit.mp < 1) return spent(unit, 'entrenching takes at least 1');
  return {
    state: changed(state, unit, { isEntrenched: true, mp: 0 }),
    note: `[${unit.id}] entrenched.`,
    log: [`${who} has entrenched.`],
    events: [{ type: 'entrench', ...at(unit) }],
  };
};

const formSquare = <S extends Battle>(state: S, unit: Regiment): Result<S> => {
  if (!isHeavyInfantry(unit)) return { error: `${nameOf(unit)} cannot form Box Formation: only infantry of the line can.` };
  if (unit.mp < 1) return spent(unit, 'Box Formation costs 1');
  const did = `${unit.isBoxFormation ? 'disbanded' : 'formed'} Box Formation.`;
  return {
    state: changed(state, unit, { isBoxFormation: !unit.isBoxFormation, mp: unit.mp - 1 }),
    note: `[${unit.id}] ${did}`,
    log: [`${nameOf(unit)} has ${did}`],
    events: [{ type: 'box_formation', ...at(unit) }],
  };
};

const palisade = <S extends Battle>(state: S, unit: Regiment): Result<S> => {
  if (!isGuns(unit)) return { error: `${nameOf(unit)} cannot build palisades: only cannon and gun batteries can.` };
  if (unit.mp < 1) return spent(unit, 'palisades take at least 1');
  const did = `${unit.isPalisaded ? 'removed' : 'erected'} palisades.`;
  return {
    state: changed(state, unit, { isPalisaded: !unit.isPalisaded, mp: 0 }),
    note: `[${unit.id}] ${did}`,
    log: [`${nameOf(unit)} has ${did}`],
    events: [{ type: 'palisade', ...at(unit), unitType: unit.type }],
  };
};

// -- The army ------------------------------------------------------------------------

const callUp = <S extends Battle>(state: S, kind: UnitType, spot: Spot | undefined, roll: Dice): Result<S> => {
  const raised = raiseRegiment(state, kind, spot, roll);
  if ('error' in raised) return raised;
  const { regiment: r } = raised;
  return {
    state: raised.state,
    note: `[${r.id}] arrived at (${r.x},${r.y}). It can move and fight from your next turn.`,
    log: [`Reinforcements arrived: ${nameOf(r)} at (${r.x}, ${r.y}).`],
  };
};

/** The Capture Point counts for whoever holds it, supply comes in for the next player (or for the enemy who waylays it), and every regiment is fresh again. */
const endTurn = <S extends Battle>(state: S): Result<S> => {
  const me = state.currentPlayer, next = 3 - me, turn = me === 2 ? state.turn + 1 : state.turn;
  const holds = state.capturePointOwner === me, capturePointTurns = state.capturePointTurns + (holds ? 1 : 0);
  const { gained, taken, raids } = supplyIncome(state, next);
  let tally = bumpTally(state.tally, next, { supplyEarned: gained });
  tally = bumpTally(tally, me, { supplyEarned: taken, capturePointTurns: holds ? 1 : 0 });
  return {
    state: {
      ...state,
      tally,
      timeline: [...state.timeline, snapshot(state, state.turn, me)],
      currentPlayer: next,
      turn,
      winner: holds && capturePointTurns >= 5 ? me : state.winner,
      capturePointTurns,
      supply: { [next]: state.supply[next] + gained, [me]: state.supply[me] + taken },
      regiments: state.regiments.map(r => ({ ...r, mp: r.maxMp, hasAttacked: false, ...(r.attacksMade && { attacksMade: 0 }), holding: false })),
    },
    note: 'Turn ended.',
    log: [...(taken ? [`Player ${me} waylaid ${taken} supply on its way to Player ${next}.`] : []), `Turn ${turn}: Player ${next}'s turn.`],
    events: [...raids].map(([r, supply]): GameEvent => ({ type: 'notice', ...at(r), text: `+${supply} supply` })),
  };
};
