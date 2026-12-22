import { describe, expect, it } from 'vitest';
import { createBattle, getResult } from '../game/battle';
import { applyCommands } from '../game/commands';
import { SCENARIOS } from './index';

describe.each(SCENARIOS.map(s => [s.terms.id, s] as const))('%s', (_, scenario) => {
  const setup = scenario.setup(1);
  const { terms, map, regiments, reserves } = setup;

  it('has a square map with every objective on it', () => {
    expect(map).toHaveLength(20);
    for (const [y, row] of map.entries()) {
      expect(row).toHaveLength(20);
      for (const [x, tile] of row.entries()) expect(tile).toMatchObject({ x, y });
    }
    const points = map.flat().filter(t => t.terrain === 'capture_point').map(t => `${t.x}:${t.y}`).sort();
    expect(points).toEqual(terms.objectives.map(o => `${o.x}:${o.y}`).sort());
  });

  it('can be drawn in 3D: one road tile per column at most', () => {
    for (let x = 0; x < 20; x++) expect(map.filter(row => row[x].terrain === 'road').length).toBeLessThanOrEqual(1);
  });

  it('starts every regiment on its own tile, with its own id', () => {
    expect(new Set(regiments.map(r => `${r.x}:${r.y}`)).size).toBe(regiments.length);
    // A random map may put the river under a regiment. A drawn one should not.
    if (terms.id !== 'skirmish') for (const r of regiments) expect(map[r.y][r.x].terrain).not.toBe('river');
    const ids = [...regiments, ...reserves[1].map(r => r.regiment), ...reserves[2].map(r => r.regiment)].map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('lets every reserve come on when it is due', () => {
    let state = createBattle(setup);
    for (const side of [1, 2] as const) if (reserves[side].length) expect(terms.armies[side].entry).not.toBeNull();
    while (!state.winner && state.turn <= 6) {
      for (const { regiment, arrives } of state.reserves[state.currentPlayer]) {
        if (arrives > state.turn) continue;
        const { newState, error } = applyCommands(state, `spawn ${regiment.id}`);
        expect(error).toBeNull();
        state = newState;
      }
      state = applyCommands(state, 'end').newState;
    }
    if (!state.winner) expect([...state.reserves[1], ...state.reserves[2]]).toEqual([]);
  });

  it('ends on time if nobody does anything', () => {
    if (terms.turnLimit === null) return;
    let state = createBattle(setup);
    for (let i = 0; i < terms.turnLimit * 2; i++) {
      expect(state.winner).toBeNull();
      state = applyCommands(state, 'end').newState;
    }
    expect(getResult(state)).toMatchObject({ ending: 'time', winner: terms.attacker === null ? 'draw' : terms.attacker === 1 ? 2 : 1 });
  });
});

it('The Two Farms is the same for both sides', () => {
  const { map, regiments, reserves } = SCENARIOS.find(s => s.terms.id === 'meeting')!.setup(1);
  for (const t of map.flat()) expect(map[19 - t.y][19 - t.x].terrain).toBe(t.terrain);
  const side = (owner: number) => regiments.filter(r => r.owner === owner);
  expect(side(1).map(r => [r.type, 19 - r.x, 19 - r.y])).toEqual(side(2).map(r => [r.type, r.x, r.y]));
  expect(reserves[1].map(r => [r.regiment.type, r.arrives])).toEqual(reserves[2].map(r => [r.regiment.type, r.arrives]));
});
