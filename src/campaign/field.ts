import { createInitialRegiment } from '../game/engine';
import { randomStream } from '../game/rng';
import { Facing, Point, Regiment, Side, Tile, UnitType } from '../game/types';
import { CorpsRegiment, Ground, Region } from './types';

const SIZE = 20;
/** Where the objective is on every battlefield. */
export const CENTER: Point = { x: 10, y: 10 };

const near = (a: Point, b: Point, d: number) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= d;
/** The middle of each edge of the field, where reserves come on. */
const GATES: Point[] = [{ x: 10, y: 0 }, { x: 10, y: 1 }, { x: 10, y: 19 }, { x: 0, y: 10 }, { x: 1, y: 10 }, { x: 19, y: 10 }];

/**
 * The battlefield of a region. It keeps to what the 3D view can draw: one road
 * from west to east, one river from north to south, with a bridge where they meet.
 */
export const drawGround = ({ seed, woods, hills, houses, river }: Ground): Tile[][] => {
  const { next } = randomStream(seed * 7919);
  const below = (n: number) => Math.floor(next() * n);
  const field: Tile['terrain'][][] = Array.from({ length: SIZE }, () => Array<Tile['terrain']>(SIZE).fill('grass'));

  /** Scatters clumps of 3 to 6 tiles, clear of the objective and the gates. */
  const scatter = (clumps: number, terrain: Tile['terrain']) => {
    for (let i = 0; i < clumps; i++) {
      let at = { x: below(SIZE), y: below(SIZE) };
      for (let left = 3 + below(4); left > 0; left--) {
        const free = field[at.y]?.[at.x] === 'grass' && !near(at, CENTER, 1) && !GATES.some(g => near(g, at, 1));
        if (free) field[at.y][at.x] = terrain;
        at = next() < 0.5 ? { x: at.x + (next() < 0.5 ? 1 : -1), y: at.y } : { x: at.x, y: at.y + (next() < 0.5 ? 1 : -1) };
      }
    }
  };
  scatter(hills, 'mountain');
  scatter(woods, 'forest');

  if (river) {
    const west = river === 'west' ? 3 : 14;
    let x = west + below(3);
    for (let y = 0; y < SIZE; y++) {
      field[y][x] = 'river';
      const drift = next();
      if (drift < 0.25 && x > west) field[y][--x] = 'river';
      else if (drift > 0.75 && x < west + 2) field[y][++x] = 'river';
    }
  }

  // The road runs through the objective and wanders off to both sides.
  for (const way of [-1, 1]) {
    let y = CENTER.y;
    for (let x = CENTER.x + way; x >= 0 && x < SIZE; x += way) {
      if (field[y][x] !== 'river' && field[y][x - way] !== 'river' && x > 1 && x < SIZE - 2 && next() < 0.3) {
        y = Math.max(CENTER.y - 2, Math.min(CENTER.y + 2, y + (next() < 0.5 ? 1 : -1)));
      }
      field[y][x] = 'road';
    }
  }
  field[CENTER.y][CENTER.x] = 'capture_point';

  // Houses stand around the objective, wherever nothing else is.
  const around = field.flatMap((row, y) => row.map((terrain, x) => ({ x, y, terrain })))
    .filter(t => t.terrain === 'grass' && near(t, CENTER, 2));
  for (let i = 0; i < houses && around.length; i++) {
    const { x, y } = around.splice(below(around.length), 1)[0];
    field[y][x] = 'buildings';
  }
  return field.map((row, y) => row.map((terrain, x) => ({ x, y, terrain })));
};

/** The edge of the field that an army marching from one region to another comes on at. */
export const approach = (from: Region, to: Region): Facing => {
  const dx = from.x - to.x, dy = from.y - to.y;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';
};

const OPPOSITE: Record<Facing, Facing> = { north: 'south', south: 'north', east: 'west', west: 'east' };
export const opposite = (way: Facing) => OPPOSITE[way];

/** Turns a place seen by an attacker from the south, relative to the center, to the edge he really comes from. */
const turned = (across: number, back: number, edge: Facing): Point => {
  const [dx, dy] = { south: [across, back], north: [-across, -back], west: [-back, across], east: [back, -across] }[edge];
  return { x: CENTER.x + dx, y: CENTER.y + dy };
};

type Across = (nth: number) => number;
/** 0, -2, 2, -4, 4 and so on. */
const fromTheMiddle: Across = i => Math.ceil(i / 2) * 2 * (i % 2 ? -1 : 1);
/** Pairs left and right of the center, the first at this distance and each next one a step further. */
const inPairs = (first: number, step: number): Across => i => (first + Math.floor(i / 2) * step) * (i % 2 ? -1 : 1);

/** How far a regiment stands from the center line and behind the objective, as the attacker sees it. */
const ATTACK: Record<UnitType, [Across, number]> = {
  line_infantry: [fromTheMiddle, 7],
  light_infantry: [inPairs(3, 2), 6],
  cannon: [inPairs(1, 2), 8],
  hussars: [inPairs(8, -2), 8],
  chasseurs: [inPairs(7, -2), 8],
};
const DEFENCE: Record<UnitType, [Across, number]> = {
  line_infantry: [fromTheMiddle, 1],
  light_infantry: [inPairs(3, 2), 2],
  cannon: [inPairs(1, 2), -2],
  hussars: [inPairs(5, 1), -2],
  chasseurs: [inPairs(7, 1), -1],
};

/** Puts regiments on the field, each on the nearest dry and open tile to its place in the line. */
export const deploy = (
  map: Tile[][], regiments: CorpsRegiment[], owner: Side, attacks: boolean, edge: Facing, taken: Set<string>,
): Regiment[] => {
  const placed: Partial<Record<UnitType, number>> = {};
  const front = attacks ? opposite(edge) : edge;
  return regiments.map((r, index) => {
    const nth = placed[r.type] ?? 0;
    placed[r.type] = nth + 1;
    const [across, back] = (attacks ? ATTACK : DEFENCE)[r.type];
    const ideal = turned(across(nth), back, edge);
    const { x, y } = map.flat()
      .filter(t => t.terrain !== 'river' && t.terrain !== 'mountain' && !taken.has(`${t.x}:${t.y}`))
      .sort((a, b) => Math.hypot(a.x - ideal.x, a.y - ideal.y) - Math.hypot(b.x - ideal.x, b.y - ideal.y))[0];
    taken.add(`${x}:${y}`);
    return muster(r, owner, front, index, x, y);
  });
};

/** A campaign regiment as the battle knows it. */
export const muster = (r: CorpsRegiment, owner: Side, front: Facing, index = 0, x = 0, y = 0): Regiment => ({
  // Colours are only decoration, so they need not come from the battle's seed.
  ...createInitialRegiment(r.id, r.type, owner, x, y, index, () => ((index * 3 + owner) % 8) / 8, front),
  name: r.name,
  men: r.men,
});

/** Where the reserves of the attacker and of the defender come on. */
export const gate = (attacks: boolean, edge: Facing): Point => turned(0, attacks ? 9 : -9, edge);
