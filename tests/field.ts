import { GameState, Regiment, Tile, UnitType } from '../src/game/types';
import { createInitialRegiment, getInitialState } from '../src/game/engine';
import { Order, Outcome, giveOrder } from '../src/game/orders';

/** Dice that always fall in the middle, so a fight costs what the tables say. */
export const even = () => 0.5;

/** Locks a value and all in it: from then on, code that changes it instead of a copy throws. */
export const lock = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(lock);
  }
  return value;
};

/** A regiment for a drawn-up field; `more` changes whatever is not as it is on arrival. */
export const unit = (id: string, type: UnitType, x: number, y: number, more: Partial<Regiment> = {}): Regiment => {
  const owner = Number(id[1]);
  return { ...createInitialRegiment(id, type, owner, x, y, 0, undefined, undefined, even), ...more };
};

/**
 * A field with only the given regiments on it, French (Player 1, south) against British. It is
 * all grass but for the two Command Centers, the Capture Point and the `ground` given.
 */
export const field = (regiments: Regiment[], ground: Tile[] = [], more: Partial<GameState> = {}): GameState => {
  const opening = getInitialState({ 1: 'french', 2: 'british' }, 'PARADE');
  const map = opening.map.map((row, y) => row.map((_, x): Tile => ({ x, y, terrain: 'grass' })));
  for (const t of [
    { x: 10, y: 19, terrain: 'command_center', owner: 1 }, { x: 10, y: 0, terrain: 'command_center', owner: 2 },
    { x: 10, y: 10, terrain: 'capture_point' }, ...ground,
  ] satisfies Tile[]) map[t.y][t.x] = t;
  return lock({ ...opening, gameMode: 'manual', map, regiments, ...more });
};

/** The outcome of an order that must go through. */
export const done = <S extends GameState>(state: S, order: Order, roll = even): Outcome<S> => {
  const outcome = giveOrder(state, order, roll);
  if ('error' in outcome) throw new Error(`Refused: ${outcome.error}`);
  return lock(outcome);
};

/** Why an order is refused; it must be. */
export const refused = (state: GameState, order: Order): string => {
  const outcome = giveOrder(state, order, even);
  if (!('error' in outcome)) throw new Error(`Not refused: ${outcome.note}`);
  return outcome.error;
};

/** A regiment of a battle, by its id. */
export const find = (state: GameState, id: string): Regiment => {
  const r = state.regiments.find(o => o.id === id);
  if (!r) throw new Error(`No regiment ${id}.`);
  return r;
};
