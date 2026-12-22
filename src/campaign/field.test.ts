import { describe, expect, it } from 'vitest';
import { createBattle } from '../game/battle';
import { Facing, Side } from '../game/types';
import { approach, CENTER, drawGround } from './field';
import { HUNDRED_DAYS, orderOfBattle } from './hundredDays';
import { battleSetup, createCampaign, RULES } from './rules';
import { Campaign, Participant } from './types';

const { regions, links } = HUNDRED_DAYS;

describe.each(regions.map(r => [r.id, r] as const))('the battlefield of %s', (id, region) => {
  const map = drawGround(region.ground);

  it('can be drawn in 3D: one road tile and at most one river, from edge to edge', () => {
    for (let x = 0; x < 20; x++) expect(map.filter(row => row[x].terrain === 'road').length).toBeLessThanOrEqual(1);
    // Where the road crosses the river, its bridge takes the place of the water.
    const dry = map.filter(row => row.every(t => t.terrain !== 'river'));
    expect(dry).toHaveLength(region.ground.river ? 1 : 20);
    expect(map.flat().filter(t => t.terrain === 'capture_point')).toEqual([{ ...CENTER, terrain: 'capture_point' }]);
  });

  it('has a place for two large armies from every side, and always looks the same', () => {
    const state = createCampaign(1);
    for (const n of links.filter(l => l.between.includes(id)).map(l => l.between.find(r => r !== id)!)) {
      const fight = (attacker: Side): Campaign => {
        const who = (side: Side, from: string): Participant[] => state.corps.filter(c => c.side === side).slice(0, 3).map(c => ({ corps: c.id, from }));
        return { ...state, pending: { kind: 'battle', region: id, attacker, attackers: who(attacker, n), defenders: who(attacker === 1 ? 2 : 1, id), seed: 1 } };
      };
      for (const attacker of [1, 2] as const) {
        const { map: field, regiments, reserves } = createBattle(battleSetup(fight(attacker)));
        expect(field.flat().map(t => t.terrain)).toEqual(map.flat().map(t => t.terrain));
        expect(new Set(regiments.map(r => `${r.x}:${r.y}`)).size).toBe(regiments.length);
        for (const r of regiments) expect(['river', 'mountain']).not.toContain(field[r.y][r.x].terrain);
        for (const side of [1, 2]) expect(regiments.filter(r => r.owner === side).length).toBeLessThanOrEqual(RULES.deployed);
        expect(reserves[1].length + reserves[2].length).toBeGreaterThan(0);
        // Nobody starts within reach of the objective but the defender.
        for (const r of regiments.filter(r => r.owner === attacker)) expect(Math.max(Math.abs(r.x - CENTER.x), Math.abs(r.y - CENTER.y))).toBeGreaterThan(2);
      }
    }
  });
});

describe('the operation', () => {
  it('has roads between regions that exist, and corps in them', () => {
    const ids = regions.map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { between } of links) for (const end of between) expect(ids).toContain(end);
    for (const c of orderOfBattle()) for (const at of c.at ? [c.at] : c.arrives!.at) expect(ids).toContain(at);
    for (const side of [1, 2] as const) expect(ids).toContain(HUNDRED_DAYS.sides[side].goal);
  });

  it('gives every regiment its own id and name', () => {
    const all = orderOfBattle().flatMap(c => c.regiments);
    expect(new Set(all.map(r => r.id)).size).toBe(all.length);
    expect(new Set(all.map(r => r.name)).size).toBe(all.length);
  });

  it('lets an army come on from where it marched', () => {
    const at = (id: string) => regions.find(r => r.id === id)!;
    const from = (a: string, b: string): Facing => approach(at(a), at(b));
    expect(from('beaumont', 'charleroi')).toBe('south');
    expect(from('genappe', 'quatre-bras')).toBe('north');
    expect(from('namur', 'ligny')).toBe('east');
  });
});
