import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { ArmyDoctrine, Battle, GameState, Nation } from '../src/game/types';
import { getInitialState, reachOf, seededRandom, tileKey } from '../src/game/engine';
import { runCommands } from '../src/game/commands';
import { giveOrder } from '../src/game/orders';
import { UNITS } from '../src/game/units';
import { turnOf } from './bot';
import { lock } from './field';

/*
 * Whole battles, played out by the test general with dice that always fall the same way. How each
 * must end is written in battles.json, first recorded from the rules as they were when clicks,
 * typed orders and AI generals each had their own copy (rules version 5). After a change that is
 * meant to change battles, `RECORD=1 npm test` writes down the new endings.
 */

interface Recorded {
  map: string;
  armies: Record<number, Nation>;
  doctrines: Record<number, ArmyDoctrine>;
  end: ReturnType<typeof ending>;
}
const FILE = new URL('./battles.json', import.meta.url);
const recorded: Recorded[] = JSON.parse(readFileSync(FILE, 'utf8'));

const opening = ({ map, armies, doctrines }: Recorded): GameState => ({ ...getInitialState(armies, map, doctrines), gameMode: 'manual' });

/** Plays a battle to its end, or for 60 turns, and shows each state on the way. */
const play = (battle: Recorded, see: (state: GameState, command: string) => void) => {
  const luck = seededRandom(`${battle.map} general`), roll = seededRandom(`${battle.map} dice`);
  let state = lock(opening(battle)), commands = 0;
  while (!state.winner && state.turn <= 60) {
    for (const command of turnOf(() => state, luck)) {
      state = lock(runCommands(state, command, { roll }).state);
      commands++;
      see(state, command);
      if (state.winner) break;
    }
  }
  return ending(state, commands);
};

/** How a battle stands at its end, with a fingerprint of everything but the wording of the log. */
const ending = (state: GameState, commands: number) => {
  const { battlefieldLogs, startedAt, battleId, selectedUnitId, animations, cliHistory, aiConfigs, monologueHistory, ...rest } = state;
  const inOrder = (_: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
  return {
    winner: state.winner, turn: state.turn, commands,
    men: [1, 2].map(p => state.regiments.filter(r => r.owner === p).reduce((sum, r) => sum + r.men, 0)),
    supply: [state.supply[1], state.supply[2]],
    fingerprint: createHash('sha256').update(JSON.stringify(rest, inOrder)).digest('hex').slice(0, 16),
  };
};

/** What must be true of any battle at any time. */
const checkSound = (state: Battle) => {
  const { map, regiments, supply, battlefieldLogs } = state;
  assert.equal(new Set(regiments.map(r => r.id)).size, regiments.length, 'two regiments share an id');
  assert.equal(new Set(regiments.map(r => tileKey(r.x, r.y))).size, regiments.length, 'two regiments share a tile');
  for (const r of regiments) {
    const tile = map[r.y]?.[r.x];
    assert.ok(tile, `${r.id} is off the map`);
    assert.ok(r.men > 0 && r.men <= r.maxMen && Number.isInteger(r.men), `${r.id} has ${r.men} of ${r.maxMen} men`);
    assert.ok(r.mp >= 0 && r.mp <= r.maxMp, `${r.id} has ${r.mp} of ${r.maxMp} movement points`);
    assert.ok(UNITS[r.type].arm !== 'boat' || ['river', 'road'].includes(tile.terrain), `${r.id} is a boat on ${tile.terrain}`);
  }
  assert.ok(supply[1] >= 0 && supply[2] >= 0, 'an army owes supply');
  assert.ok(battlefieldLogs.length <= 20, 'the log keeps growing');
};

describe('recorded battles', () => {
  for (const battle of recorded) {
    const [one, two] = [1, 2].map(p => `${battle.armies[p]} (${battle.doctrines[p]})`);
    test(`${one} against ${two}`, () => {
      const end = play(battle, checkSound);
      if (process.env.RECORD) battle.end = end;
      assert.deepEqual(end, battle.end);
    });
  }
  if (process.env.RECORD) test('written down', () => writeFileSync(FILE, `[\n${recorded.map(b => `  ${JSON.stringify(b)}`).join(',\n')}\n]\n`));
});

describe('the reach shown on the map', () => {
  // Boats among them, whose ways are their own.
  for (const battle of recorded.filter(b => Object.values(b.armies).includes('danish')).slice(0, 3)) {
    test(`is just where the rules let a regiment march: ${battle.armies[1]} against ${battle.armies[2]}`, () => {
      const pick = seededRandom(`${battle.map} reach`), seen = new Set<string>();
      play(battle, (state, command) => {
        if (command !== 'end' || state.winner) return;
        const mine = state.regiments.filter(r => r.owner === state.currentPlayer && !r.isEntrenched && !r.isBoxFormation && !r.isPalisaded);
        const boats = mine.filter(r => UNITS[r.type].arm === 'boat'), from = boats.length && pick() < 0.5 ? boats : mine, r = from[Math.floor(pick() * from.length)];
        if (!r) return;
        seen.add(UNITS[r.type].arm);
        const reach = reachOf(r, state);
        for (const { x, y } of state.map.flat()) {
          const away = Math.max(Math.abs(x - r.x), Math.abs(y - r.y)), key = tileKey(x, y);
          // All that is in reach, everything close by, and a few of the rest.
          if (!away || (!reach.has(key) && away > 2 && pick() > 0.03)) continue;
          const march = giveOrder(state, { type: 'mv', unit: r.id, to: { x, y } });
          if ('error' in march) assert.equal(reach.get(key), undefined, `${r.id} cannot reach ${x}:${y}: ${march.error}`);
          else assert.equal(reach.get(key), r.mp - march.state.regiments.find(o => o.id === r.id)!.mp, `${r.id} to ${x}:${y}`);
        }
      });
      assert.ok(seen.size > 1);
    });
  }
});
