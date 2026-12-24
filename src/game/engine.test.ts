import { describe, expect, it } from 'vitest';
import { createSkirmish } from './battle';
import {
  calculateDamage, describeIdle, doctrineMen, DOCTRINES, findPath, generateMap, getTerrainDefenseBonus, idleRegiments, isFlankAttack, MIDDLE_ROW,
  getTerrainMpCost, getZoCStatus, isTargetInFiringLine, normalizeMapCode, randomMapCode, resolveAttack, UNIT_COSTS,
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

/** What an attack does on average, to the target and to the attacker. */
const averageAttack = (attacker: Regiment, defender: Regiment, terrain: Record<string, Tile['terrain']> = {}) => {
  const { map } = openField([attacker, defender], terrain);
  let damage = 0, counterDamage = 0;
  for (let i = 0; i < 4000; i++) {
    const result = resolveAttack(attacker, defender, map, random);
    damage += result.damage / 4000;
    counterDamage += result.counterDamage / 4000;
  }
  return { damage, counterDamage };
};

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
    expect(averageDamage(line, { ...target, isEntrenched: true })).toBeCloseTo(50.4, -1);
    expect(averageDamage(line, { ...target, isEntrenched: true }, 'buildings')).toBeCloseTo(8.5, 0);
  });

  it('gives cavalry no cover from buildings', () => {
    const cav = unit('c', 'hussars', 2, 5, 5, 'south');
    expect(averageDamage(line, cav, 'buildings')).toBeCloseTo(averageDamage(line, cav, 'grass'), -1);
  });

  it('rises from the side and from behind', () => {
    const facingNorth = { ...target, facing: 'north' as const };
    const hussar = (x: number, y: number) => unit('h', 'hussars', 1, x, y);
    const front = averageDamage(hussar(5, 4), facingNorth);
    expect(averageDamage(hussar(4, 4), facingNorth) / front).toBeCloseTo(1, 1); // the corner still belongs to the front
    expect(averageDamage(hussar(4, 5), facingNorth) / front).toBeCloseTo(2, 1);
    expect(averageDamage(hussar(5, 6), facingNorth) / front).toBeCloseTo(2, 1);
    expect(averageDamage(unit('l', 'line_infantry', 1, 5, 6), facingNorth)).toBeCloseTo(158.4 * 1.5, -1);
  });

  it.each([
    ['north', [0, -3], [3, -3], [-3, -3]], ['south', [0, 3], [3, 3], [-3, 3]],
    ['east', [3, 0], [3, 3], [3, -3]], ['west', [-3, 0], [-3, 3], [-3, -3]],
  ] as const)('counts a quarter of the circle as the front of a regiment facing %s', (facing, ...front) => {
    const isFront = (dx: number, dy: number) => front.some(([x, y]) => x === dx && y === dy);
    for (const dx of [-3, 0, 3]) for (const dy of [-3, 0, 3]) {
      if (dx || dy) expect(isFlankAttack({ x: 9, y: 9, facing }, 9 + dx, 9 + dy), `${dx}:${dy}`).toBe(!isFront(dx, dy));
    }
  });
});

describe('squares', () => {
  const square = unit('b', 'line_infantry', 2, 5, 5, 'north', { isBoxFormation: true });

  it('have no flank, and break the charge of any cavalry', () => {
    for (const type of ['hussars', 'chasseurs'] as const) {
      const charge = (y: number, target = square) => averageDamage(unit('h', type, 1, 5, y), target);
      expect(charge(4) / charge(4, { ...square, isBoxFormation: false })).toBeCloseTo(0.25, 1);
      expect(charge(6) / charge(4)).toBeCloseTo(1, 1);
    }
  });

  it('fire at half strength, except at cavalry', () => {
    const loose = { ...square, isBoxFormation: false };
    const at = (type: 'line_infantry' | 'hussars', from: Regiment) => averageDamage(from, unit('z', type, 1, 5, 4));
    expect(at('line_infantry', square) / at('line_infantry', loose)).toBeCloseTo(0.5, 1);
    expect(at('hussars', square) / at('hussars', loose)).toBeCloseTo(1, 1);
  });

  it('are the best target a cannon can wish for', () => {
    const gun = unit('c', 'cannon', 1, 5, 0);
    expect(averageDamage(gun, square) / averageDamage(gun, { ...square, isBoxFormation: false })).toBeCloseTo(2, 1);
  });

  it('answer chasseurs, although a line cannot', () => {
    const rider = unit('ch', 'chasseurs', 1, 5, 3);
    expect(averageAttack(rider, square).counterDamage).toBeGreaterThan(100);
    expect(averageAttack(rider, { ...square, isBoxFormation: false }).counterDamage).toBe(0);
  });
});

