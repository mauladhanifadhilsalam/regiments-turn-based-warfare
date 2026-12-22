import { describe, expect, it } from 'vitest';
import { createSkirmish } from './battle';
import {
  calculateDamage, findPath, generateMap, getTerrainDefenseBonus, MIDDLE_ROW,
  getTerrainMpCost, getZoCStatus, isTargetInFiringLine,
} from './engine';
import { randomStream } from './rng';
import { openField, unit } from './testUtils';
import { Regiment, Tile } from './types';

const random = randomStream(1).next;

const averageDamage = (attacker: Regiment, defender: Regiment, terrain: Tile['terrain'] = 'grass') => {
  let total = 0;
  for (let i = 0; i < 4000; i++) total += calculateDamage(attacker, defender, terrain, random);
  return total / 4000;
};

describe('terrain', () => {
  it.each([
    ['grass', 1, 0], ['road', 0.5, 0], ['forest', 1, 0.5], ['buildings', 1, 0.4], ['mountain', 2, 0.3],
    ['river', 3, -0.2], ['command_center', 1, 0.6], ['supply_node', 1, 0.3], ['capture_point', 1, -0.3],
  ] as const)('%s costs %d MP and gives %d defence', (terrain, mp, defence) => {
    expect(getTerrainMpCost(terrain)).toBe(mp);
    expect(getTerrainDefenseBonus(terrain)).toBe(defence);
  });
});

describe('damage', () => {
  const line = unit('a', 'line_infantry', 1, 5, 6, 'north');
  const target = unit('b', 'line_infantry', 2, 5, 5, 'south');

  it('is men x attack x (1 - defence), give or take 10%', () => {
    for (let i = 0; i < 500; i++) {
      const d = calculateDamage(line, target, 'grass', random);
      expect(d).toBeGreaterThanOrEqual(Math.floor(158.4 * 0.9));
      expect(d).toBeLessThanOrEqual(158.4 * 1.1);
    }
  });

  it('is cut hard by entrenchment and never drops below 5%', () => {
    expect(averageDamage(line, { ...target, isEntrenched: true })).toBeCloseTo(77.4, -1);
    expect(averageDamage(line, { ...target, isEntrenched: true }, 'buildings')).toBeCloseTo(8.5, 0);
  });

  it('gives cavalry no cover from buildings', () => {
    const cav = unit('c', 'hussars', 2, 5, 5, 'south');
    expect(averageDamage(line, cav, 'buildings')).toBeCloseTo(averageDamage(line, cav, 'grass'), -1);
  });

  it('rises from behind, but not from the side', () => {
    const facingNorth = { ...target, facing: 'north' as const };
    const hussar = (x: number, y: number) => unit('h', 'hussars', 1, x, y);
    const front = averageDamage(hussar(5, 4), facingNorth);
    expect(averageDamage(hussar(4, 5), facingNorth) / front).toBeCloseTo(1, 1);
    expect(averageDamage(hussar(5, 6), facingNorth) / front).toBeCloseTo(2, 1);
    expect(averageDamage(unit('l', 'line_infantry', 1, 5, 6), facingNorth)).toBeCloseTo(158.4 * 1.5, -1);
  });

  it('gives a box formation no rear, and breaks a hussar charge on it', () => {
    const box = { ...target, facing: 'north' as const, isBoxFormation: true };
    const shot = (y: number) => averageDamage(unit('l', 'line_infantry', 1, 5, y), box);
    expect(shot(6) / shot(4)).toBeCloseTo(1, 1);
    const charge = (y: number) => averageDamage(unit('h', 'hussars', 1, 5, y), box);
    expect(charge(4) / averageDamage(unit('h', 'hussars', 1, 5, 4), { ...box, isBoxFormation: false })).toBeCloseTo(0.25, 1);
    expect(charge(6) / charge(4)).toBeCloseTo(1, 1);
  });

  it('halves the fire of a box formation', () => {
    expect(averageDamage({ ...line, isBoxFormation: true }, target) / averageDamage(line, target)).toBeCloseTo(0.5, 1);
  });
});

