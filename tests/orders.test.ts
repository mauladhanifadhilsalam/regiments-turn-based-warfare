import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { arrivalTiles, seededRandom } from '../src/game/engine';
import { Order } from '../src/game/orders';
import { done, field, find, refused, unit } from './field';

const line = (id: string, x: number, y: number, more = {}) => unit(id, 'line_infantry', x, y, more);
const mv = (id: string, x: number, y: number): Order => ({ type: 'mv', unit: id, to: { x, y } });
const eg = (id: string, target: string): Order => ({ type: 'eg', unit: id, target });

describe('marching', () => {
  test('costs what the ground costs, and the regiment faces the way it went', () => {
    const { state, log, events, note } = done(field([line('p1-l1', 5, 12)], [{ x: 6, y: 12, terrain: 'mountain' }]), mv('p1-l1', 6, 12));
    const { x, y, mp, facing, name } = find(state, 'p1-l1');
    assert.deepEqual({ x, y, mp, facing }, { x: 6, y: 12, mp: 1, facing: 'east' });
    assert.deepEqual(log, [`[p1-l1] ${name} moved to (6, 12).`]);
    assert.equal(state.battlefieldLogs[0], log[0]);
    assert.equal(note, 'Moved [p1-l1] to (6,12). Cost: 2 MP.');
    assert.deepEqual(events, [{ type: 'move', fromX: 5, fromY: 12, toX: 6, toY: 12, unitType: 'line_infantry' }]);
  });

  test('takes two steps to a corner tile, for everyone on land', () => {
    assert.equal(find(done(field([line('p1-l1', 5, 12)]), mv('p1-l1', 6, 11)).state, 'p1-l1').mp, 1);
    assert.match(refused(field([line('p1-l1', 5, 12, { mp: 1 })]), mv('p1-l1', 6, 11)), /a corner tile is two steps\) takes 2, and \[p1-l1\] .* has 1\.$/);
    assert.equal(find(done(field([unit('p1-h1', 'hussars', 5, 12)]), mv('p1-h1', 6, 11)).state, 'p1-h1').mp, 4);
  });

  test('goes by the cheapest way', () => {
    const start = field([line('p1-l1', 5, 12)], [
      { x: 5, y: 11, terrain: 'mountain' }, { x: 4, y: 12, terrain: 'road' }, { x: 4, y: 11, terrain: 'road' }, { x: 4, y: 10, terrain: 'road' },
    ]);
    assert.equal(find(done(start, mv('p1-l1', 5, 10)).state, 'p1-l1').mp, 0.5);
  });

  test('stops at other regiments and at the end of its strength', () => {
    const start = field([line('p1-l1', 5, 12), line('p1-l2', 5, 11), line('p2-l1', 4, 12), line('p1-l3', 6, 12), line('p1-l4', 5, 13), line('p1-l5', 15, 15)]);
    assert.match(refused(start, mv('p1-l1', 5, 11)), /^5:11 is taken by \[p1-l2\]/);
    assert.match(refused(start, mv('p1-l1', 4, 12)), /^4:12 is taken by \[p2-l1\]/);
    assert.match(refused(start, mv('p1-l1', 5, 10)), /^No way to 5:10/);
    assert.match(refused(start, mv('p1-l5', 15, 11)), /^Insufficient MP: the march to 15:11 takes 4, and/);
    assert.match(refused(start, mv('p1-l1', 5, 20)), /^There is no tile 5:20\.$/);
    assert.match(refused(start, mv('p1-l1', -1, 5)), /^There is no tile -1:5\.$/);
  });

  test('is not for a regiment dug in, in square or behind palisades', () => {
    assert.match(refused(field([line('p1-l1', 5, 12, { isEntrenched: true })]), mv('p1-l1', 5, 11)), /entrenched/);
    assert.match(refused(field([line('p1-l1', 5, 12, { isBoxFormation: true })]), mv('p1-l1', 5, 11)), /Box Formation/);
    assert.match(refused(field([unit('p1-c1', 'cannon', 5, 12, { isPalisaded: true })]), mv('p1-c1', 5, 11)), /palisaded/);
  });

  test('to where it stands is free and changes nothing', () => {
    const start = field([line('p1-l1', 5, 12, { mp: 0 })]), { state, log, events } = done(start, mv('p1-l1', 5, 12));
    assert.equal(state, start);
    assert.deepEqual([log, events], [[], []]);
  });

  test('through a gap in an enemy line is for horse alone, and costs them 15% of their men', () => {
    const gap = [line('p2-l1', 4, 8), line('p2-l2', 6, 8)];
    assert.match(refused(field([line('p1-l1', 5, 9), ...gap]), mv('p1-l1', 5, 8)), /^5:8 is a gap in an enemy line/);
    const { state, log, events } = done(field([unit('p1-h1', 'hussars', 5, 9), ...gap]), mv('p1-h1', 5, 7));
    assert.equal(find(state, 'p1-h1').men, 340);
    assert.match(log[0], /took fire in the gap in the enemy line at \(5, 8\): 60 men lost\.$/);
    assert.match(log[1], /moved to \(5, 7\)\.$/);
    assert.deepEqual(events.map(e => [e.type, e.damage]), [['gauntlet', 60], ['move', undefined]]);
  });

  test('keeps a boat on the river, where a corner is one step', () => {
    const start = field([unit('p1-gb1', 'gunboats', 5, 12)], [{ x: 5, y: 12, terrain: 'river' }, { x: 6, y: 11, terrain: 'river' }]);
    assert.equal(find(done(start, mv('p1-gb1', 6, 11)).state, 'p1-gb1').mp, 3);
    assert.match(refused(start, mv('p1-gb1', 5, 11)), /^No way there by water/);
  });

  test('takes supply nodes and the Capture Point, and starts its count anew', () => {
    const node = done(field([line('p1-l1', 5, 12)], [{ x: 5, y: 11, terrain: 'supply_node', owner: 2 }]), mv('p1-l1', 5, 11));
    assert.equal(node.state.map[11][5].owner, 1);
    assert.match(node.log[1], /has captured a Supply Node!$/);
    const point = done(field([line('p1-l1', 10, 11)], [], { capturePointOwner: 2, capturePointTurns: 4 }), mv('p1-l1', 10, 10)).state;
    assert.deepEqual([point.map[10][10].owner, point.capturePointOwner, point.capturePointTurns, point.winner], [1, 1, 0, null]);
    const mine = done(field([line('p1-l1', 5, 12)], [{ x: 5, y: 11, terrain: 'supply_node', owner: 1 }]), mv('p1-l1', 5, 11));
    assert.equal(mine.log.length, 1);
  });

  test('into the enemy Command Center wins, and not into its own', () => {
    const { state, log } = done(field([line('p1-l1', 10, 1), line('p2-l1', 5, 5)]), mv('p1-l1', 10, 0));
    assert.equal(state.winner, 1);
    assert.match(log[1], /has captured the enemy Command Center!$/);
    assert.equal(done(field([line('p1-l1', 10, 18)]), mv('p1-l1', 10, 19)).state.winner, null);
  });
});