describe('the bayonet', () => {
  const line = unit('a', 'line_infantry', 1, 5, 6, 'north');
  const target = unit('b', 'line_infantry', 2, 5, 5, 'south');

  it('is used by line infantry against a neighbour, but not by a square or at a distance', () => {
    const { map } = openField([]);
    const bayonet = (attacker: Regiment) => resolveAttack(attacker, target, map, random).bayonet;
    expect(bayonet(line)).toBe(true);
    expect(bayonet({ ...line, y: 7 })).toBe(false);
    expect(bayonet({ ...line, isBoxFormation: true })).toBe(false);
    expect(bayonet(unit('l', 'light_infantry', 1, 5, 6))).toBe(false);
  });

  it('hits a fifth harder than a volley and is answered a tenth more weakly', () => {
    const { damage, counterDamage } = averageAttack(line, target);
    expect(damage).toBeCloseTo(158.4 * 1.2, -1);
    expect(counterDamage).toBeCloseTo(158.4 * 0.9, -1);
  });

  it('goes over earthworks and palisades, but not over the ground they stand on', () => {
    expect(averageAttack(line, { ...target, isEntrenched: true }).damage).toBeCloseTo(158.4 * 1.2, -1);
    expect(averageAttack(line, { ...target, isEntrenched: true }, { '5:5': 'buildings' }).damage).toBeCloseTo(180 * 1.2 * 0.48, -1);
    const gun = unit('c', 'cannon', 2, 5, 5, 'south');
    expect(averageAttack(line, { ...gun, isPalisaded: true }).damage).toBe(averageAttack(line, gun).damage);
  });

  it('is always answered, at half strength by a regiment caught in the flank', () => {
    const caught = averageAttack(line, { ...target, facing: 'north' });
    expect(caught.damage).toBeCloseTo(158.4 * 1.2 * 1.5, -1);
    expect(caught.counterDamage).toBeCloseTo(158.4 * 0.9 / 2, -1);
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
    expect(getZoCStatus(5, 5, unit('h', 'hussars', 1, 5, 6), wall)).toEqual({ canPass: true, takesDamage: true, shooters: [{ x: 4, y: 5 }, { x: 6, y: 5 }] });
  });

  it('makes rivers impassable to cannon', () => {
    const gun = unit('c', 'cannon', 1, 5, 9);
    expect(gun.maxMp).toBeLessThan(getTerrainMpCost('river'));
  });
});

describe('the roll call', () => {
  it('names the regiments that have done nothing, and what they could do', () => {
    const { regiments } = openField([
      unit('a', 'line_infantry', 1, 5, 6, 'north'), unit('moved', 'line_infantry', 1, 8, 6, 'north', { mp: 2 }),
      unit('dug', 'line_infantry', 1, 11, 6, 'north', { isEntrenched: true }), unit('held', 'cannon', 1, 14, 6, 'north', { holding: true }),
      unit('z', 'cannon', 2, 5, 4),
    ]);
    const idle = idleRegiments({ regiments }, 1);
    expect(idle.map(r => r.id)).toEqual(['a']);
    expect(describeIdle({ regiments }, idle[0])).toMatch(/can engage now: z/);
  });
});

describe('map codes', () => {
  it('always give the same map, whatever the seed of the battle', () => {
    const [one, two, other] = [createSkirmish(1, { mapCode: 'K7QM2X' }), createSkirmish(2, { mapCode: 'K7QM2X' }), createSkirmish(1, { mapCode: 'K7QM2Y' })];
    expect(two.map).toEqual(one.map);
    expect(two.regiments).toEqual(one.regiments);
    expect(two.rng).not.toBe(one.rng);
    expect(other.map).not.toEqual(one.map);
  });

  it('can be typed any way people like', () => {
    expect(normalizeMapCode(' k7q-m2x ')).toBe('K7QM2X');
    expect(randomMapCode(random)).toMatch(/^[A-Z2-9]{6}$/);
  });
});

describe('the armies to choose from', () => {
  it.each(Object.keys(DOCTRINES) as (keyof typeof DOCTRINES)[])('%s has room to deploy on every map, for both sides', doctrine => {
    for (let seed = 1; seed <= 50; seed++) {
      const { regiments, map } = createSkirmish(seed, { doctrines: { 1: doctrine, 2: doctrine } });
      expect(new Set(regiments.map(r => `${r.x}:${r.y}`)).size).toBe(regiments.length);
      expect(regiments.some(r => map[r.y][r.x].terrain === 'command_center')).toBe(false);
    }
    const men = createSkirmish(1, { doctrines: { 1: doctrine, 2: doctrine } }).regiments.reduce((sum, r) => sum + r.men, 0);
    expect(men).toBe(2 * doctrineMen(doctrine));
  });

  it('cost about the same', () => {
    const prices = Object.values(DOCTRINES).map(({ deploy }) => deploy.reduce((sum, [type]) => sum + UNIT_COSTS[type], 0));
    expect(Math.max(...prices) / Math.min(...prices)).toBeLessThan(1.03);
  });

  it('follow the nation, not the side', () => {
    const { regiments, terms } = createSkirmish(1, { nations: { 1: 'french', 2: 'british' } });
    expect(regiments.find(r => r.id === 'p1-li1')!.name).toBe('1st Voltigeurs');
    expect(regiments.find(r => r.id === 'p2-li1')!.name).toBe('1st Light Infantry');
    expect([terms.armies[1].name, terms.armies[2].name]).toEqual(['The French', 'The British']);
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
