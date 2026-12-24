import { describe, expect, it } from 'vitest';
import { createBattle } from '../game/battle';
import { applyCommands } from '../game/commands';
import { describeGround, waysToWin } from '../game/describe';
import { SCENARIOS } from '../scenarios';
import { buildPrompt as build, drawGround, PromptOptions } from './prompt';
import { GameState } from '../game/types';

const buildPrompt = (state: GameState, iteration: number, results: string, options: Partial<PromptOptions> = {}) =>
  build(state, iteration, results, { against: 'machine', inCharacter: false, ...options });
const start = (id: string, seed = 1) => createBattle(SCENARIOS.find(s => s.terms.id === id)!.setup(seed));
const play = (id: string, ...lines: string[]) => lines.reduce((s, line) => applyCommands(s, line).newState, start(id));

describe('the ground', () => {
  it.each(SCENARIOS.map(s => s.terms.id))('is described completely for %s', id => {
    const state = start(id);
    const read = new Map<string, string>();
    for (const line of describeGround(state).split('\n')) {
      const [, y, rest] = line.match(/^y=(\d+): (.*)$/)!;
      for (const part of rest.split('; ')) {
        const [, name, xs] = part.match(/^(.*?) ([\d, -]+)$/)!;
        for (const run of xs.split(', ')) {
          const [from, to = from] = run.split('-').map(Number);
          for (let x = from; x <= to; x++) read.set(`${x}:${y}`, name);
        }
      }
    }
    for (const t of state.map.flat()) {
      const objective = state.terms.objectives.find(o => o.x === t.x && o.y === t.y);
      const expected = objective ? `objective "${objective.name}"` : t.terrain === 'grass' ? undefined : t.terrain.replace('_', ' ');
      expect(read.get(`${t.x}:${t.y}`), `${t.x}:${t.y}`).toBe(expected);
    }
  });
});

describe('the map', () => {
  it('has every tile in its row and column', () => {
    const state = start('skirmish');
    const rows = drawGround(state).split('\n').filter(l => l.startsWith('y=')).map(l => l.slice(6));
    expect(rows).toHaveLength(20);
    expect(rows.every(r => r.length === 20)).toBe(true);
    expect([rows[10][10], rows[19][10], rows[1][10]]).toEqual(['X', '1', '2']);
    expect(rows.join('').split('F').length - 1).toBe(state.map.flat().filter(t => t.terrain === 'forest').length);
  });
});

describe('ways to win', () => {
  it('follow the terms of each battle', () => {
    expect(waysToWin(start('skirmish'), 1)).toEqual([
      'Own the Strategic Point (10:10) at the end of 5 of your turns in a row.',
      'Destroy every enemy regiment.',
      'Move any unit onto the enemy Command Center (10:1).',
    ]);
    expect(waysToWin(start('village'), 1)[0]).toBe('Own the Church (10:7) at the end of 3 of your turns in a row, or when turn 10 ends.');
    expect(waysToWin(start('village'), 2)[0]).toBe('Still own the Church (10:7) when turn 10 ends.');
    expect(waysToWin(start('rearguard'), 1)[0]).toBe('Still own at least one of the Toll House (6:10) or the Bridgehead (13:10) when turn 8 ends.');
    expect(waysToWin(start('rearguard'), 2)[0]).toBe('Own the Toll House (6:10) and the Bridgehead (13:10) at the end of 2 of your turns in a row, or when turn 8 ends.');
    expect(waysToWin(start('meeting'), 2)).toHaveLength(3);
  });
});

describe('the prompt', () => {
  it('briefs once per turn, and reports the situation every time', () => {
    const state = start('village');
    expect(buildPrompt(state, 0, '')).toMatch(/BRIEFING: The Village[\s\S]*MAP[\s\S]*GROUND[\s\S]*SITUATION \(turn 1 of 10\)[\s\S]*Church \(10:7\): held by the enemy/);
    const second = buildPrompt(state, 1, 'some results');
    expect(second).not.toMatch(/BRIEFING|GROUND|MAP/);
    expect(second).toMatch(/some results[\s\S]*SITUATION/);
  });

  it('never shows a general what the enemy is thinking', () => {
    const state = start('meeting');
    state.monologueHistory = [
      { turn: 1, player: 1, text: 'I shall strike the West Farm.', timestamp: 0 },
      { turn: 1, player: 2, text: 'They will never see my hussars.', timestamp: 0 },
    ];
    expect(buildPrompt(state, 0, '')).toMatch(/strike the West Farm/);
    expect(buildPrompt(state, 0, '')).not.toMatch(/my hussars/);
    expect(buildPrompt({ ...state, currentPlayer: 2 }, 0, '')).not.toMatch(/West Farm\. /);
    expect(buildPrompt({ ...state, currentPlayer: 2 }, 0, '')).toMatch(/my hussars/);
  });

  it('shows a general its own reserves only', () => {
    const prompt = buildPrompt(play('meeting', 'end', 'end'), 0, '');
    expect(prompt).toMatch(/p1-l3 \(line_infantry, READY, use spawn\)/);
    expect(prompt).toMatch(/p1-l4 \(line_infantry, turn 3\)/);
    expect(prompt).not.toMatch(/p2-l3/);
  });

  it('describes the enemy side of the terms from the reader\'s point of view', () => {
    const prompt = buildPrompt(start('skirmish'), 0, '');
    expect(prompt).toMatch(/The enemy wins by doing any one of these:\n- Own the Strategic Point \(10:10\) at the end of 5 of their turns in a row\.\n- Destroy all your regiments\.\n- Move any unit onto your Command Center \(10:19\)\./);
    expect(buildPrompt(start('meeting'), 0, '')).toMatch(/have more points than you\. Every objective they own at the end of their turn is worth 1 point, each turn\. If the points are equal, have lost a smaller share of their men\.\n- Break your army: it gives way/);
  });
});