describe('fighting', () => {
  test('costs a movement point and the attack of this turn, and both sides count their losses', () => {
    const { state, log, events } = done(field([line('p1-l1', 5, 10), line('p2-l1', 5, 8)]), eg('p1-l1', 'p2-l1'));
    const us = find(state, 'p1-l1'), them = find(state, 'p2-l1');
    assert.deepEqual([us.mp, us.hasAttacked], [2, true]);
    assert.ok(them.men < 1000 && us.men < 1000);
    assert.equal(log[0], `[p1-l1] ${us.name} engaged [p2-l1] ${them.name}. Men lost: [p2-l1] ${1000 - them.men}, [p1-l1] ${1000 - us.men}.`);
    assert.deepEqual(events.slice(0, 2).map(e => [e.type, e.damage]), [['attack', undefined], ['damage', 1000 - them.men]]);
  });

  test('is a bayonet charge at arm\'s length', () => {
    assert.match(done(field([line('p1-l1', 5, 9), line('p2-l1', 5, 8)]), eg('p1-l1', 'p2-l1')).log[0], /charged .* with the bayonet\. Men lost/);
  });

  test('is as lucky as its dice, and rolls no others', () => {
    const start = field([line('p1-l1', 5, 10), line('p2-l1', 5, 8)]), men = (roll: () => number) => find(done(start, eg('p1-l1', 'p2-l1'), roll).state, 'p2-l1').men;
    assert.equal(men(seededRandom('A')), men(seededRandom('A')));
    assert.ok(men(() => 0.99) < men(() => 0));
    const random = Math.random;
    Math.random = () => { throw new Error('rolled its own dice'); };
    try { men(() => 0.5); } finally { Math.random = random; }
  });

  test('needs an enemy in range and in the arc of fire', () => {
    const start = field([line('p1-l1', 5, 10), line('p1-l2', 6, 10), line('p2-l1', 5, 7), line('p2-l2', 5, 12), unit('p1-h1', 'hussars', 14, 5), unit('p2-gb1', 'gunboats', 15, 5)], [{ x: 15, y: 5, terrain: 'river' }]);
    assert.match(refused(start, eg('p1-l1', 'p2-l9')), /^Target "p2-l9" not found\.$/);
    assert.match(refused(start, eg('p1-l1', 'p1-l2')), /is on your own side\.$/);
    assert.match(refused(start, eg('p1-l1', 'p2-l1')), /is out of range: 3 tiles away, and .* reaches 2\.$/);
    assert.match(refused(start, eg('p1-l1', 'p2-l2')), /is outside the firing arc of .*, which faces north\.$/);
    assert.match(refused(start, eg('p1-h1', 'p2-gb1')), /only fire reaches a boat\.$/);
  });

  test('happens once a turn, with a movement point to spare', () => {
    const foe = line('p2-l1', 5, 8);
    assert.match(refused(field([line('p1-l1', 5, 10, { hasAttacked: true }), foe]), eg('p1-l1', 'p2-l1')), /has already attacked this turn\.$/);
    assert.match(refused(field([line('p1-l1', 5, 10, { mp: 0.5 }), foe]), eg('p1-l1', 'p2-l1')), /^Insufficient MP: attacking costs 1, and .* has 0\.5\.$/);
  });

  test('against the last regiment of an army wins the battle', () => {
    const { state, log } = done(field([line('p1-l1', 5, 9), line('p2-l1', 5, 8, { men: 20 })]), eg('p1-l1', 'p2-l1'));
    assert.equal(state.winner, 1);
    assert.deepEqual(state.regiments.map(r => r.id), ['p1-l1']);
    assert.match(log[log.length - 1], /^\[p2-l1\] .* has been routed!$/);
  });
});

