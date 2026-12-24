import { describe, expect, it } from 'vitest';
import { createSkirmish, getResult, menBrought, shareLost } from './battle';
import { applyCommands } from './commands';
import { find, scenarioField, unit } from './testUtils';
import { GameState } from './types';

const run = (state: GameState, ...lines: string[]) => lines.reduce((s, line) => {
  const { newState, error } = applyCommands(s, line);
  expect(error, line).toBeNull();
  return newState;
}, state);
const errorOf = (state: GameState, line: string) => applyCommands(state, line).error;
const turns = (state: GameState, count: number) => run(state, ...Array(count * 2).fill('end'));

const a = () => unit('a', 'line_infantry', 1, 5, 6);
const b = () => unit('b', 'line_infantry', 2, 5, 5);
const far = (owner: 1 | 2, men = 1000) => unit(`far${owner}`, 'line_infantry', owner, 0, owner === 1 ? 19 : 0, undefined, { men });

describe('the break point', () => {
  // 'b' is down to its last men and falls to one volley.
  const last = (men: number) => unit('b', 'line_infantry', 2, 5, 5, 'south', { men: 50, maxMen: men });

  it('ends the battle once an army has lost 40% of the men it brought', () => {
    const s = scenarioField([a(), far(1), b(), far(2, 200)]);
    let next = run(s, 'eg a b');
    while (!next.winner) next = run(next, 'end', 'end', 'eg a b');
    expect(next).toMatchObject({ winner: 1, ending: 'broke' });
    expect(shareLost(next, 2)).toBeGreaterThanOrEqual(0.4);
  });

  it('counts reserves that have not arrived as part of the army', () => {
    const reserve = { regiment: unit('r', 'line_infantry', 2, 0, 0), arrives: 3 };
    const alone = run(scenarioField([a(), last(1000)]), 'eg a b');
    expect(alone).toMatchObject({ winner: 1, ending: 'destroyed' });
    const helped = run(scenarioField([a(), last(1000)], {}, { 2: [reserve] }), 'eg a b');
    expect(helped.winner).toBeNull();
    expect(menBrought(helped, 2)).toBe(1050);
  });

  it('gives the battle to the attacker if both armies break together', () => {
    const weak = (owner: 1 | 2, y: number) => unit(owner === 1 ? 'a' : 'b', 'line_infantry', owner, 5, y, undefined, { men: 300 });
    const s = scenarioField([weak(1, 6), weak(2, 5)], { armies: { 1: { ...scenarioField([]).terms.armies[1], breakPoint: 0.05 }, 2: { ...scenarioField([]).terms.armies[2], breakPoint: 0.05 } } });
    expect(run(s, 'eg a b')).toMatchObject({ winner: 1, ending: 'broke' });
    expect(run(s, 'end', 'eg b a')).toMatchObject({ winner: 2, ending: 'broke' });
  });

  it('does not exist in a skirmish', () => {
    const { armies, turnLimit } = createSkirmish(1).terms;
    expect([armies[1].breakPoint, armies[2].breakPoint, turnLimit]).toEqual([null, null, null]);
  });
});

describe('withdrawing', () => {
  it('gives up the battle and costs 5% of the men left', () => {
    const s = run(scenarioField([a(), b()]), 'withdraw');
    expect(s).toMatchObject({ winner: 2, ending: 'withdrew' });
    expect(find(s, 'a')!.men).toBe(950);
    expect(find(s, 'b')!.men).toBe(1000);
    expect(errorOf(s, 'end')).toMatch(/over/);
    expect(s.battlefieldLogs[0]).toBe('The British withdrew from the field.');
  });

  it('is refused when it names a unit, which would mean something else', () => {
    expect(errorOf(scenarioField([a(), b()]), 'withdraw a')).toMatch(/whole battle/);
  });

  it('is also possible in a skirmish', () => {
    expect(run(createSkirmish(1), 'end', 'withdraw')).toMatchObject({ winner: 1, ending: 'withdrew' });
  });
});

describe('objectives', () => {
  const two = [{ name: 'Farm', x: 5, y: 10 }, { name: 'Mill', x: 14, y: 10 }];
  const on = (id: string, owner: 1 | 2, x: number) => unit(id, 'line_infantry', owner, x, 11);

  it('must all be held to win by holding, for the agreed number of turns', () => {
    let s = run(scenarioField([on('a', 1, 5), on('c', 1, 14), far(2)], { objectives: two }), 'mv a 5:10');
    expect(s.capturePointOwner).toBeNull();
    s = run(s, 'mv c 14:10');
    expect(s).toMatchObject({ capturePointOwner: 1, capturePointTurns: 0 });
    s = turns(s, 2);
    expect(s.winner).toBeNull();
    expect(run(s, 'end')).toMatchObject({ winner: 1, ending: 'held' });
  });

  it('start the count again when one is lost', () => {
    let s = run(scenarioField([on('a', 1, 5), on('c', 1, 14), unit('b', 'hussars', 2, 5, 8)], { objectives: two }), 'mv a 5:10', 'mv a 6:10', 'mv c 14:10', 'end');
    s = run(s, 'mv b 5:10');
    expect(s).toMatchObject({ capturePointOwner: null, capturePointTurns: 0 });
  });

  it('do not let a defender win early by holding what it already has', () => {
    const s = turns(scenarioField([a(), unit('b', 'line_infantry', 2, 10, 9)], { attacker: 1 }), 0);
    const held = turns(run(s, 'end', 'mv b 10:10', 'end'), 4);
    expect(held.capturePointOwner).toBe(2);
    expect(held.winner).toBeNull();
  });
});

