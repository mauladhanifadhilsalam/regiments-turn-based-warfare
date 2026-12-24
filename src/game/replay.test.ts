import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyCommands } from './commands';
import { createSkirmish } from './battle';
import { isTargetInFiringLine } from './engine';
import { computeReach } from './reach';
import { randomStream } from './rng';
import { GameState } from './types';

/** Plays a scrappy battle with random legal-looking orders and returns every order given. */
const playRandomly = (seed: number, turns: number) => {
  const random = randomStream(seed ^ 0xbad).next;
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  const orders: string[] = [];
  let state = createSkirmish(seed);
  const order = (cmd: string) => {
    orders.push(cmd);
    state = applyCommands(state, cmd).newState;
  };
  while (!state.winner && state.turn <= turns) {
    for (const { id } of state.regiments.filter(r => r.owner === state.currentPlayer)) {
      const target = () => {
        const u = state.regiments.find(r => r.id === id);
        return u && state.regiments.find(e => e.owner !== u.owner && Math.max(Math.abs(e.x - u.x), Math.abs(e.y - u.y)) <= u.range && isTargetInFiringLine(u, e.x, e.y));
      };
      const first = target();
      if (first) order(`eg ${id} ${first.id}`);
      const u = state.regiments.find(r => r.id === id);
      if (!u || state.winner) continue;
      const forward = [...computeReach(u, state).cost.keys()].map(k => ({ x: k % 20, y: Math.floor(k / 20) }))
        .filter(t => (u.owner === 1 ? t.y <= u.y : t.y >= u.y));
      if (!first && forward.length > 1) {
        const to = pick(forward);
        order(`mv ${id} ${to.x}:${to.y}`);
      }
      if (random() < 0.2) order(pick([`ent ${id}`, `box ${id}`, `pal ${id}`, `rtr ${id}`]));
    }
    order(pick(['spawn line infantry', 'spawn hussars', 'spawn cannon']));
    order('end');
  }
  return { orders, state };
};

const replay = (seed: number, orders: string[]) =>
  orders.reduce<GameState>((s, cmd) => applyCommands(s, cmd).newState, createSkirmish(seed));

describe('replay', () => {
  beforeEach(() => {
    const forbidden = () => { throw new Error('the rules must not use the clock or Math.random'); };
    vi.spyOn(Math, 'random').mockImplementation(forbidden);
    vi.spyOn(Date, 'now').mockImplementation(forbidden);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it.each([1, 2, 3, 4, 5])('gives the same battle for the same seed and orders (seed %d)', seed => {
    const { orders, state } = playRandomly(seed, 25);
    expect(state.regiments.length).toBeLessThan(26 + state.tally[1].raised + state.tally[2].raised); // people actually fought
    expect(replay(seed, orders)).toEqual(state);
  });

  it('survives being saved and loaded half way', () => {
    const { orders, state } = playRandomly(6, 25);
    const half = Math.floor(orders.length / 2);
    const saved = JSON.parse(JSON.stringify(replay(6, orders.slice(0, half)))) as GameState;
    expect(orders.slice(half).reduce<GameState>((s, cmd) => applyCommands(s, cmd).newState, saved)).toEqual(state);
  });

  it('gives different maps for different seeds', () => {
    expect(createSkirmish(1).map).not.toEqual(createSkirmish(2).map);
    expect(createSkirmish(1)).toEqual(createSkirmish(1));
  });

  it('never reuses the id of a reinforcement', () => {
    const { orders } = playRandomly(3, 25);
    const ids = new Set<string>();
    let s = createSkirmish(3), raised = 0;
    for (const cmd of orders) {
      s = applyCommands(s, cmd).newState;
      if (s.tally[1].raised + s.tally[2].raised > raised) { raised += 1; ids.add(s.regiments.at(-1)!.id); }
    }
    expect(raised).toBeGreaterThan(0);
    expect(ids.size).toBe(raised);
  });
});