describe('firing line', () => {
  it('limits line infantry to a three-tile lane in front', () => {
    const line = unit('a', 'line_infantry', 1, 5, 5, 'north');
    expect(isTargetInFiringLine(line, 5, 3)).toBe(true);
    expect(isTargetInFiringLine(line, 6, 4)).toBe(true);
    expect(isTargetInFiringLine(line, 7, 3)).toBe(false);
    expect(isTargetInFiringLine(line, 5, 6)).toBe(false);
  });

  it('is all round for box formation and other arms, and a cone for palisaded cannon', () => {
    expect(isTargetInFiringLine(unit('a', 'line_infantry', 1, 5, 5, 'north', { isBoxFormation: true }), 5, 6)).toBe(true);
    expect(isTargetInFiringLine(unit('l', 'light_infantry', 1, 5, 5, 'north'), 5, 6)).toBe(true);
    const gun = unit('c', 'cannon', 1, 5, 9, 'north', { isPalisaded: true });
    expect(isTargetInFiringLine(gun, 8, 6)).toBe(true);
    expect(isTargetInFiringLine(gun, 9, 6)).toBe(false);
  });
});

describe('movement', () => {
  it('goes in four directions, so a diagonal neighbour is two steps away', () => {
    const u = unit('a', 'line_infantry', 1, 5, 5);
    const s = openField([u]);
    expect(findPath(u, { x: 6, y: 6 }, u, s.regiments, s.map)).toMatchObject({ cost: 2 });
  });

  it('lets cavalry through a gap between line infantry at a price, and stops infantry', () => {
    const wall = [unit('l', 'line_infantry', 2, 4, 5), unit('r', 'line_infantry', 2, 6, 5)];
    expect(getZoCStatus(5, 5, unit('i', 'light_infantry', 1, 5, 6), wall)).toEqual({ canPass: false, takesDamage: false });
    expect(getZoCStatus(5, 5, unit('h', 'hussars', 1, 5, 6), wall)).toEqual({ canPass: true, takesDamage: true });
  });

  it('makes rivers impassable to cannon', () => {
    const gun = unit('c', 'cannon', 1, 5, 9);
    expect(gun.maxMp).toBeLessThan(getTerrainMpCost('river'));
  });
});

describe('starting position', () => {
  it('has 13 regiments a side, two command centres, one capture point and three supply nodes', () => {
    const s = createSkirmish(7);
    const count = (t: Tile['terrain']) => s.map.flat().filter(tile => tile.terrain === t).length;
    expect(s.regiments.filter(r => r.owner === 1)).toHaveLength(13);
    expect(s.regiments.filter(r => r.owner === 2)).toHaveLength(13);
    expect(new Set(s.regiments.map(r => `${r.x}:${r.y}`)).size).toBe(26);
    expect([count('command_center'), count('capture_point'), count('supply_node')]).toEqual([2, 1, 3]);
    expect(generateMap(random)).toHaveLength(20);
  });

  it('gives both sides the same ground and the same army, mirrored around the middle row', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { map, regiments, terms } = createSkirmish(seed);
      for (let y = 1; y < MIDDLE_ROW; y++) {
        expect(map[y].map(t => t.terrain)).toEqual(map[2 * MIDDLE_ROW - y].map(t => t.terrain));
      }
      expect(terms.objectives.map(o => o.y)).toEqual([MIDDLE_ROW]);
      const army = (owner: number) => regiments.filter(r => r.owner === owner);
      expect(army(1).map(r => [r.type, r.x, 2 * MIDDLE_ROW - r.y])).toEqual(army(2).map(r => [r.type, r.x, r.y]));
      // One road from west to east, which is all the 3D view can draw.
      for (let x = 0; x < 20; x++) expect(map.filter(row => row[x].terrain === 'road').length).toBeLessThanOrEqual(1);
    }
  });
});
