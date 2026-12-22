import { createInitialRegiment, getInitialState } from './engine';
import { Facing, GameState, Regiment, Tile, UnitType } from './types';

/** A regiment at full strength, facing the enemy unless told otherwise. */
export const unit = (id: string, type: UnitType, owner: 1 | 2, x: number, y: number, facing?: Facing, over: Partial<Regiment> = {}): Regiment => ({
  ...createInitialRegiment(id, type, owner, x, y, 0, () => 0, facing),
  ...over,
});

/**
 * A battle on open grass with only the given regiments on it. The command
 * centres (10:0 and 10:19) and the capture point (10:10) stay where they are.
 */
export const openField = (regiments: Regiment[], terrain: Record<string, Tile['terrain']> = {}): GameState => {
  const state = getInitialState(1);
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
