import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyCommands } from './commands';
import { createBattle, createSkirmish, menBrought, PURSUIT_LOSS } from './battle';
import { SCENARIOS } from '../scenarios';
import { createInitialRegiment, ENTRENCH_DEFENSE, getTerrainDefenseBonus, getTerrainMpCost, PALISADE_DEFENSE, SUPPLY_NODE_BONUS, SUPPLY_PER_TURN, UNIT_COSTS } from './engine';
import { find, openField, unit } from './testUtils';
import { GameState, Tile, UnitType } from './types';

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

/** The cells of the table row that starts with this name. */
const row = (file: string, name: string) => {
  const line = read(file).split('\n').find(l => new RegExp(`^\\| \\W*${name}\\W* \\|`).test(l));
  if (!line) throw new Error(`${file} has no row for "${name}"`);
  return line.split('|').slice(1, -1).map(c => c.trim());
};
const title = (id: string) => id.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

describe('RULES.md', () => {
  it.each(Object.keys(UNIT_COSTS) as UnitType[])('describes %s as the game plays it', type => {
    const u = createInitialRegiment('u', type, 1, 0, 0, 0, () => 0);
    expect(row('RULES.md', title(type)).slice(1).map(Number))
      .toEqual([u.maxMen, Math.round(u.attack * 100), Math.round(u.defense * 100), u.maxMp, u.range, UNIT_COSTS[type]]);
  });

  const terrains: Tile['terrain'][] = ['grass', 'road', 'forest', 'buildings', 'mountain', 'river', 'command_center', 'supply_node', 'capture_point'];
  it.each(terrains)('gives the right cost and defense for %s', terrain => {
    const [, mp, defense] = row('RULES.md', title(terrain));
    expect(Number(mp)).toBe(getTerrainMpCost(terrain));
    expect(parseInt(defense, 10)).toBe(Math.round(getTerrainDefenseBonus(terrain) * 100));
  });

  it('and the other documents give the right defense for entrenching and palisades', () => {
    for (const file of ['RULES.md', 'commands.md', 'public/llm_instruction.md']) {
      expect(read(file)).toMatch(new RegExp(`[Ee]ntrench.*\\b${ENTRENCH_DEFENSE * 100}% defense`));
      expect(read(file)).toMatch(new RegExp(`\\+${PALISADE_DEFENSE * 100}% defense`));
    }
  });

  it.each(SCENARIOS.filter(s => s.terms.id !== 'skirmish').map(s => [s.terms.title, s] as const))('describes %s as it is played', (name, scenario) => {
    const { armies, attacker, firstPlayer, holdTurns, turnLimit } = scenario.terms;
    const battle = createBattle(scenario.setup(1));
    const [, attacks, turns, hold, ...forces] = row('RULES.md', name);
    expect(attacks).toBe(attacker === null ? 'Nobody' : `${armies[attacker].name}${firstPlayer === 2 ? ', who move first' : ''}`);
    expect([Number(turns), hold]).toEqual([turnLimit, `${holdTurns} turns`]);
    expect(forces).toEqual(([1, 2] as const).map(side => `${battle.roster.filter(r => r.owner === side).length} regiments, ${menBrought(battle, side)} men`));
    for (const side of [1, 2] as const) expect(read('RULES.md')).toContain(`**${armies[side].breakPoint! * 100}%** of the men`);
  });

  it('gives the right price for withdrawing', () => {
    for (const file of ['RULES.md', 'commands.md']) expect(read(file)).toContain(`${PURSUIT_LOSS * 100}% of the men you have left`);
  });

  it('gives the right income', () => {
    expect(Number(row('RULES.md', 'Your Command Center')[1])).toBe(SUPPLY_PER_TURN);
    expect(Number(row('RULES.md', 'Each supply node you own')[1])).toBe(SUPPLY_NODE_BONUS);
  });
});

