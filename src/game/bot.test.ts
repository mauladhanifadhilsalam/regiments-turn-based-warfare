import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../scenarios';
import { createBattle, createSkirmish, getResult, shareLost } from './battle';
import { botTurn, playBotTurn } from './bot';
import { applyCommands } from './commands';
import { addOdds, autoResolve, tryBattle } from './resolve';
import { find, openField, scenarioField, unit } from './testUtils';
import { GameState } from './types';

/** Plays one bot turn and keeps the orders it gave. */
const watch = (state: GameState) => {
  const orders: string[] = [], errors: string[] = [];
  const turn = botTurn(state);
  for (let step = turn.next(); step.done !== true; step = turn.next(state)) {
    const { newState, error } = applyCommands(state, step.value);
    orders.push(step.value);
    if (error) errors.push(`${step.value}: ${error}`);
    state = newState;
  }
  return { state, orders, errors };
};

describe('the bot', () => {
  it.each(SCENARIOS.map(s => [s.terms.id, s] as const))('plays %s to the end with orders that are never refused', (_, scenario) => {
    for (const seed of [1, 2, 3]) {
      let state = createBattle(scenario.setup(seed));
      while (state.winner === null && state.turn < 100) {
        const { currentPlayer, turn } = state;
        const played = watch(state);
        expect(played.errors).toEqual([]);
        state = played.state;
        // It always hands over the turn, unless the battle is over.
        if (state.winner === null) expect([state.currentPlayer, state.turn]).not.toEqual([currentPlayer, turn]);
      }
      expect(getResult(state)).not.toBeNull();
    }
  });

  it('plays the same battle the same way', () => {
    const battle = () => autoResolve(createBattle(SCENARIOS[1].setup(7)));
    expect(battle()).toEqual(battle());
  });

  it('does not touch the battle it is given', () => {
    const state = createSkirmish(3);
    const before = structuredClone(state);
    playBotTurn(state);
    expect(state).toEqual(before);
  });

  it('beats an army that does nothing, from either side', () => {
    for (const { terms, setup } of SCENARIOS.filter(s => s.terms.turnLimit !== null)) {
      for (const side of [1, 2] as const) {
        let state = createBattle(setup(5));
        while (state.winner === null) state = state.currentPlayer === side ? playBotTurn(state) : applyCommands(state, 'end').newState;
        expect([terms.id, side, state.winner]).toEqual([terms.id, side, side]);
      }
    }
  });

  it('walks into an open enemy command centre', () => {
    const s = openField([unit('a', 'hussars', 1, 10, 4), unit('b', 'line_infantry', 2, 2, 10)]);
    expect(watch(s).state).toMatchObject({ winner: 1, ending: 'command_center' });
  });

  it('puts a regiment on its own command centre when cavalry could reach it', () => {
    const s = openField([unit('a', 'line_infantry', 1, 9, 18), unit('b', 'hussars', 2, 10, 13)]);
    expect(find(watch(s).state, 'a')).toMatchObject({ x: 10, y: 19 });
  });

  it('takes the shot that breaks the enemy', () => {
    const s = scenarioField([unit('a', 'cannon', 1, 5, 12), unit('b', 'line_infantry', 2, 5, 8, 'south', { men: 590 }), unit('c', 'line_infantry', 2, 15, 3)]);
    const nearly = { ...s, roster: s.roster.map(r => (r.id === 'b' ? { ...r, men: 1600 } : r)) };
    expect(shareLost(nearly, 2)).toBeLessThan(0.4);
    expect(watch(nearly).state).toMatchObject({ winner: 1, ending: 'broke' });
  });

  it('climbs out of its earthworks to march', () => {
    const s = openField([unit('a', 'hussars', 1, 10, 4, 'north', { isEntrenched: true }), unit('b', 'line_infantry', 2, 2, 10)]);
    expect(watch(s)).toMatchObject({ orders: ['ent a', 'mv a 10:1'], state: { winner: 1 } });
  });

  it('charges a dug-in enemy with the bayonet rather than shoot at him', () => {
    const s = scenarioField([unit('a', 'line_infantry', 1, 10, 12), unit('b', 'line_infantry', 2, 10, 10, 'south', { isEntrenched: true, men: 700 })]);
    expect(watch(s).orders.slice(0, 2)).toEqual(['mv a 10:11', 'eg a b']);
  });

  it('brings on reserves when they are due and raises regiments for supply', () => {
    expect(watch({ ...createBattle(SCENARIOS[1].setup(1)), turn: 2 }).orders).toEqual(expect.arrayContaining(['spawn p1-l3', 'spawn p1-c1']));
    expect(watch({ ...createSkirmish(1), supply: { 1: 300, 2: 0 } }).orders).toContain('spawn line_infantry');
  });
});

describe('auto-resolve', () => {
  it('ends exactly like the same two bots playing turn by turn', () => {
    const start = playBotTurn(playBotTurn(createBattle(SCENARIOS[2].setup(4))));
    let state = start;
    while (state.winner === null) state = watch(state).state;
    expect(getResult(autoResolve(start))).toEqual(getResult(state));
  });

  it('leaves a finished battle alone', () => {
    const over = applyCommands(createSkirmish(1), 'withdraw').newState;
    expect(autoResolve(over)).toBe(over);
  });

  it('gives the same odds in one go or in parts', () => {
    const start = createBattle(SCENARIOS[3].setup(1));
    const whole = tryBattle(start, 6), parts = addOdds(tryBattle(start, 4), tryBattle(start, 2, 4));
    expect(whole.wins[1] + whole.wins[2] + whole.draws).toBe(6);
    expect(parts).toMatchObject({ battles: 6, wins: whole.wins, draws: whole.draws });
    expect(parts.lost[1]).toBeCloseTo(whole.lost[1]);
  });

  it('sees a hopeless battle for what it is', () => {
    const lines = [4, 6, 8, 10, 12, 14].map((x, i) => unit(`a${i}`, 'line_infantry', 1, x, 13));
    const odds = tryBattle(scenarioField([...lines, unit('b', 'line_infantry', 2, 9, 5)]), 10);
    expect(odds.wins).toEqual({ 1: 10, 2: 0 });
  });
});
