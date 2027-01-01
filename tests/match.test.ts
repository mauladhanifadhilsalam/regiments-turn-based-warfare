import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { NATION_LIST, RULES_VERSION } from '../src/game/engine';
import { Army, CLAIM_AFTER, Seat, Terms, linkTo, newCode, readCode } from '../src/net/protocol';
import { Decision, Saved, choseArmy, claimed, entered, isCurrent, joined, left, madeReady, opened, ordered, resigned, seatOf, setTerms, shown, timeUp } from '../server/match';
import { readMessage } from '../server/read';
import { even, lock, unit } from './field';

const FRENCH: Army = { nation: 'french', doctrine: 'balanced', commander: 'Davout' };
const BRITISH: Army = { nation: 'british', doctrine: 'light', commander: 'Moore' };
const START = 1_000_000, MINUTE = 60_000;

/** The match after a change that must be made. */
const made = (decision: Decision): Saved => {
  if (!decision) throw new Error('Nothing changed.');
  if ('error' in decision) throw new Error(`Refused: ${decision.error}`);
  return lock(decision);
};
/** Why a change is refused; it must be. */
const why = (decision: Decision): string => {
  if (!decision || !('error' in decision)) throw new Error('Not refused.');
  return decision.error;
};

/** A match whose host plays the French and whose guest has just sat down with the British. */
const lobby = (terms: Partial<Terms> = {}) => {
  const m = made(joined(opened('BCDFGHJK', FRENCH, 'host key', 'host line'), BRITISH, 'guest key', 'guest line'));
  return made(setTerms(m, 1, { ...m.terms, seed: 'PARADE', first: 'host', ...terms }));
};
const bothReady = (m: Saved, roll = even) => made(madeReady(made(madeReady(m, 1, true, START, roll)), 2, true, START, roll));
/** The same match with the battle begun, the host to move. */
const battle = (terms: Partial<Terms> = {}) => bothReady(lobby(terms));

const order = (m: Saved, seat: Seat, n: number, what: Parameters<typeof ordered>[4], now = START) => ordered(m, seat, n, m.battle!.turn, what, now, even);
const anyOf = (m: Saved, seat: Seat) => m.battle!.regiments.find(r => r.owner === seat)!.id;

