import { randomStream } from '../game/rng';
import { Point, Tile } from '../game/types';
import { WATERS } from './hundredDays';
import { Operation, Region } from './types';

/*
 * The campaign map as tiles, like a battlefield. Corps still march from region
 * to region: every region is a patch of tiles around its town. The tiles only
 * show what the rules already know, so nothing here can change an operation.
 */

export interface ChartTile {
  terrain: Tile['terrain'];
  /** The region it belongs to, or null beyond the edge of the operation. */
  region: string | null;
}

export interface Road {
  between: [string, string];
  track: boolean;
  /** Its tiles, from the first town to the second. */
  path: Point[];
}

export interface Chart {
  width: number;
  height: number;
  /** By row, then by column. */
  tiles: ChartTile[][];
  roads: Road[];
  towns: { [region: string]: Point };
  /** Where corps stand in a region, the first one first. Each place is two tiles wide, and this is the left one. */
  places: { [region: string]: Point[] };
}

/** Tiles between two regions that are one step apart on the map. */
const STEP = { x: 3.5, y: 2 };
const MARGIN = { left: 3, right: 4, top: 1, bottom: 3 };
/** Corps stand in two columns with the town and the road to the south between them. */
const PLACES: Point[] = [1, 0, 2].flatMap(y => [{ x: -2, y }, { x: 1, y }]);
/** How far a region reaches from its town where there is no neighbour, as a share of the way to one. */
const REACH = 1.06;

/** The straight line between two tiles. */
const line = (a: Point, b: Point): Point[] => {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: Math.round(a.x + ((b.x - a.x) * i) / steps),
    y: Math.round(a.y + ((b.y - a.y) * i) / steps),
  }));
};

const draw = ({ regions, links }: Operation): Chart => {
  const left = Math.min(...regions.map(r => r.x)), top = Math.min(...regions.map(r => r.y));
  const spot = ({ x, y }: Point): Point => ({ x: Math.round((x - left) * STEP.x) + MARGIN.left, y: Math.round((y - top) * STEP.y) + MARGIN.top });
  const towns = Object.fromEntries(regions.map(r => [r.id, spot(r)]));
  const width = Math.max(...regions.map(r => towns[r.id].x)) + MARGIN.right;
  const height = Math.max(...regions.map(r => towns[r.id].y)) + MARGIN.bottom;
  const inside = ({ x, y }: Point) => x >= 0 && y >= 0 && x < width && y < height;

  // A region is what lies nearest to its town. The middle of the patch is a little south of it, where the corps stand.
  const distance = (at: Point, town: Point) => Math.hypot((at.x - town.x) / 7, (at.y - town.y - 0.75) / 4.5);
  const tiles: ChartTile[][] = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => {
    const [near] = regions.map(r => ({ id: r.id, far: distance({ x, y }, towns[r.id]) })).sort((a, b) => a.far - b.far);
    return { terrain: 'grass', region: near.far <= REACH ? near.id : null };
  }));
  // Where the map ends, single tiles that stick out would look like something that matters.
  const beside = (x: number, y: number) => [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([dx, dy]) => tiles[y + dy]?.[x + dx]?.region).length;
  tiles.forEach((row, y) => row.forEach((t, x) => { if (t.region && beside(x, y) < 2) t.region = null; }));
  const places = Object.fromEntries(regions.map(({ id }) => [id, PLACES.map(p => ({ x: towns[id].x + p.x, y: towns[id].y + p.y }))]));
  for (const { id } of regions) for (const { x, y } of places[id]) for (const wide of [0, 1]) tiles[y][x + wide].region = id;

  // A road only runs through the two regions that it joins, or the map would show ways that do not exist.
  const roads = links.map(({ between: [a, b], track = false }): Road => {
    const path = line(towns[a], towns[b]);
    path.forEach((p, i) => { if (![a, b].includes(tiles[p.y][p.x].region!)) tiles[p.y][p.x].region = i < path.length / 2 ? a : b; });
    return { between: [a, b], track, path };
  });

  for (const course of WATERS) {
    course.slice(1).forEach((to, i) => line(spot(course[i]), spot(to)).filter(inside).forEach(p => { tiles[p.y][p.x].terrain = 'river'; }));
  }
  for (const { track, path } of roads) if (!track) for (const p of path) tiles[p.y][p.x].terrain = 'road';
  for (const r of regions) scatter(tiles, r, towns[r.id]);
  return { width, height, tiles, roads, towns, places };
};

/** Shows the ground of a region: the more woods, hills and houses its battlefield has, the more there are here. */
const scatter = (tiles: ChartTile[][], { id, ground, depot }: Region, town: Point) => {
  const { next } = randomStream(ground.seed * 104729);
  const size = tiles.flat().filter(t => t.region === id).length;
  const free = tiles.flatMap((row, y) => row.flatMap((t, x) => (t.region === id && t.terrain === 'grass' ? [{ x, y }] : [])));
  const take = (count: number, terrain: ChartTile['terrain'], near: (p: Point) => number) => {
    for (const p of free.map(p => ({ p, order: near(p) + next() * 3 })).sort((a, b) => a.order - b.order).slice(0, count).map(o => o.p)) {
      tiles[p.y][p.x].terrain = terrain;
      free.splice(free.indexOf(p), 1);
    }
  };
  const from = (a: Point) => (p: Point) => Math.hypot(p.x - a.x, p.y - a.y);
  const somewhere = () => free[Math.floor(next() * free.length)] ?? town;
  take(Math.max(0, ground.houses - 2), 'buildings', from(town));
  for (let clump = 0; clump < 2; clump++) {
    take(Math.round((size * ground.woods) / 60), 'forest', from(somewhere()));
    take(Math.round((size * ground.hills) / 80), 'mountain', from(somewhere()));
  }
  tiles[town.y][town.x].terrain = depot ? 'command_center' : 'buildings';
};

const charts = new WeakMap<Operation, Chart>();
/** The map of an operation. It is always the same, so it is drawn once. */
export const chartOf = (operation: Operation): Chart => {
  let chart = charts.get(operation);
  if (!chart) charts.set(operation, (chart = draw(operation)));
  return chart;
};

/** The sides of a tile where another region begins. */
export const borders = ({ tiles }: Chart, x: number, y: number): { north: boolean; west: boolean; south: boolean; east: boolean } => {
  const own = tiles[y][x].region;
  const differs = (dx: number, dy: number) => (tiles[y + dy]?.[x + dx]?.region ?? null) !== own;
  return { north: differs(0, -1), west: differs(-1, 0), south: differs(0, 1), east: differs(1, 0) };
};
