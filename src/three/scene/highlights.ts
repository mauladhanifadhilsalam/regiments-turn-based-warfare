import * as THREE from 'three';
import { GameState, Regiment } from '../../game/types';
import { getZoCStatus, isTargetInFiringLine } from '../../game/engine';
import { Reach, computeReach, pathTo } from '../../game/reach';
import { MAP_N } from '../core/constants';

const key = (x: number, y: number) => y * MAP_N + x;

const COLORS = {
  move: new THREE.Color('#4f8ff7'),
  reach: new THREE.Color('#7fb0ff'),
  danger: new THREE.Color('#fb923c'),
  attack: new THREE.Color('#ef4444'),
  range: new THREE.Color('#f87171'),
  path: new THREE.Color('#e0ecff'),
  friendly: new THREE.Color('#fde68a'),
};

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
 * to the hovered tile.
 */
export const paintOverlay = (
  data: Uint8Array,
  state: GameState,
  hover: { x: number; y: number } | null,
  canCommand: boolean,
  reachCache: { id: string; sig: string; reach: Reach } | null,
): { hover: HoverInfo | null; reachCache: { id: string; sig: string; reach: Reach } | null } => {
  data.fill(0);
  const sel = state.regiments.find(r => r.id === state.selectedUnitId);
  let hoverInfo: HoverInfo | null = hover ? { x: hover.x, y: hover.y, path: null, cost: null, attack: false } : null;
  if (!sel) return { hover: hoverInfo, reachCache: null };

  const set = (x: number, y: number, c: THREE.Color, a: number) => {
    const i = (y * MAP_N + x) * 4;
    if (data[i + 3] / 255 > a) return;
    // Overlay colours are written as sRGB bytes; the shader blends them directly.
    data[i] = Math.round(c.r * 255);
    data[i + 1] = Math.round(c.g * 255);
    data[i + 2] = Math.round(c.b * 255);
    data[i + 3] = Math.round(a * 255);
  };

  const mine = sel.owner === state.currentPlayer && !state.winner && canCommand;
  const occupiedBy = new Map(state.regiments.map(r => [key(r.x, r.y), r]));

  // Firing arc (shown for any selected unit so you can read enemy threats too).
  for (let y = Math.max(0, sel.y - sel.range); y <= Math.min(MAP_N - 1, sel.y + sel.range); y++) {
    for (let x = Math.max(0, sel.x - sel.range); x <= Math.min(MAP_N - 1, sel.x + sel.range); x++) {
      if (x === sel.x && y === sel.y) continue;
      if (!isTargetInFiringLine(sel, x, y)) continue;
      const u = occupiedBy.get(key(x, y));
      if (u && u.owner !== sel.owner && mine && !sel.hasAttacked && sel.mp >= 1) set(x, y, COLORS.attack, 0.78);
      else set(x, y, COLORS.range, mine ? 0.16 : 0.12);
    }
  }

  let reach: Reach | null = null;
  let cache = reachCache;
  if (mine && sel.mp > 0 && !sel.isBoxFormation && !sel.isPalisaded && !sel.isEntrenched) {
    const sig = `${sel.x},${sel.y},${sel.mp},${state.regiments.map(r => `${r.id}${r.x}.${r.y}`).join('|')}`;
    if (cache && cache.id === sel.id && cache.sig === sig) reach = cache.reach;
    else {
      reach = computeReach(sel, state);
      cache = { id: sel.id, sig, reach };
    }
    for (const [k, c] of reach.cost) {
      const x = k % MAP_N, y = Math.floor(k / MAP_N);
      if (c === 0) continue;
      const danger = getZoCStatus(x, y, sel, state.regiments).takesDamage;
      set(x, y, danger ? COLORS.danger : COLORS.reach, danger ? 0.5 : 0.3);
    }
    // The next step in each direction stands out a little.
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = sel.x + dx, y = sel.y + dy;
      if (x < 0 || y < 0 || x >= MAP_N || y >= MAP_N || !reach.cost.has(key(x, y))) continue;
      const danger = getZoCStatus(x, y, sel, state.regiments).takesDamage;
      set(x, y, danger ? COLORS.danger : COLORS.move, danger ? 0.6 : 0.46);
    }
  }

  if (hover && hoverInfo) {
    const u = occupiedBy.get(key(hover.x, hover.y));
    if (u && mine && u.owner !== sel.owner) {
      const dist = Math.max(Math.abs(sel.x - hover.x), Math.abs(sel.y - hover.y));
      hoverInfo.attack = dist <= sel.range && !sel.hasAttacked && sel.mp >= 1 && isTargetInFiringLine(sel, hover.x, hover.y);
    } else if (!u && reach) {
      const path = pathTo(reach, hover.x, hover.y);
      if (path && path.length) {
        hoverInfo = { ...hoverInfo, path, cost: reach.cost.get(key(hover.x, hover.y)) ?? null };
        for (const p of path) set(p.x, p.y, COLORS.path, 0.62);
      }
    }
  }
  return { hover: hoverInfo, reachCache: cache };
};
