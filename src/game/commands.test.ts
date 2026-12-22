import { describe, expect, it } from 'vitest';
import { applyCommands, processEndTurn } from './commands';
import { find, openField, unit } from './testUtils';
import { GameState } from './types';

/** Runs commands that are expected to succeed. */
const ok = (state: GameState, ...cmds: string[]) => cmds.reduce((s, c) => {
  const r = applyCommands(s, c);
  expect(r.error, c).toBeNull();
  return r.newState;
}, state);

const errorOf = (state: GameState, cmd: string) => applyCommands(state, cmd).error;

describe('mv', () => {
  it('marches along the cheapest path and turns to face the way it went', () => {
    const s = ok(openField([unit('a', 'line_infantry', 1, 5, 5), unit('z', 'cannon', 2, 0, 0)]), 'mv a 7:5');
    expect(find(s, 'a')).toMatchObject({ x: 7, y: 5, mp: 1, facing: 'east' });
  });

  it('refuses routes that cost more than the MP left', () => {
    expect(errorOf(openField([unit('a', 'line_infantry', 1, 5, 5)]), 'mv a 9:5')).toMatch(/Insufficient MP/);
  });

  it('ends entrenchment, and is refused in box formation or behind palisades', () => {
    const s = openField([
      unit('a', 'line_infantry', 1, 5, 5, 'north', { isEntrenched: true }),
      unit('b', 'line_infantry', 1, 8, 5, 'north', { isBoxFormation: true }),
      unit('c', 'cannon', 1, 11, 5, 'north', { isPalisaded: true }),
      unit('z', 'cannon', 2, 0, 0),
    ]);
    expect(find(ok(s, 'mv a 5:4'), 'a')!.isEntrenched).toBe(false);
    expect(errorOf(s, 'mv b 8:4')).toMatch(/box/);
    expect(errorOf(s, 'mv c 11:4')).toMatch(/palisaded/);
  });

  it('costs cavalry 15% of its men to slip through a gap in the line', () => {
    const s = ok(openField([
      unit('h', 'hussars', 1, 5, 6), unit('l', 'line_infantry', 2, 4, 5), unit('r', 'line_infantry', 2, 6, 5),
    ]), 'mv h 5:4');
    expect(find(s, 'h')).toMatchObject({ x: 5, y: 4, men: 340 });
  });

  it('takes supply nodes and the capture point it stops on, and wins on the enemy command centre', () => {
    const s = openField([unit('h', 'hussars', 1, 10, 12), unit('z', 'cannon', 2, 0, 0)], { '10:11': 'supply_node' });
    expect(ok(s, 'mv h 10:11').map[11][10].owner).toBe(1);
    expect(ok(s, 'mv h 10:10')).toMatchObject({ capturePointOwner: 1, capturePointTurns: 0 });
    expect(ok(openField([unit('h', 'hussars', 1, 10, 2), unit('z', 'cannon', 2, 0, 0)]), 'mv h 10:0').winner).toBe(1);
  });
});

describe('eg', () => {
  const duel = () => openField([unit('a', 'line_infantry', 1, 5, 6, 'north'), unit('b', 'line_infantry', 2, 5, 5, 'south')]);

  it('hurts both sides, costs 1 MP and works once a turn', () => {
    const s = ok(duel(), 'eg a b');
    expect(find(s, 'b')!.men).toBeLessThan(1000);
    expect(find(s, 'a')!.men).toBeLessThan(1000);
    expect(find(s, 'a')).toMatchObject({ mp: 2, hasAttacked: true });
    expect(errorOf(s, 'eg a b')).toMatch(/Already attacked/);
  });

  it('lets skirmishers harass line infantry without return fire', () => {
    const s = ok(openField([unit('a', 'light_infantry', 1, 5, 7), unit('b', 'line_infantry', 2, 5, 5, 'south')]), 'eg a b');
    expect(find(s, 'a')!.men).toBe(600);
  });

  it('refuses friends, distant targets and targets outside the firing line', () => {
    const s = openField([
      unit('a', 'line_infantry', 1, 5, 6, 'north'), unit('f', 'line_infantry', 1, 5, 5),
      unit('far', 'cannon', 2, 5, 1), unit('back', 'cannon', 2, 5, 7),
    ]);
    expect(errorOf(s, 'eg a f')).toMatch(/friendly/);
    expect(errorOf(s, 'eg a far')).toMatch(/range/);
    expect(errorOf(s, 'eg a back')).toMatch(/firing line/);
  });
});

describe('orders in general', () => {
  it('stops a script at the first error and keeps what was done before it', () => {
    const s = openField([unit('a', 'line_infantry', 1, 5, 6), unit('z', 'cannon', 2, 0, 0)]);
    const r = applyCommands(s, '# comment\nmv a 5:5\nmv nobody 1:1\nmv a 5:4');
    expect(r.error).toMatch(/not found/);
    expect(find(r.newState, 'a')).toMatchObject({ x: 5, y: 5 });
  });

  it('refuses to command the other side', () => {
    expect(errorOf(openField([unit('a', 'line_infantry', 1, 5, 6), unit('z', 'cannon', 2, 5, 1)]), 'mv z 5:2')).toMatch(/belongs to P2/);
  });

  it('does not change the state it was given', () => {
    const s = openField([unit('a', 'line_infantry', 1, 5, 6, 'north'), unit('b', 'line_infantry', 2, 5, 5, 'south')]);
    const before = structuredClone(s);
    applyCommands(s, 'eg a b\nrtr a\nspawn line infantry\nend');
    expect(s).toEqual(before);
  });

  it('leaves saving the logs to the interface', () => {
    expect(applyCommands(openField([]), 'export').exportRequested).toBe(true);
    expect(applyCommands(openField([]), 'status').exportRequested).toBe(false);
  });
});

describe('spawn', () => {
  it('buys a regiment next to the command centre that cannot act yet', () => {
    const s = ok(openField([unit('a', 'cannon', 1, 5, 6), unit('z', 'cannon', 2, 0, 0)]), 'spawn line infantry');
    expect(s.supply[1]).toBe(0);
    expect(s.regiments.at(-1)).toMatchObject({ type: 'line_infantry', owner: 1, x: 10, y: 18, mp: 0, hasAttacked: true });
    expect(errorOf(s, 'spawn line infantry')).toMatch(/Insufficient supply/);
  });
});

describe('end of turn', () => {
  it('pays the next player and refreshes every regiment', () => {
    const s = processEndTurn({ ...openField([unit('a', 'cannon', 1, 5, 6, 'north', { mp: 0, hasAttacked: true }), unit('z', 'cannon', 2, 0, 0)]) });
    expect(s).toMatchObject({ currentPlayer: 2, turn: 1, supply: { 1: 100, 2: 150 } });
    expect(find(s, 'a')).toMatchObject({ mp: 2, hasAttacked: false });
    expect(processEndTurn(s)).toMatchObject({ currentPlayer: 1, turn: 2 });
  });

  it('gives the win to whoever has owned the capture point for five of their turns', () => {
    let s = ok(openField([unit('h', 'hussars', 1, 10, 11), unit('z', 'cannon', 2, 0, 0)]), 'mv h 10:10');
    for (let i = 0; i < 8; i++) s = processEndTurn(s);
    expect(s).toMatchObject({ winner: null, capturePointTurns: 4 });
    expect(processEndTurn(s).winner).toBe(1);
  });
});
