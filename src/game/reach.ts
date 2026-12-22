import { getTerrainMpCost, getZoCStatus } from './engine';
import { GameState, Regiment } from './types';

/** Tiles in reach, keyed by `y * width + x`. */
export interface Reach {
  width: number;
  cost: Map<number, number>;
  prev: Map<number, number>;
}

/**
 * Tiles a unit can reach this turn with `mv`, using the same rules as the
 * engine's findPath: 4-way steps, terrain MP costs, occupied tiles blocked,
 * and infantry unable to slip through gaps in an enemy line (ZoC).
 */
export const computeReach = (unit: Regiment, state: Pick<GameState, 'map' | 'regiments'>): Reach => {
  const width = state.map[0].length, height = state.map.length;
  const key = (x: number, y: number) => y * width + x;
  const cost = new Map<number, number>();
  const prev = new Map<number, number>();
  const occupied = new Set(state.regiments.filter(r => r.id !== unit.id).map(r => key(r.x, r.y)));
  const start = key(unit.x, unit.y);
  cost.set(start, 0);
  const open: number[] = [start];
  while (open.length) {
    open.sort((a, b) => cost.get(a)! - cost.get(b)!);
    const cur = open.shift()!;
    const cx = cur % width, cy = Math.floor(cur / width);
    const c0 = cost.get(cur)!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const k = key(nx, ny);
      if (occupied.has(k)) continue;
      if (!getZoCStatus(nx, ny, unit, state.regiments).canPass) continue;
      const nc = c0 + getTerrainMpCost(state.map[ny][nx].terrain);
      if (nc > unit.mp) continue;
      if (!cost.has(k) || cost.get(k)! > nc) {
        cost.set(k, nc);
        prev.set(k, cur);
        open.push(k);
      }
    }
  }
  return { width, cost, prev };
};

/** MP needed to get to a tile, or null if it is out of reach this turn. */
export const costTo = (reach: Reach, x: number, y: number) => reach.cost.get(y * reach.width + x) ?? null;

export const pathTo = (reach: Reach, x: number, y: number) => {
  const out: { x: number; y: number }[] = [];
  let k: number | undefined = y * reach.width + x;
  if (!reach.cost.has(k)) return null;
  while (k !== undefined && reach.prev.has(k)) {
    out.unshift({ x: k % reach.width, y: Math.floor(k / reach.width) });
    k = reach.prev.get(k);
  }
  return out;
};
