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

  it('is refused in earthworks, in a square and behind palisades', () => {
    const s = openField([
      unit('a', 'line_infantry', 1, 5, 5, 'north', { isEntrenched: true }),
      unit('b', 'line_infantry', 1, 8, 5, 'north', { isBoxFormation: true }),
      unit('c', 'cannon', 1, 11, 5, 'north', { isPalisaded: true }),
      unit('z', 'cannon', 2, 0, 0),
    ]);
    expect(errorOf(s, 'mv a 5:4')).toMatch(/entrenched/);
    expect(find(ok(s, 'ent a', 'mv a 5:3'), 'a')).toMatchObject({ isEntrenched: false, y: 3, mp: 0 });
    expect(errorOf(s, 'mv b 8:4')).toMatch(/box/);
    expect(errorOf(s, 'mv c 11:4')).toMatch(/palisaded/);
  });

  it('costs cavalry 15% of its men to slip through a gap in the line', () => {
    const s = ok(openField([
      unit('h', 'hussars', 1, 5, 6), unit('l', 'line_infantry', 2, 4, 5), unit('r', 'line_infantry', 2, 6, 5),
    ]), 'mv h 5:4');
    expect(find(s, 'h')).toMatchObject({ x: 5, y: 4, men: 340 });
    expect(s.animations.find(a => a.type === 'gauntlet')).toMatchObject({ toX: 5, toY: 5, damage: 60, shooters: [{ x: 4, y: 5 }, { x: 6, y: 5 }] });
  });

  it('takes supply nodes and the capture point it stops on, and wins on the enemy command centre', () => {
    const s = openField([unit('h', 'hussars', 1, 10, 12), unit('z', 'cannon', 2, 0, 0)], { '10:11': 'supply_node' });
    expect(ok(s, 'mv h 10:11').map[11][10].owner).toBe(1);
    expect(ok(s, 'mv h 10:10')).toMatchObject({ capturePointOwner: 1, capturePointTurns: 0 });
    expect(ok(openField([unit('h', 'hussars', 1, 10, 3), unit('z', 'cannon', 2, 0, 0)]), 'mv h 10:1').winner).toBe(1);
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

  it('sends line infantry in with the bayonet when it can touch the enemy', () => {
    const s = ok(duel(), 'eg a b');
    expect(s.battlefieldLogs[0]).toMatch(/charged \[b\] with the bayonet/);
    expect(s.animations[0]).toMatchObject({ type: 'attack', bayonet: true });
    expect(s.tally[1]).toMatchObject({ attacks: 1, charges: 1 });
    expect(ok(openField([unit('a', 'line_infantry', 1, 5, 7, 'north'), unit('b', 'line_infantry', 2, 5, 5, 'south')]), 'eg a b').tally[1]).toMatchObject({ attacks: 1, charges: 0 });
  });

  it('makes a box formation beat the hussars that charge it', () => {
    const charge = (isBoxFormation: boolean) => {
      const s = ok(openField([unit('h', 'hussars', 1, 5, 6), unit('l', 'line_infantry', 2, 5, 5, 'south', { isBoxFormation })]), 'eg h l');
      return { hussars: 400 - find(s, 'h')!.men, line: 1000 - find(s, 'l')!.men };
    };
    expect(charge(false).line).toBeGreaterThan(charge(false).hussars);
    expect(charge(true).line * 2).toBeLessThan(charge(true).hussars);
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
    const rich = { ...openField([unit('p1-l4', 'cannon', 1, 5, 6), unit('z', 'cannon', 2, 0, 0)]), supply: { 1: 350, 2: 0 } };
    const s = ok(rich, 'spawn line infantry');
    expect(s.supply[1]).toBe(50);
    expect(s.tally[1]).toMatchObject({ raised: 1, raisedMen: 1000, supplySpent: 300 });
    expect(s.regiments.at(-1)).toMatchObject({ id: 'p1-l7', type: 'line_infantry', owner: 1, x: 10, y: 18, mp: 0, hasAttacked: true });
    expect(errorOf(s, 'spawn line infantry')).toMatch(/Insufficient supply/);
  });
});

describe('the roll call', () => {
  const idle = () => openField([unit('a', 'line_infantry', 1, 5, 6), unit('b', 'cannon', 1, 8, 6), unit('z', 'cannon', 2, 0, 0)]);

  it('keeps an AI general from ending its turn with regiments forgotten', () => {
    const s = ok(idle(), 'mv a 5:5');
    const { newState, error, cli } = applyCommands(s, 'end', { rollCall: true });
    expect(error).toBeNull();
    expect(newState.currentPlayer).toBe(1);
    expect(cli.join('\n')).toMatch(/TURN NOT ENDED: 1 regiment has/);
    expect(cli.join('\n')).toMatch(/b \(cannon\)/);
    expect(applyCommands(ok(s, 'hold b'), 'end', { rollCall: true }).newState.currentPlayer).toBe(2);
  });

  it('is only for them', () => {
    expect(ok(idle(), 'end').currentPlayer).toBe(2);
  });

  it('starts afresh every turn, and a regiment told to hold can still fight', () => {
    const s = ok(idle(), 'hold a', 'hold b');
    expect(applyCommands(s, 'ls idle').cli[0]).toMatch(/Every regiment/);
    expect(find(ok(s, 'mv a 5:5', 'end'), 'b')!.holding).toBe(false);
  });
});