describe('the turn limit', () => {
  it('ends the battle after the second player of the last turn', () => {
    const s = turns(scenarioField([a(), far(2)], { attacker: 1 }), 5);
    expect(s).toMatchObject({ turn: 6, winner: null });
    expect(run(s, 'end').winner).toBeNull();
    expect(run(s, 'end', 'end')).toMatchObject({ turn: 6, winner: 2, ending: 'time' });
  });

  it('counts turns from whoever moves first', () => {
    const s = scenarioField([a(), far(2)], { firstPlayer: 2 });
    expect(s.currentPlayer).toBe(2);
    expect(run(s, 'end').turn).toBe(1);
    expect(run(s, 'end', 'end')).toMatchObject({ turn: 2, currentPlayer: 2 });
  });

  it('goes to an attacker who holds every objective', () => {
    const s = scenarioField([unit('a', 'line_infantry', 1, 10, 11), far(2)], { attacker: 1, turnLimit: 1 });
    expect(run(s, 'mv a 10:10', 'end', 'end')).toMatchObject({ winner: 1, ending: 'time' });
  });

  it('gives an even battle to whoever held ground for longer, not to whoever took it last', () => {
    const p2 = unit('b', 'line_infantry', 2, 10, 8);
    const s = scenarioField([unit('a', 'line_infantry', 1, 10, 11), p2], { turnLimit: 3, holdTurns: 9 });
    // P1 holds the point for two turns, steps aside, and P2 walks in on the last move of the battle.
    const end = run(s, 'mv a 10:10', 'end', 'end', 'end', 'end', 'mv a 9:10', 'end', 'mv b 10:10', 'end');
    expect(end).toMatchObject({ winner: 1, ending: 'time', groundHeld: { 1: 3, 2: 1 } });
    expect(getResult(end)!.reason).toBe('Time ran out, and The British had held more ground: 3 points to 1.');
  });

  it('otherwise goes to whoever has more points, then to whoever lost fewer men, or is a draw', () => {
    const start = scenarioField([unit('a', 'line_infantry', 1, 10, 11), b(), far(1)], { turnLimit: 1 });
    expect(run(start, 'mv a 10:10', 'end', 'end').winner).toBe(1);
    expect(getResult(run(start, 'end', 'end'))).toMatchObject({ winner: 'draw', ending: 'time' });
    const fought = scenarioField([unit('a', 'light_infantry', 1, 5, 7), b(), far(1), far(2)], { turnLimit: 1 });
    expect(run(fought, 'eg a b', 'end', 'end')).toMatchObject({ winner: 1, ending: 'time' });
  });
});

describe('reserves', () => {
  const withReserves = () => scenarioField([a(), b()], {}, {
    1: [
      { regiment: unit('p1-g', 'cannon', 1, 0, 0), arrives: 1 },
      { regiment: unit('p1-l9', 'line_infantry', 1, 0, 0), arrives: 2 },
    ],
  });

  it('come on where the army enters, by id or by type, and act a turn later', () => {
    const s = run(withReserves(), 'spawn p1-g');
    expect(find(s, 'p1-g')).toMatchObject({ x: 10, y: 19, mp: 0, hasAttacked: true, facing: 'north' });
    expect(s.reserves[1]).toHaveLength(1);
    const later = run(s, 'end', 'end', 'spawn line infantry');
    expect(find(later, 'p1-l9')).toMatchObject({ x: 10, y: 18 });
    expect(menBrought(later, 1)).toBe(menBrought(withReserves(), 1));
  });

  it('do not come early, twice, or out of thin air', () => {
    const s = withReserves();
    expect(errorOf(s, 'spawn p1-l9')).toMatch(/turn 2/);
    expect(errorOf(run(s, 'spawn p1-g'), 'spawn p1-g')).toMatch(/No reserve/);
    expect(errorOf(s, 'spawn hussars')).toMatch(/No reserve/);
  });

  it('replace supply, which a scenario does not pay', () => {
    expect(turns(withReserves(), 3).supply).toEqual({ 1: 0, 2: 0 });
  });
});

describe('the result', () => {
  it('is empty until the battle is over', () => {
    expect(getResult(scenarioField([a(), b()]))).toBeNull();
  });

  it('accounts for every regiment', () => {
    const doomed = unit('b', 'cannon', 2, 5, 5, undefined, { men: 40 });
    const s = scenarioField([a(), doomed, far(2)], {}, { 2: [{ regiment: unit('late', 'hussars', 2, 0, 0), arrives: 5 }] });
    const after = run(s, 'eg a b', 'end', 'withdraw');
    const result = getResult(after)!;
    expect(result).toMatchObject({ winner: 1, ending: 'withdrew', turns: 1, armies: { 1: { men: 1000 }, 2: { men: 1440, left: 950 + 400 } } });
    expect(Object.fromEntries(result.regiments.map(r => [r.id, [r.fate, r.left]]))).toEqual({
      a: ['held', find(after, 'a')!.men], b: ['destroyed', 0], far2: ['withdrew', 950], late: ['reserve', 400],
    });
  });

  it('includes regiments raised during a skirmish', () => {
    const s = run({ ...createSkirmish(1), supply: { 1: 300, 2: 0 } }, 'spawn line infantry', 'withdraw');
    expect(getResult(s)!.regiments.map(r => r.id)).toContain('p1-l7');
  });
});
