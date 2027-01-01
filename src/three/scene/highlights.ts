import * as THREE from 'three';
import { GameState } from '../../game/types';
import { canStrike, commandsHere, findPath, getZoCStatus, isTargetInFiringLine, rangeAt, reachOf, tileKey } from '../../game/engine';
import { MAP_N } from '../core/constants';

const COLORS = {
  reach: new THREE.Color('#7fb0ff'),
  danger: new THREE.Color('#fb923c'),
  attack: new THREE.Color('#ef4444'),
  range: new THREE.Color('#f87171'),
  path: new THREE.Color('#e0ecff'),
  friendly: new THREE.Color('#fde68a'),
  arrival: new THREE.Color('#ffc53d'),
};

/** What the selected regiment can reach, kept until it or anyone else has moved. */
export interface ReachCache {
  id: string;
  sig: string;
  reach: Map<number, number>;
}

export interface HoverInfo {
  x: number;
  y: number;
  path: { x: number; y: number }[] | null;
  cost: number | null;
  attack: boolean;
}

/**
 * Paints the per-tile overlay texture: movement range, dangerous gaps, firing
 * arcs and attackable targets for the selected regiment, plus a path preview
 * to the hovered tile. Or, while the player chooses where reinforcements arrive,
 * the tiles open to them.
 */
export const paintOverlay = (
  data: Uint8Array,
  state: GameState,
  hover: { x: number; y: number } | null,
  reachCache: ReachCache | null,
  arrivals: { x: number; y: number }[] | null = null,
): { hover: HoverInfo | null; reachCache: ReachCache | null } => {
  data.fill(0);
  const sel = state.regiments.find(r => r.id === state.selectedUnitId);
  let hoverInfo: HoverInfo | null = hover ? { x: hover.x, y: hover.y, path: null, cost: null, attack: false } : null;
  if (!sel && !arrivals) return { hover: hoverInfo, reachCache: null };

  const set = (x: number, y: number, c: THREE.Color, a: number) => {
    const i = (y * MAP_N + x) * 4;
    if (data[i + 3] / 255 > a) return;
    // Overlay colours are written as sRGB bytes; the shader blends them directly.
    data[i] = Math.round(c.r * 255);
    data[i + 1] = Math.round(c.g * 255);
    data[i + 2] = Math.round(c.b * 255);
    data[i + 3] = Math.round(a * 255);
  };

  if (arrivals) for (const t of arrivals) set(t.x, t.y, COLORS.arrival, hover?.x === t.x && hover?.y === t.y ? 0.92 : 0.66);
  if (!sel) return { hover: hoverInfo, reachCache: null };

  const mine = sel.owner === state.currentPlayer && !state.winner && commandsHere(state, state.currentPlayer);
  const occupiedBy = new Map(state.regiments.map(r => [tileKey(r.x, r.y), r]));

  // Firing arc (shown for any selected unit so you can read enemy threats too).
  const range = rangeAt(sel, state.map);
  for (let y = Math.max(0, sel.y - range); y <= Math.min(MAP_N - 1, sel.y + range); y++) {
    for (let x = Math.max(0, sel.x - range); x <= Math.min(MAP_N - 1, sel.x + range); x++) {
      if (x === sel.x && y === sel.y) continue;
      if (!isTargetInFiringLine(sel, x, y)) continue;
      const u = occupiedBy.get(tileKey(x, y));
      if (u && u.owner !== sel.owner && mine && !sel.hasAttacked && canStrike(sel, u)) set(x, y, COLORS.attack, 0.78);
      else set(x, y, COLORS.range, mine ? 0.16 : 0.12);
    }
  }

  let reach: ReachCache['reach'] | null = null;
  let cache = reachCache;
  if (mine && sel.mp > 0 && !sel.isBoxFormation && !sel.isPalisaded && !sel.isEntrenched) {
    const sig = `${sel.x},${sel.y},${sel.mp},${state.regiments.map(r => `${r.id}${r.x}.${r.y}`).join('|')}`;
    if (cache && cache.id === sel.id && cache.sig === sig) reach = cache.reach;
    else {
      reach = reachOf(sel, state);
      cache = { id: sel.id, sig, reach };
    }
    for (const k of reach.keys()) {
      const x = k % MAP_N, y = Math.floor(k / MAP_N);
      const danger = getZoCStatus(x, y, sel, state.regiments).takesDamage;
      set(x, y, danger ? COLORS.danger : COLORS.reach, danger ? 0.5 : 0.3);
    }
  }

  if (hover && hoverInfo) {
    const u = occupiedBy.get(tileKey(hover.x, hover.y));
    if (u && mine && u.owner !== sel.owner) {
      const dist = Math.max(Math.abs(sel.x - hover.x), Math.abs(sel.y - hover.y));
      hoverInfo.attack = dist <= range && canStrike(sel, u) && !sel.hasAttacked && sel.mp >= 1 && isTargetInFiringLine(sel, hover.x, hover.y);
    } else if (!u && reach?.has(tileKey(hover.x, hover.y))) {
      const way = findPath(sel, hover, sel, state.regiments, state.map);
      if (way) hoverInfo = { ...hoverInfo, path: way.path, cost: way.cost };
      for (const p of way?.path ?? []) set(p.x, p.y, COLORS.path, 0.62);
    }
  }
  return { hover: hoverInfo, reachCache: cache };
};