describe('end of turn', () => {
  it('pays the next player and refreshes every regiment', () => {
    const s = processEndTurn({ ...openField([unit('a', 'cannon', 1, 5, 6, 'north', { mp: 0, hasAttacked: true }), unit('z', 'cannon', 2, 0, 0)]) });
    expect(s).toMatchObject({ currentPlayer: 2, turn: 1, supply: { 1: 100, 2: 250 }, tally: { 2: { supplyEarned: 50 } } });
    expect(s.timeline.at(-1)).toEqual({ turn: 1, player: 1, men: { 1: 150, 2: 150 }, regiments: { 1: 1, 2: 1 } });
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

// The mouse and the command line used to disagree on these.
describe('rules that used to depend on how you gave the order', () => {
  const weak = { men: 1 };

  it('wins the battle by destroying the last enemy regiment', () => {
    const s = ok(openField([unit('a', 'line_infantry', 1, 5, 6, 'north'), unit('z', 'cannon', 2, 5, 5, 'south', weak)]), 'eg a z');
    expect(s.winner).toBe(1);
    expect(s.battlefieldLogs.join('\n')).toMatch(/\[z\].*routed/);
  });

  it('loses the battle when your last regiment falls to return fire', () => {
    const volley = openField([unit('a', 'line_infantry', 1, 5, 6, 'north', weak), unit('z', 'line_infantry', 2, 5, 5, 'south')]);
    expect(ok(volley, 'eg a z').winner).toBe(2);
  });

  it('gives the win to the attacker if both last regiments fall together', () => {
    const both = (owner: 1 | 2) => ({
      ...openField([
        unit('a', 'line_infantry', owner, 5, 6, 'north'),
        unit('z', 'line_infantry', owner === 1 ? 2 : 1, 5, 5, 'south'),
      ].map(r => ({ ...r, attack: 50 }))),
      currentPlayer: owner,
    });
    expect(ok(both(1), 'eg a z')).toMatchObject({ winner: 1, regiments: [] });
    expect(ok(both(2), 'eg a z')).toMatchObject({ winner: 2, regiments: [] });
  });

  it('counts the orders it refuses, for the report', () => {
    const s = openField([unit('a', 'line_infantry', 1, 5, 6), unit('z', 'cannon', 2, 0, 0)]);
    expect(applyCommands(s, 'mv a 5:0').newState.tally[1].ordersRejected).toBe(1);
    expect(ok(s, 'mv a 5:5').tally[1].ordersRejected).toBe(0);
  });

  it('needs 1 MP to attack, so an entrenching regiment cannot also fire', () => {
    const s = openField([unit('a', 'line_infantry', 1, 5, 6, 'north'), unit('z', 'cannon', 2, 5, 5)]);
    expect(errorOf(ok(s, 'ent a'), 'eg a z')).toMatch(/Insufficient MP/);
    expect(errorOf(s, 'eg a z')).toBeNull();
  });

  it('does not rotate a palisaded cannon', () => {
    const s = openField([unit('c', 'cannon', 1, 5, 6, 'north', { isPalisaded: true }), unit('z', 'cannon', 2, 0, 0)]);
    for (const cmd of ['rtr c', 'rtl c', 'rts c']) expect(errorOf(s, cmd)).toMatch(/palisaded/);
  });

  it('does not entrench on the capture point', () => {
    expect(errorOf(openField([unit('a', 'line_infantry', 1, 10, 10), unit('z', 'cannon', 2, 0, 0)]), 'ent a')).toMatch(/Strategic Point/);
  });

  it('charges two tiles for a diagonal step', () => {
    const s = ok(openField([unit('a', 'line_infantry', 1, 5, 5), unit('z', 'cannon', 2, 0, 0)]), 'mv a 6:6');
    expect(find(s, 'a')).toMatchObject({ x: 6, y: 6, mp: 1 });
  });

  it('takes no more orders once someone has won, but still answers questions', () => {
    const s = { ...openField([unit('a', 'line_infantry', 1, 5, 6, 'north'), unit('c', 'cannon', 1, 8, 8), unit('z', 'cannon', 2, 5, 5)]), winner: 1 };
    for (const cmd of ['mv a 6:6', 'eg a z', 'ent a', 'rtr a', 'box a', 'pal c', 'hold a', 'spawn cannon', 'end']) {
      const r = applyCommands(s, cmd);
      expect(r.error, cmd).toMatch(/battle is over/);
      expect({ ...r.newState, cliHistory: [] }, cmd).toEqual({ ...s, cliHistory: [] });
    }
    for (const cmd of ['ls', 'status', 'sel a']) expect(errorOf(s, cmd), cmd).toBeNull();
  });
});
