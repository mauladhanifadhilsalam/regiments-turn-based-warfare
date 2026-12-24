import { beforeEach, describe, expect, it, vi } from 'vitest';
import { village } from '../scenarios/village';
import { createBattle, createSkirmish } from './battle';
import { applyCommands } from './commands';
import { BattleRecord, exportBattles, importBattles, loadBattles, normalizeRecord, recordBattle, saveBattle } from './history';
import { buildLeaderboard, ELO_START } from './leaderboard';
import { Controller, defaultMatch, withControllers } from './match';
import { GameState } from './types';

let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});

/** Player `loser` gives up on his first turn. */
const lost = (state: GameState, loser: number) =>
  (state.currentPlayer === loser ? ['withdraw'] : ['end', 'withdraw']).reduce((s, line) => applyCommands(s, line).newState, state);
let day = 0;
const record = (state: GameState, one: Controller, two: Controller) => {
  const match = withControllers(defaultMatch(), one, two);
  match[1].ai.apiKey = match[2].ai.claudeApiKey = 'secret-key';
  return recordBattle(state, match, { id: `battle-${++day}`, startedAt: day }, day)!;
};
const onMap = (mapCode: string, loser: number, one: Controller, two: Controller) => record(lost(createSkirmish(1, { mapCode }), loser), one, two);

describe('the record of a battle', () => {
  it('says where it was fought, by whom, and how it ended', () => {
    const r = onMap('ABC234', 2, 'human', 'bot');
    expect(r).toMatchObject({ seed: 'ABC234', scenario: undefined, mode: 'versus', winner: 1, reason: 'withdrew', turns: 1 });
    expect([r.sides[1].who, r.sides[2].who]).toEqual([{ kind: 'human', label: 'You' }, { kind: 'bot', label: 'Computer' }]);
    expect(r.sides[1]).toMatchObject({ nation: 'british', commander: 'General Wellington', doctrine: 'balanced' });
    expect(record(lost(createBattle(village.setup(1)), 1), 'llm', 'human')).toMatchObject({ seed: '', scenario: 'village', winner: 2 });
  });

  it('is not made while the battle goes on, and never holds an API key', () => {
    expect(recordBattle(createSkirmish(1), defaultMatch(), { id: 'x', startedAt: 0 }, 1)).toBeNull();
    expect(JSON.stringify(onMap('ABC234', 1, 'llm', 'llm'))).not.toMatch(/secret-key/);
  });

  it('is kept once, and can be carried to another browser', () => {
    const r = onMap('ABC234', 2, 'human', 'bot');
    saveBattle(r);
    expect(saveBattle(r)).toHaveLength(1);
    expect(loadBattles()).toEqual([JSON.parse(JSON.stringify(r))].map(normalizeRecord));
    const { list, added, duplicates, invalid } = importBattles([], [...JSON.parse(exportBattles([r])).records, r, { rubbish: true }]);
    expect([list.length, added, duplicates, invalid]).toEqual([1, 1, 1, 1]);
  });

  it('can be read if it was made before battles could end on time', () => {
    const old = { ...JSON.parse(JSON.stringify(onMap('ABC234', 2, 'human', 'llm'))), rules: 1, reason: 'annihilation' };
    expect(normalizeRecord(old)).toMatchObject({ reason: 'destroyed', rules: 1 });
    expect(normalizeRecord({ ...old, reason: 'capture_point' })).toMatchObject({ reason: 'held' });
    expect(normalizeRecord({ ...old, reason: 'toString' })).toBeNull();
    expect(normalizeRecord({ ...old, winner: 3 })).toBeNull();
  });
});

describe('the leaderboard', () => {
  const board = (...records: BattleRecord[]) => buildLeaderboard(records);

  it('moves both ratings by the same amount, and neither for a draw between equals', () => {
    const { rows } = board(onMap('ABC234', 2, 'human', 'bot'));
    expect(rows.map(r => [r.who.kind, r.wins, r.losses, r.rating])).toEqual([['human', 1, 0, ELO_START + 16], ['bot', 0, 1, ELO_START - 16]]);
    const drawn = board({ ...onMap('ABC234', 2, 'human', 'bot'), winner: 'draw', reason: 'time' });
    expect(drawn.rows.map(r => [r.wins, r.losses, r.draws, r.rating])).toEqual([[0, 0, 1, ELO_START], [0, 0, 1, ELO_START]]);
    expect([drawn.draws, drawn.headToHead[0].draws]).toEqual([1, 1]);
  });

  it('pairs two battles on the same ground with the sides swapped', () => {
    const swept = board(onMap('ABC234', 2, 'human', 'bot'), onMap('ABC234', 1, 'bot', 'human'));
    expect(swept.rows.find(r => r.who.kind === 'human')).toMatchObject({ sweeps: 1, splits: 0 });
    const split = board(onMap('ABC234', 2, 'human', 'bot'), onMap('ABC234', 2, 'bot', 'human'));
    expect(split.rows.map(r => r.splits)).toEqual([1, 1]);
    const elsewhere = board(onMap('ABC234', 2, 'human', 'bot'), record(lost(createBattle(village.setup(1)), 1), 'bot', 'human'));
    expect(elsewhere.rows.map(r => r.sweeps + r.splits)).toEqual([0, 0]);
  });

  it('does not rank a general that fought itself', () => {
    expect(board(onMap('ABC234', 2, 'bot', 'bot'))).toMatchObject({ rows: [], mirrors: 1, battles: 1, p1Wins: 1 });
  });
});