describe('before the battle', () => {
  test('the first to come with the code takes the second seat, and nobody after that', () => {
    const m = lobby();
    assert.equal(seatOf(m, 'host key'), 1);
    assert.equal(seatOf(m, 'guest key'), 2);
    assert.equal(seatOf(m, 'no key'), null);
    assert.equal(joined(m, BRITISH, 'third key', 'third line'), null);
  });

  test('a guest who has left gives the seat up to the next, but finds it again if nobody came', () => {
    const away = made(left(lobby(), 'guest line'));
    assert.equal(shown(away).sides[2]!.here, false);
    assert.equal(seatOf(away, 'guest key'), 2);
    assert.equal(shown(made(entered(away, 2, 'new line'))).sides[2]!.here, true);
    const taken = made(joined(away, BRITISH, 'third key', 'third line'));
    assert.equal(seatOf(taken, 'guest key'), null);
    assert.equal(seatOf(taken, 'third key'), 2);
    assert.equal(joined(made(left(battle(), 'guest line')), BRITISH, 'third key', 'third line'), null, 'not once the battle has begun');
  });

  test('a line that is gone says nothing of the player who has come back on another', () => {
    const back = made(entered(lobby(), 2, 'new line'));
    assert.equal(left(back, 'guest line'), null);
  });

  test('two players never command the same nation', () => {
    const m = made(joined(opened('BCDFGHJK', FRENCH, 'a', 'a'), FRENCH, 'b', 'b'));
    assert.notEqual(m.players[2]!.army.nation, 'french');
    assert.match(why(choseArmy(m, 2, FRENCH)), /already commands the French/);
    assert.equal(made(choseArmy(m, 1, { ...FRENCH, doctrine: 'guard' })).players[1].army.doctrine, 'guard');
  });

  test('only the host sets the terms, and then the guest is asked again', () => {
    const m = made(madeReady(made(madeReady(lobby(), 2, true, START, even)), 1, false, START, even));
    assert.match(why(setTerms(m, 2, m.terms)), /Only the player who made the battle/);
    const now = made(setTerms(m, 1, { ...m.terms, minutes: 10 }));
    assert.equal(now.terms.minutes, 10);
    assert.equal(now.players[2]!.ready, false);
    assert.ok(made(setTerms(m, 1, { ...m.terms, seed: '' })).terms.seed, 'an empty map code draws a new one');
  });

  test('a new choice of army takes back that player\'s own word only', () => {
    const m = made(madeReady(lobby(), 2, true, START, even));
    assert.equal(made(choseArmy(m, 1, { ...FRENCH, commander: 'Ney' })).players[2]!.ready, true);
    assert.equal(made(choseArmy(m, 2, { ...BRITISH, commander: 'Hill' })).players[2]!.ready, false);
  });

  test('the battle begins once both are ready and there', () => {
    const one = made(madeReady(lobby(), 1, true, START, even));
    assert.equal(one.battle, null);
    const gone = made(left(one, 'host line'));
    assert.equal(gone.players[1].ready, false, 'whoever leaves takes the word back');
    assert.equal(made(madeReady(gone, 2, true, START, even)).battle, null);
    const m = battle();
    assert.equal(m.battle!.gameMode, 'online');
    assert.equal(m.battle!.seed, 'PARADE');
    assert.deepEqual(m.battle!.nations, { 1: 'french', 2: 'british' });
    assert.deepEqual(m.battle!.commanders, { 1: 'Davout', 2: 'Moore' });
    assert.deepEqual(m.battle!.doctrines, { 1: 'balanced', 2: 'light' });
    assert.equal(m.deadline, START + 3 * MINUTE);
    assert.match(why(choseArmy(m, 1, FRENCH)), /has begun/);
    assert.match(why(setTerms(m, 1, m.terms)), /has begun/);
  });

  test('whoever is to move first gets the south, and keeps the key', () => {
    const m = battle({ first: 'guest' });
    assert.deepEqual(m.battle!.nations, { 1: 'british', 2: 'french' });
    assert.equal(seatOf(m, 'guest key'), 1);
    assert.equal(seatOf(m, 'host key'), 2);
    const nations = [0.1, 0.9].map(luck => bothReady(lobby({ first: 'random' }), () => luck).battle!.nations[1]);
    assert.deepEqual(nations, ['french', 'british']);
  });

  test('every nation can take the field against the next', () => {
    NATION_LIST.forEach((nation, i) => {
      const host: Army = { nation, doctrine: 'national', commander: 'A' }, guest: Army = { nation: NATION_LIST[(i + 1) % NATION_LIST.length], doctrine: 'guard', commander: 'B' };
      assert.ok(bothReady(made(joined(opened('BCDFGHJK', host, 'a', 'a'), guest, 'b', 'b'))).battle!.regiments.length > 10);
    });
  });
});

