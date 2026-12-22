import { BattleSetup } from '../game/battle';
import { createInitialRegiment } from '../game/engine';
import { BattleTerms, Facing, Objective, Regiment, Side, Tile, UnitType } from '../game/types';

export interface Scenario {
  terms: BattleTerms;
  /** One line for the menu. */
  summary: string;
  setup: (seed: number) => BattleSetup;
}

/**
 * How maps are drawn, one character per tile, north at the top.
 *
 * The 3D view can show one road running west to east (so one road tile per
 * column) and one river running north to south. A road tile in the river is a bridge.
 *
 * The forces were balanced by letting bots play each scenario hundreds of times
 * (see section 2.5 of docs/CAMPAIGN_PLAN.md). One regiment more or less can turn
 * an even battle into a hopeless one, so test again after changing a map or an army.
 */
const LEGEND: Record<string, Tile['terrain']> = {
  '.': 'grass', f: 'forest', h: 'mountain', b: 'buildings', '=': 'road', r: 'river', O: 'capture_point',
};

export const drawMap = (rows: string[]): Tile[][] =>
  rows.map((row, y) => [...row].map((char, x) => {
    const terrain = LEGEND[char];
    if (!terrain) throw new Error(`Unknown terrain "${char}" at ${x}:${y}`);
    return { x, y, terrain };
  }));

/** Completes a map that is the same from both sides: the south is the north turned around. */
export const turnedAround = (north: string[]) => [...north, ...north.map(row => [...row].reverse().join('')).reverse()];

/** Gives a side the objectives it holds when the battle starts. */
export const heldBy = (map: Tile[][], side: Side, objectives: Objective[]): Tile[][] =>
  map.map(row => row.map(t => (objectives.some(o => o.x === t.x && o.y === t.y) ? { ...t, owner: side } : t)));

const PREFIX: Record<UnitType, string> = { line_infantry: 'l', light_infantry: 'li', cannon: 'c', hussars: 'h', chasseurs: 'ch' };

/** Raises the regiments of one army, numbered p1-l1, p1-l2 and so on. */
export const recruiter = (owner: Side, front: Facing) => {
  const raised: Partial<Record<UnitType, number>> = {};
  return (type: UnitType, x = 0, y = 0, over: Partial<Regiment> = {}): Regiment => {
    const index = raised[type] ?? 0;
    raised[type] = index + 1;
    // Colours are only decoration, so they need not come from the battle's seed.
    const colour = () => ((index * 3 + owner) % 8) / 8;
    return { ...createInitialRegiment(`p${owner}-${PREFIX[type]}${index + 1}`, type, owner, x, y, index, colour, front), ...over };
  };
};