describe('the manual of the AI generals', () => {
  const manual = 'public/llm_instruction.md';
  /** The cells of the table row whose first cell starts with this. */
  const cells = (name: string) => read(manual).split('\n').find(l => l.startsWith(`| ${name}`))!.split('|').slice(1, -1).map(c => c.trim());
  const minus = (text: string) => parseInt(text.replace('−', '-'), 10);

  it.each([
    ['Open field', 'grass'], ['Road', 'road'], ['Forest', 'forest'], ['Hills', 'mountain'], ['Village', 'buildings'], ['River', 'river'],
    ['Supply node', 'supply_node'], ['Capture Point', 'capture_point'], ['Command Center', 'command_center'],
  ] as [string, Tile['terrain']][])('gives the right cost and defense for %s', (name, terrain) => {
    const [, , mp, defense] = cells(name);
    expect([Number(mp), minus(defense)]).toEqual([getTerrainMpCost(terrain), Math.round(getTerrainDefenseBonus(terrain) * 100)]);
  });

  it.each(Object.keys(UNIT_COSTS) as UnitType[])('gives the right strength and price for %s', type => {
    const name = type[0].toUpperCase() + type.slice(1).replace('_', ' '), u = createInitialRegiment('u', type, 1, 0, 0, 0, () => 0);
    expect(cells(name).slice(1, 4).map(Number)).toEqual([u.maxMen, u.maxMp, u.range]);
    expect(cells('`spawn <type>`')[2]).toContain(`${name.toLowerCase()} ${UNIT_COSTS[type]}`);
  });
});

describe('command documentation', () => {
  it('lists the starting positions', () => {
    for (const r of createSkirmish(1).regiments) expect(row('commands.md', r.id)[2]).toBe(`${r.x}:${r.y}`);
  });

  it.each(['commands.md', 'public/llm_instruction.md'])('%s names only commands that exist', file => {
    const used = file === 'commands.md'
      ? [...read(file).matchAll(/^\| `\w+`(?: `\w+`)*/gm)].flatMap(m => m[0].match(/\w+/g)!)
      : [...read(file).matchAll(/(?<!ls )\b(\w+) <id>/g)].map(m => m[1]);
    expect(used.length).toBeGreaterThan(5);
    for (const command of used) {
      expect(applyCommands(createSkirmish(1), `${command} p1-l1`).error ?? '').not.toMatch(/Unknown command/);
    }
  });
});

describe('claims made in the documentation', () => {
  const orders = (state: GameState, ...lines: string[]) => lines.reduce((s, line) => {
    const { newState, error } = applyCommands(s, line);
    expect(error).toBeNull();
    return newState;
  }, state);

  it('the capture point needs no garrison and wins at the end of the fifth turn, counting the first', () => {
    let s = orders(openField([unit('a', 'line_infantry', 1, 10, 11), unit('b', 'line_infantry', 2, 0, 0)]), 'mv a 10:10', 'mv a 10:9');
    for (let turn = 1; turn <= 4; turn++) s = orders(s, 'end', 'end');
    expect(s.winner).toBeNull();
    expect(orders(s, 'end').winner).toBe(1);
  });

  it('a guarded gap stops infantry and cannon and costs cavalry 15%', () => {
    const enter = (type: UnitType) => applyCommands(
      openField([unit('l', 'line_infantry', 2, 5, 5), unit('r', 'line_infantry', 2, 7, 5), unit('u', type, 1, 6, 6)]), 'mv u 6:5');
    for (const type of ['line_infantry', 'light_infantry', 'cannon'] as const) expect(enter(type).error).toBe('No valid path found.');
    for (const type of ['hussars', 'chasseurs'] as const) expect(find(enter(type).newState, 'u').men).toBe(340);
  });

  it('a unit faces the way it last moved, and stays entrenched when it turns', () => {
    const start = openField([unit('a', 'line_infantry', 1, 5, 5), unit('b', 'line_infantry', 2, 0, 0)]);
    expect(find(orders(start, 'mv a 6:5'), 'a')).toMatchObject({ facing: 'east', mp: 2 });
    expect(find(orders(start, 'ent a', 'end', 'end', 'rtw a'), 'a')).toMatchObject({ facing: 'west', isEntrenched: true });
  });

  it('player 2 starts with more supply, and player 1 gets no income on turn 1', () => {
    expect(createSkirmish(1).supply).toEqual({ 1: 100, 2: 150 });
    expect(orders(createSkirmish(1), 'end').supply).toEqual({ 1: 100, 2: 200 });
  });

  it('there are always three supply nodes within 4 tiles of the center', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const nodes = createSkirmish(seed).map.flat().filter(t => t.terrain === 'supply_node');
      expect(nodes).toHaveLength(3);
      for (const n of nodes) expect(Math.max(Math.abs(n.x - 10), Math.abs(n.y - 10))).toBeLessThanOrEqual(4);
    }
  });
});
