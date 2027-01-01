import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Battle, GameState } from '../src/game/types';
import { getInitialState, newBattle, seededRandom } from '../src/game/engine';
import { runCommands } from '../src/game/commands';
import { giveOrder } from '../src/game/orders';
import { applied, changes } from '../src/net/patch';
import { turnOf } from './bot';
import { done, field, lock, unit } from './field';

/** A value as it arrives at the other end of a line. */
const sent = <T>(value: T): T => lock(JSON.parse(JSON.stringify(value)));

/** What two players share of a battle on a screen. */
const shared = ({ selectedUnitId, animations, cliHistory, aiConfigs, monologueHistory, ...battle }: GameState): Battle => sent(battle);

/** Every battle on the way from the opening to the end, or to turn 30. */
function* battlesOn(map: string): Generator<Battle> {
  const luck = seededRandom(`${map} general`), roll = seededRandom(`${map} dice`);
  let state: GameState = { ...getInitialState({ 1: 'austrian', 2: 'russian' }, map, { 1: 'balanced', 2: 'national' }), gameMode: 'manual' };
  yield shared(state);
  while (!state.winner && state.turn <= 30) {
    for (const command of turnOf(() => state, luck)) {
      state = runCommands(state, command, { roll }).state;
      yield shared(state);
      if (state.winner) break;
    }
  }
}

describe('what has changed in a battle', () => {
  test('makes the battle after out of the battle before', () => {
    let count = 0, bytes = 0;
    for (const map of ['PATCHES', 'SEAMS', 'STITCHES']) {
      let before: Battle | null = null, earlier: Battle | null = null;
      for (const after of battlesOn(map)) {
        if (!before) { before = earlier = after; continue; }
        const patch = sent(changes(before, after));
        before = lock(applied(before, patch));
        assert.deepEqual(before, after);
        count++;
        bytes += JSON.stringify(patch).length;
        // A server that did not hear of every save goes from one it knows straight to a later one.
        if (count % 7 === 0) {
          assert.deepEqual(applied(earlier!, sent(changes(earlier!, after))), after);
          earlier = after;
        }
      }
    }
    assert.ok(count > 700, `only ${count} changes`);
    assert.ok(bytes / count < 500, `${Math.round(bytes / count)} bytes a change`);
  });

  test('is nothing if nothing has', () => {
    const battle = lock(newBattle());
    assert.deepEqual(changes(battle, sent(battle)), {});
    assert.deepEqual(applied(battle, {}), battle);
  });

  test('is small, and leaves everything else as the very same objects, so that a screen need not draw it again', () => {
    const battle = lock(newBattle()), { id } = battle.regiments.find(r => r.owner === 1)!, held = giveOrder(battle, { type: 'hold', unit: id });
    assert.ok('state' in held);
    const patch = changes(battle, held.state), next = applied(battle, sent(patch));
    assert.deepEqual(patch, { regiments: [{ id, holding: true }] });
    assert.equal(next.map, battle.map);
    assert.deepEqual(next.regiments.filter((r, i) => r !== battle.regiments[i]).map(r => r.id), [id]);
  });

  test('covers regiments that arrive and fall, ground that changes hands, and the turn', () => {
    const mine = unit('p1-l1', 'line_infantry', 5, 5, { facing: 'north' }), last = unit('p2-l1', 'line_infantry', 5, 4, { men: 1 });
    const before = field([mine, last, unit('p2-l2', 'line_infantry', 15, 2)], [{ x: 6, y: 5, terrain: 'supply_node' }], { supply: { 1: 500, 2: 100 } });
    let after = done(before, { type: 'eg', unit: 'p1-l1', target: 'p2-l1' }).state;
    after = done(after, { type: 'spawn', kind: 'line_infantry' }).state;
    after = done(after, { type: 'end' }).state;
    const patch = changes(before, after);
    assert.deepEqual(patch.gone, ['p2-l1']);
    assert.equal(patch.regiments!.find(r => r.id !== 'p1-l1' && r.id !== 'p2-l2')!.type, 'line_infantry');
    assert.equal(patch.set!.currentPlayer, 2);
    assert.ok(patch.log!.length >= 3);
    assert.deepEqual(sent(applied(before, sent(patch))), sent(after));
  });
});
