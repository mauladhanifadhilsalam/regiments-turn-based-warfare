import { describe, expect, it } from 'vitest';
import { borders, chartOf } from './chart';
import { HUNDRED_DAYS } from './hundredDays';

const { regions, links } = HUNDRED_DAYS;
const chart = chartOf(HUNDRED_DAYS);
const tile = ({ x, y }: { x: number; y: number }) => chart.tiles[y][x];

describe('the campaign map in tiles', () => {
  it('is a full grid', () => {
    expect(chart.tiles).toHaveLength(chart.height);
    for (const row of chart.tiles) expect(row).toHaveLength(chart.width);
  });

  it('puts every town in its own region, and every depot on a command center', () => {
    for (const r of regions) {
      expect(tile(chart.towns[r.id]).region).toBe(r.id);
      expect(tile(chart.towns[r.id]).terrain).toBe(r.depot ? 'command_center' : 'buildings');
    }
  });

  it('makes every region one connected patch', () => {
    for (const { id } of regions) {
      const all = chart.tiles.flatMap((row, y) => row.flatMap((t, x) => (t.region === id ? [`${x}:${y}`] : [])));
      const reached = new Set([`${chart.towns[id].x}:${chart.towns[id].y}`]);
      for (const at of reached) {
        const [x, y] = at.split(':').map(Number);
        for (const next of [`${x + 1}:${y}`, `${x - 1}:${y}`, `${x}:${y + 1}`, `${x}:${y - 1}`]) if (all.includes(next)) reached.add(next);
      }
      expect(all.filter(t => !reached.has(t)), id).toEqual([]);
    }
  });

  it('gives corps places in their own region, where they cover neither the town nor each other', () => {
    for (const { id } of regions) {
      const covered = chart.places[id].flatMap(({ x, y }) => [{ x, y }, { x: x + 1, y }]);
      expect(new Set(covered.map(p => `${p.x}:${p.y}`)).size).toBe(covered.length);
      for (const p of covered) {
        expect(tile(p)?.region, id).toBe(id);
        expect(p).not.toEqual(chart.towns[id]);
      }
    }
  });

  it('draws one road for every link, only through the two regions it joins', () => {
    expect(chart.roads.map(r => r.between)).toEqual(links.map(l => l.between));
    for (const { between: [a, b], path, track } of chart.roads) {
      expect(path[0]).toEqual(chart.towns[a]);
      expect(path[path.length - 1]).toEqual(chart.towns[b]);
      const on = path.map(p => tile(p).region);
      // First one region and then the other: a road that came back would look like two.
      expect(on.lastIndexOf(a) + 1, `${a}-${b}`).toBe(on.indexOf(b));
      expect(on.every(r => r === a || r === b)).toBe(true);
      if (!track) for (const p of path.slice(1, -1)) expect(tile(p).terrain).toBe('road');
    }
  });

  it('never lets two roads share a tile, which would look like a crossroads', () => {
    const tiles = chart.roads.flatMap(r => r.path.slice(1, -1).map(p => `${p.x}:${p.y}`));
    expect(new Set(tiles).size).toBe(tiles.length);
  });

  it('knows where a region ends', () => {
    expect(borders(chart, 0, 0)).toEqual(tile({ x: 0, y: 0 }).region ? expect.objectContaining({ north: true, west: true }) : expect.anything());
    const { x, y } = chart.towns.genappe;
    expect(borders(chart, x, y)).toEqual({ north: false, west: false, south: false, east: false });
  });
});