describe('standing', () => {
  const change = (type: 'ent' | 'box' | 'pal' | 'hold', id: string): Order => ({ type, unit: id });

  test('turning costs a movement point and stays out of the log', () => {
    const start = field([line('p1-l1', 5, 12)]), turn = (facing: Extract<Order, { type: 'face' }>['facing'], from = start) => done(from, { type: 'face', unit: 'p1-l1', facing });
    assert.deepEqual([find(turn('left').state, 'p1-l1').facing, find(turn('right').state, 'p1-l1').facing, find(turn('south').state, 'p1-l1').facing], ['west', 'east', 'south']);
    assert.equal(find(turn('left').state, 'p1-l1').mp, 2);
    assert.deepEqual(turn('left').log, []);
    assert.equal(turn('north').state, start);
    assert.match(refused(field([line('p1-l1', 5, 12, { mp: 0 })]), { type: 'face', unit: 'p1-l1', facing: 'left' }), /^Insufficient MP: turning costs 1/);
    assert.match(refused(field([unit('p1-c1', 'cannon', 5, 12, { isPalisaded: true })]), { type: 'face', unit: 'p1-c1', facing: 'left' }), /cannot turn while palisaded/);
  });

  test('digging in takes all movement points, and leaving takes one', () => {
    const dug = done(field([line('p1-l1', 5, 12)]), change('ent', 'p1-l1'));
    assert.deepEqual([find(dug.state, 'p1-l1').isEntrenched, find(dug.state, 'p1-l1').mp, dug.events.length], [true, 0, 1]);
    assert.match(refused(dug.state, change('ent', 'p1-l1')), /^Insufficient MP: leaving the earthworks costs 1/);
    const left = find(done(field([line('p1-l1', 5, 12, { isEntrenched: true })]), change('ent', 'p1-l1')).state, 'p1-l1');
    assert.deepEqual([left.isEntrenched, left.mp], [false, 2]);
    assert.match(refused(field([line('p1-l1', 10, 10)]), change('ent', 'p1-l1')), /Capture Point/);
    assert.match(refused(field([unit('p1-gb1', 'gunboats', 5, 12)], [{ x: 5, y: 12, terrain: 'river' }]), change('ent', 'p1-gb1')), /it is a boat/);
  });

  test('a square is for infantry of the line, one movement point each way', () => {
    const square = done(field([line('p1-l1', 5, 12)]), change('box', 'p1-l1'));
    assert.deepEqual([find(square.state, 'p1-l1').isBoxFormation, find(square.state, 'p1-l1').mp], [true, 2]);
    assert.match(square.log[0], /has formed Box Formation\.$/);
    const again = done(square.state, change('box', 'p1-l1'));
    assert.deepEqual([find(again.state, 'p1-l1').isBoxFormation, find(again.state, 'p1-l1').mp], [false, 1]);
    assert.match(refused(field([unit('p1-li1', 'light_infantry', 5, 12)]), change('box', 'p1-li1')), /only infantry of the line can/);
  });

  test('palisades are for guns, and take all movement points each way', () => {
    const fenced = done(field([unit('p1-c1', 'cannon', 5, 12)]), change('pal', 'p1-c1'));
    assert.deepEqual([find(fenced.state, 'p1-c1').isPalisaded, find(fenced.state, 'p1-c1').mp], [true, 0]);
    const freed = find(done(field([unit('p1-c1', 'cannon', 5, 12, { isPalisaded: true })]), change('pal', 'p1-c1')).state, 'p1-c1');
    assert.deepEqual([freed.isPalisaded, freed.mp], [false, 0]);
    assert.match(refused(field([line('p1-l1', 5, 12)]), change('pal', 'p1-l1')), /only cannon and gun batteries can/);
  });

  test('holding its ground costs nothing', () => {
    const held = find(done(field([line('p1-l1', 5, 12)]), change('hold', 'p1-l1')).state, 'p1-l1');
    assert.deepEqual([held.holding, held.mp], [true, 3]);
  });
});

