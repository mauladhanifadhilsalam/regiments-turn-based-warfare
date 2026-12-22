import { createBattle, createSkirmish, skirmishSetup } from './battle';
import { createInitialRegiment } from './engine';
import { BattleTerms, Facing, GameState, Regiment, Reserve, Side, Tile, UnitType } from './types';

/** A regiment at full strength, facing the enemy unless told otherwise. */
export const unit = (id: string, type: UnitType, owner: 1 | 2, x: number, y: number, facing?: Facing, over: Partial<Regiment> = {}): Regiment => ({
  ...createInitialRegiment(id, type, owner, x, y, 0, () => 0, facing),
  ...over,
});

/**
 * A battle on open grass with only the given regiments on it. The command
 * centres (10:1 and 10:19) and the capture point (10:10) stay where they are.
 */
export const openField = (regiments: Regiment[], terrain: Record<string, Tile['terrain']> = {}): GameState => {
  const state = createSkirmish(1);
  return {
    ...state,
    regiments,
    map: state.map.map(row => row.map(t => {
      const changed = terrain[`${t.x}:${t.y}`];
      if (changed) return { x: t.x, y: t.y, terrain: changed };
      if (t.terrain === 'command_center' || t.terrain === 'capture_point') return t;
      return { x: t.x, y: t.y, terrain: 'grass' as const };
    })),
  };
};

export const find = (state: GameState, id: string) => state.regiments.find(r => r.id === id);

/** An open field on scenario terms: reserves instead of supply, and no command centres. */
export const scenarioField = (regiments: Regiment[], terms: Partial<BattleTerms> = {}, reserves: Partial<{ 1: Reserve[]; 2: Reserve[] }> = {}): GameState => {
  const base = skirmishSetup(1);
  const objectives = terms.objectives ?? base.terms.objectives;
  const map = base.map.map(row => row.map(({ x, y }): Tile =>
    objectives.some(o => o.x === x && o.y === y) ? { x, y, terrain: 'capture_point', owner: 0 } : { x, y, terrain: 'grass' }));
  const army = (side: Side, y: number) => ({ ...base.terms.armies[side], breakPoint: 0.4, entry: { x: 10, y } });
  return createBattle({
    ...base,
    map,
    regiments,
    reserves: { 1: [], 2: [], ...reserves },
    terms: { ...base.terms, armies: { 1: army(1, 19), 2: army(2, 0) }, economy: 'reserves', turnLimit: 6, holdTurns: 3, ...terms },
  });
};