describe('in the battle', () => {
  test('only the player whose turn it is gives orders, and only to the army of that seat', () => {
    const m = battle();
    assert.match(why(order(m, 2, 1, { type: 'hold', unit: anyOf(m, 2) })), /not your turn/);
    assert.match(why(order(m, 2, 1, { type: 'end' })), /not your turn/);
    assert.match(why(order(m, 1, 1, { type: 'hold', unit: anyOf(m, 2) })), /belongs to P2/);
    assert.ok(made(order(m, 1, 1, { type: 'hold', unit: anyOf(m, 1) })));
    assert.match(why(ordered(lobby(), 1, 1, 1, { type: 'end' }, START, even)), /not begun/);
  });

  test('an order sent twice is carried out once', () => {
    const m = battle(), once = made(order(m, 1, 1, { type: 'hold', unit: anyOf(m, 1) }));
    assert.equal(once.players[1].done, 1);
    assert.equal(order(once, 1, 1, { type: 'hold', unit: anyOf(m, 1) }), null);
  });

  test('a refused order changes nothing, and its number is still free', () => {
    const m = battle();
    why(order(m, 1, 1, { type: 'mv', unit: anyOf(m, 1), to: { x: 50, y: 50 } }));
    assert.ok(made(order(m, 1, 1, { type: 'hold', unit: anyOf(m, 1) })));
  });

  test('an order from an earlier turn is not carried out in a later one', () => {
    let m = battle();
    m = made(order(m, 1, 1, { type: 'end' }));
    m = made(order(m, 2, 1, { type: 'end' }));
    assert.equal(m.battle!.turn, 2);
    assert.match(why(ordered(m, 1, 2, 1, { type: 'end' }, START, even)), /That turn is over/);
  });

  test('the clock starts afresh with each turn, and not with each order', () => {
    const m = battle(), held = made(order(m, 1, 1, { type: 'hold', unit: anyOf(m, 1) }, START + MINUTE));
    assert.equal(held.deadline, START + 3 * MINUTE);
    assert.equal(made(order(held, 1, 2, { type: 'end' }, START + 2 * MINUTE)).deadline, START + 5 * MINUTE);
    assert.equal(battle({ minutes: 0 }).deadline, null);
  });

  test('a victory stops the clock', () => {
    const m = battle(), [{ x, y }] = m.battle!.map.flat().filter(t => t.terrain === 'command_center' && t.owner === 2);
    const close = lock({ ...m, battle: { ...m.battle!, regiments: [unit('p1-l1', 'line_infantry', x, y + 1), unit('p2-l1', 'line_infantry', x, y + 5)] } });
    const won = made(order(close, 1, 1, { type: 'mv', unit: 'p1-l1', to: { x, y } }));
    assert.deepEqual([won.battle!.winner, won.deadline], [1, null]);
  });

  test('when the time is up the turn ends, and the orders given stand', () => {
    const m = battle(), id = anyOf(m, 1), turned = made(order(m, 1, 1, { type: 'face', unit: id, facing: 'east' }));
    assert.equal(timeUp(turned, START + 3 * MINUTE - 1), null);
    const over = made(timeUp(turned, START + 3 * MINUTE));
    assert.equal(over.battle!.currentPlayer, 2);
    assert.equal(over.battle!.regiments.find(r => r.id === id)!.facing, 'east');
    assert.equal(over.deadline, START + 6 * MINUTE);
    assert.equal(over.players[1].missed, 0, 'a player who gave orders has missed nothing');
    assert.match(over.battle!.battlefieldLogs.join('\n'), /Player 1's time is up\./);
    assert.equal(timeUp(battle({ minutes: 0 }), START * 99), null);
  });

  test('a player who misses two turns in a row can be told to give up the field', () => {
    let m = battle(), now = START;
    const runOut = () => { now = m.deadline!; m = made(timeUp(m, now)); };
    runOut();
    m = made(order(m, 2, 1, { type: 'end' }, now));
    assert.match(why(claimed(m, 2)), new RegExp(`missed ${CLAIM_AFTER} turns`));
    runOut();
    assert.equal(shown(m).sides[1].missed, 2);
    assert.match(why(claimed(m, 1)), /missed 2 turns/);
    const won = made(claimed(m, 2));
    assert.equal(won.battle!.winner, 2);
    assert.equal(won.battle!.conceded, 'timeout');
    assert.equal(won.deadline, null);
    // One order is enough to be back.
    m = made(order(m, 2, 2, { type: 'end' }, now));
    m = made(order(m, 1, 1, { type: 'hold', unit: anyOf(m, 1) }, now));
    assert.match(why(claimed(m, 2)), /missed 2 turns/);
  });

  test('a player may resign at any time, and then nothing more happens', () => {
    const over = made(resigned(battle(), 2));
    assert.equal(over.battle!.winner, 1);
    assert.equal(over.battle!.conceded, 'resignation');
    assert.equal(timeUp(over, START * 99), null);
    assert.match(why(order(over, 1, 1, { type: 'end' })), /is over/);
    assert.match(why(resigned(over, 1)), /is over/);
    assert.match(why(claimed(over, 1)), /is over/);
    assert.match(why(resigned(lobby(), 1)), /not begun/);
  });

  test('every change is one step further, so that older news is known as such', () => {
    const m = battle();
    assert.equal(made(order(m, 1, 1, { type: 'end' })).seq, m.seq + 1);
    assert.equal(made(left(m, 'host line')).seq, m.seq + 1);
  });

  test('what is shown has no keys and no lines in it', () => {
    const m = made(order(battle(), 1, 1, { type: 'end' })), text = JSON.stringify(shown(m));
    for (const secret of ['host key', 'guest key', 'host line', 'guest line']) assert.ok(!text.includes(secret), secret);
    assert.deepEqual(Object.keys(shown(m)).sort(), ['battle', 'code', 'sides', 'terms']);
  });

  test('a battle from before a change of the rules is known as one', () => {
    assert.ok(isCurrent(battle()));
    assert.ok(!isCurrent({ ...battle(), rules: RULES_VERSION - 1 }));
  });
});

describe('a battle\'s code', () => {
  test('reads back however it is written down', () => {
    const code = newCode(even);
    assert.equal(code.length, 8);
    for (const text of [code, code.toLowerCase(), ` ${code.slice(0, 4)} ${code.slice(4)} `, `${code.slice(0, 4)}-${code.slice(4)}`, linkTo(code, 'https://example.com/game/?a=1#old')]) assert.equal(readCode(text), code);
    for (const text of ['', 'BCDFGHJ', `${code}2`, 'AEIOU234', 'https://example.com/']) assert.equal(readCode(text), null);
  });
});

describe('a message', () => {
  const read = (m: unknown) => readMessage(JSON.stringify(m));
  const hello = { t: 'hello', protocol: 1, rules: 6, key: '0123456789abcdef', army: FRENCH };

  test('is read with nothing in it but what belongs there', () => {
    assert.deepEqual(read({ ...hello, seat: 2, army: { ...FRENCH, portrait: 'data:' } }), hello);
    assert.deepEqual(read({ ...hello, code: 'bcdf ghjk' }), { ...hello, code: 'BCDFGHJK' });
    assert.deepEqual(read({ t: 'order', n: 1, turn: 2, order: { type: 'mv', unit: 'p1-l1', to: { x: 1, y: 2, z: 3 }, roll: 1 } }), { t: 'order', n: 1, turn: 2, order: { type: 'mv', unit: 'p1-l1', to: { x: 1, y: 2 } } });
    for (const order of [
      { type: 'end' }, { type: 'eg', unit: 'a', target: 'b' }, { type: 'face', unit: 'a', facing: 'left' }, { type: 'ent', unit: 'a' }, { type: 'box', unit: 'a' },
      { type: 'pal', unit: 'a' }, { type: 'hold', unit: 'a' }, { type: 'spawn', kind: 'line_infantry' }, { type: 'spawn', kind: 'line_infantry', at: { x: 1, y: 2 } },
    ]) assert.deepEqual(read({ t: 'order', n: 1, turn: 1, order }), { t: 'order', n: 1, turn: 1, order });
    for (const m of [{ t: 'resign' }, { t: 'claim' }, { t: 'ping' }, { t: 'ready', ready: true }, { t: 'terms', terms: { seed: 'PARADE', first: 'guest', minutes: 0 } }]) assert.deepEqual(read(m), m);
  });

  test('that makes no sense is not read', () => {
    assert.equal(readMessage('{'), null);
    for (const m of [
      null, 1, 'x', [], {}, { t: 'toString' }, { t: 'ready' }, { t: 'ready', ready: 1 },
      { ...hello, key: 'short' }, { ...hello, key: 5 }, { ...hello, key: 'x'.repeat(65) }, { ...hello, code: 'AEIOU' }, { ...hello, code: { toString: 1 } }, { ...hello, army: undefined },
      { ...hello, army: { ...FRENCH, nation: 'martian' } }, { ...hello, army: { ...FRENCH, nation: '__proto__' } }, { ...hello, army: { ...FRENCH, commander: 5 } }, { ...hello, protocol: '1' },
      { t: 'terms', terms: { seed: 'A', first: 'me', minutes: 3 } }, { t: 'terms', terms: { seed: 'A', first: 'host', minutes: 2 } }, { t: 'terms', terms: { first: 'host', minutes: 3 } },
      ...[
        { type: 'mv', unit: 'a' }, { type: 'mv', unit: 'a', to: { x: -1, y: 0 } }, { type: 'mv', unit: 'a', to: { x: 1.5, y: 0 } }, { type: 'mv', unit: 'a', to: { x: '1', y: 0 } }, { type: 'mv', to: { x: 1, y: 1 } },
        { type: 'eg', unit: 'a' }, { type: 'eg', unit: 'x'.repeat(25), target: 'b' }, { type: 'face', unit: 'a', facing: 'up' }, { type: 'spawn' }, { type: 'spawn', kind: 'constructor' }, { type: 'spawn', kind: 'line_infantry', at: 5 }, { type: 'win', unit: 'a' }, 'end', null,
      ].map(order => ({ t: 'order', n: 1, turn: 1, order })),
      { t: 'order', turn: 1, order: { type: 'end' } }, { t: 'order', n: -1, turn: 1, order: { type: 'end' } }, { t: 'order', n: 1, order: { type: 'end' } },
    ]) assert.equal(read(m), null, JSON.stringify(m));
  });

  test('has names in it that can be shown on someone else\'s screen', () => {
    const nameOf = (commander: string) => { const m = read({ t: 'army', army: { ...FRENCH, commander } }); return m?.t === 'army' && m.army.commander; };
    assert.equal(nameOf('  Józef   Poniatowski '), 'Józef Poniatowski');
    assert.equal(nameOf('O’Donnell-Smith Jr. 2'), 'O’Donnell-Smith Jr. 2');
    assert.equal(nameOf('<b>Ney</b>\u202E\u0000\n'), 'bNeyb');
    assert.equal(nameOf('Багратион'), 'Багратион');
    assert.equal(nameOf('x'.repeat(500)).length, nameOf('x'.repeat(41)).length);
    assert.ok(nameOf('<>') , 'a name with nothing left gets the usual one');
  });
});