describe('the army', () => {
  test('is called up beside the Command Center, for supply, and acts from the next turn', () => {
    const { state, log } = done(field([line('p2-l1', 5, 5)], [], { supply: { 1: 700, 2: 0 } }), { type: 'spawn', kind: 'line_infantry' });
    const r = state.regiments[state.regiments.length - 1];
    assert.deepEqual([r.owner, r.mp, r.hasAttacked, state.supply[1]], [1, 0, true, 400]);
    assert.ok(Math.max(Math.abs(r.x - 10), Math.abs(r.y - 19)) === 1);
    assert.deepEqual(log, [`Reinforcements arrived: [${r.id}] ${r.name} at (${r.x}, ${r.y}).`]);
    assert.match(refused(state, { type: 'spawn', kind: 'cannon' }), /^Insufficient supply for cannon\. Need 600, have 400\.$/);
  });

  test('raises only its own country\'s regiments, where they may arrive', () => {
    const start = field([line('p2-l1', 5, 5)], [], { supply: { 1: 2000, 2: 0 }, nations: { 1: 'russian', 2: 'british' } });
    assert.match(refused(start, { type: 'spawn', kind: 'marines' }), /^Only the British army can raise the Royal Marines\.$/);
    assert.match(refused(start, { type: 'spawn', kind: 'line_infantry', at: { x: 0, y: 12 } }), /you cannot choose the tile/);
    const edge = arrivalTiles(start, 1, 'cossacks').find(t => t.x === 0)!, r = done(start, { type: 'spawn', kind: 'cossacks', at: edge }).state.regiments[1];
    assert.deepEqual([r.x, r.y], [edge.x, edge.y]);
    assert.ok(refused(start, { type: 'spawn', kind: 'cossacks', at: { x: 5, y: 6 } }));
  });

  test('is fresh again when the turn passes, and supply comes in for the next player', () => {
    const start = field([line('p1-l1', 5, 12, { mp: 0, hasAttacked: true, holding: true }), line('p2-l1', 5, 5, { mp: 0 })], [], { supply: { 1: 100, 2: 100 } });
    const first = done(start, { type: 'end' }), second = done(first.state, { type: 'end' });
    assert.deepEqual([first.state.currentPlayer, first.state.turn, second.state.currentPlayer, second.state.turn], [2, 1, 1, 2]);
    assert.ok(first.state.regiments.every(r => r.mp === r.maxMp && !r.hasAttacked && !r.holding));
    assert.ok(first.state.supply[2] > 100 && first.state.supply[1] === 100 && second.state.supply[1] > 100);
    assert.deepEqual([first.log, second.log], [["Turn 1: Player 2's turn."], ["Turn 2: Player 1's turn."]]);
  });

  test('loses its supply to raiders near its stores', () => {
    const { state, log, events } = done(field([unit('p1-gu1', 'guerrilleros', 10, 4), line('p2-l1', 5, 5)], [], { supply: { 1: 0, 2: 0 } }), { type: 'end' });
    assert.equal(state.supply[2], 0);
    assert.ok(state.supply[1] > 0);
    assert.equal(log[0], `Player 1 waylaid ${state.supply[1]} supply on its way to Player 2.`);
    assert.deepEqual(events, [{ type: 'notice', fromX: 10, fromY: 4, text: `+${state.supply[1]} supply` }]);
  });

  test('wins by holding the Capture Point for five of its turns', () => {
    let state = field([line('p1-l1', 10, 10), line('p2-l1', 5, 5)], [{ x: 10, y: 10, terrain: 'capture_point', owner: 1 }], { capturePointOwner: 1 });
    for (let turn = 1; turn <= 5; turn++) {
      assert.equal(state.winner, null);
      state = done(state, { type: 'end' }).state;
      if (turn < 5) state = done(state, { type: 'end' }).state;
    }
    assert.equal(state.winner, 1);
  });
});

describe('who may give orders', () => {
  const orders: Order[] = [mv('p1-l1', 5, 11), eg('p1-l1', 'p2-l1'), { type: 'face', unit: 'p1-l1', facing: 'left' }, { type: 'ent', unit: 'p1-l1' }, { type: 'box', unit: 'p1-l1' }, { type: 'pal', unit: 'p1-l1' }, { type: 'hold', unit: 'p1-l1' }];
  const regiments = [line('p1-l1', 5, 10), line('p2-l1', 5, 8)];

  test('the player whose turn it is, to regiments of their own', () => {
    for (const order of orders) assert.equal(refused(field(regiments, [], { currentPlayer: 2 }), order), 'Unit "p1-l1" belongs to P1.');
    for (const order of orders) assert.equal(refused(field(regiments.slice(1)), order), 'Unit "p1-l1" not found.');
  });

  test('nobody once the battle is won', () => {
    for (const order of [...orders, { type: 'spawn', kind: 'line_infantry' }, { type: 'end' }] as Order[]) {
      assert.equal(refused(field(regiments, [], { winner: 2, supply: { 1: 999, 2: 999 } }), order), 'The battle is over: Player 2 has won.');
    }
  });
});
