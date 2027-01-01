import assert from 'node:assert/strict';
import net from 'node:net';
import { after, describe, test } from 'node:test';
import { Firestore } from '@google-cloud/firestore';
import { ClientOptions, WebSocket as OtherProgram } from 'ws';
import { Battle, GameEvent, GameState } from '../src/game/types';
import { Dice, getInitialState, seededRandom } from '../src/game/engine';
import { commandsIn } from '../src/game/commands';
import { Order } from '../src/game/orders';
import { Answer, View, newKey, openMatch } from '../src/net/client';
import { Army, Seat } from '../src/net/protocol';
import { typedOnline } from '../src/net/typed';
import { firestoreStore } from '../server/firestore';
import { Saved } from '../server/match';
import { Options, startServer } from '../server/server';
import { Kept, Store, memoryStore } from '../server/store';
import { turnOf } from './bot';

/*
 * Real pages (without their screens) talk to real servers, over lines that break. The matches are kept
 * in memory, or in the Firestore emulator if FIRESTORE_EMULATOR_HOST says where one is running.
 */

const FRENCH: Army = { nation: 'french', doctrine: 'balanced', commander: 'Davout' };
const BRITISH: Army = { nation: 'british', doctrine: 'light', commander: 'Moore' };

const pause = (ms: number) => new Promise(done => setTimeout(done, ms));
const closing = { pages: [] as (() => unknown)[], servers: [] as (() => unknown)[], stores: [] as (() => unknown)[] };
after(async () => { for (const all of [closing.pages, closing.servers, closing.stores]) await Promise.all(all.map(close => close())); });

const newStore = (): Store => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) return memoryStore();
  const db = new Firestore({ projectId: 'demo-regiments' });
  closing.stores.push(() => db.terminate());
  return firestoreStore(db, `battles-${newKey()}`);
};

/** A server in as much of a hurry as the tests are. */
const serve = async (store: Store, more: Partial<Options> = {}) => {
  const server = await startServer({
    store, report: error => { throw error; }, ...more,
    patience: { burst: 1e6, perSecond: 1e6, away: 30, grace: 20, ...more.patience },
  });
  closing.servers.push(server.stop);
  return server;
};

/** A cable between pages and servers that can be cut. Every call goes to one of the servers, as it does in the cloud. */
const cable = async (ports: number[], luck: Dice) => {
  const ends = new Set<net.Socket>();
  let dead = false;
  const middle = net.createServer(page => {
    const server = net.connect(ports[Math.floor(luck() * ports.length)], '127.0.0.1');
    for (const [from, to] of [[page, server], [server, page]]) {
      ends.add(from);
      from.on('data', data => { if (!dead) to.write(data); });
      from.on('close', () => { ends.delete(from); to.destroy(); });
      from.on('error', () => {});
    }
  });
  await new Promise<void>(done => middle.listen(0, done));
  const cut = () => { for (const end of ends) end.destroy(); };
  closing.pages.push(() => { cut(); middle.close(); });
  return {
    port: (middle.address() as net.AddressInfo).port,
    cut,
    /** Nothing gets through any more, though both ends believe the line is up. */
    kill: () => { dead = true; },
    mend: () => { dead = false; },
  };
};

/** A player at a page that is in no less of a hurry. */
const sitDown = (port: number, { key = newKey(), ...more }: { code?: string; army?: Army; key?: string } = {}) => {
  const seen = { battle: null as Battle | null, seat: 1 as Seat, events: [] as GameEvent[], refusals: [] as string[] };
  const line = openMatch({
    server: `ws://127.0.0.1:${port}/play`, key, army: more.code ? BRITISH : FRENCH, ...more,
    heard: (battle, seat, events) => { Object.assign(seen, { battle, seat }); seen.events.push(...events); },
    refused: why => { seen.refusals.push(why); },
    patience: { ask: 200, answer: 200, soon: 50, pause: 2, longest: 40, held: 0 },
  });
  closing.pages.push(line.close);
  /** Waits until the page shows something; if it never does, says what it was. */
  const until = (what: string, shows: (v: View) => unknown, patience = 5_000) => new Promise<View>((done, fail) => {
    const look = () => { if (shows(line.view())) { stop(); clearTimeout(late); done(line.view()); } };
    const late = setTimeout(() => { stop(); const { match, ...v } = line.view(); fail(new Error(`Waited in vain for: ${what}. ${JSON.stringify(v)}`)); }, patience);
    const stop = line.watch(look);
    look();
  });
  return { ...line, key, seen, until };
};
type Player = ReturnType<typeof sitDown>;

/** Two players with the battle begun, the host in the south. */
const begin = async (port: number, otherPort = port, minutes = 0) => {
  const host = sitDown(port), { match } = await host.until('a battle', v => v.match);
  const guest = sitDown(otherPort, { code: match!.code });
  await guest.until('a seat', v => v.match);
  host.setTerms({ seed: 'PARADE', first: 'host', minutes });
  await guest.until('the terms', v => v.match!.terms.seed === 'PARADE');
  host.setReady(true);
  guest.setReady(true);
  await Promise.all([host, guest].map(p => p.until('the battle', v => v.match!.battle)));
  return { host, guest, code: match!.code };
};
const mine = (p: Player) => p.seen.battle!.regiments.filter(r => r.owner === p.seen.seat);
const hold = (p: Player, i = 0): Order => ({ type: 'hold', unit: mine(p)[i].id });
const error = (a: Answer) => (a && 'error' in a ? a.error : null);

/** Plays a player's turns until the battle is over, whatever becomes of the line. Answers how many orders were carried out. */
const play = async (p: Player, luck: Dice, lastTurn: number) => {
  let carriedOut = 0;
  const give = async (order: Order): Promise<Answer> => {
    for (;;) {
      await p.until('the line', v => v.line === 'on', 20_000);
      const answer = await p.order(order);
      if (error(answer)?.startsWith('The connection is lost')) continue;
      if (answer && 'note' in answer) carriedOut++;
      return answer;
    }
  };
  for (;;) {
    const battle = (await p.until('my turn', v => v.match!.battle!.winner || v.match!.battle!.turn > lastTurn || v.match!.battle!.currentPlayer === v.seat, 20_000)).match!.battle!;
    if (battle.winner || battle.turn > lastTurn) return carriedOut;
    for (const command of turnOf(() => p.view().match!.battle!, luck)) {
      // Typed, as on the page: the words become orders there, and go to the server.
      const run = commandsIn({ ...getInitialState(), ...p.view().match!.battle!, seat: p.view().seat } as GameState, command);
      let next = run.next();
      while (next.done !== true) {
        const answer = await give(next.value.order);
        next = run.next(answer && 'error' in answer ? answer : { state: next.value.state, note: '', log: [], events: [] });
      }
      if (p.view().match!.battle!.winner) break;
    }
  }
};

/** A store as slow as one across a network, where now and then a save is lost, or only the word that it was made. `noted` is shown every match that comes out of it. */
const shaky = (store: Store, luck: Dice, noted: (match: Saved) => void): Store => {
  const shown = (kept: Kept | null) => { if (kept) noted(kept.match); return kept; };
  return {
    ...store,
    load: async code => shown(await store.load(code)),
    save: async (match, version) => {
      await pause(luck() * 2);
      if (luck() < 0.01) throw new Error('lost before it was saved');
      const kept = shown(await store.save(match, version));
      if (luck() < 0.01) throw new Error('lost after it was saved');
      return kept;
    },
    watch: (code, see, fail) => store.watch(code, kept => { setTimeout(see, luck() * 4, kept); }, fail),
  };
};

describe('two players at two pages', { concurrency: true }, () => {
  for (const map of ['CABLES', 'POSTRIDER']) {
    test(`fight a whole battle on ${map} through two servers, over lines that keep breaking`, { timeout: 60_000 }, async () => {
      const luck = seededRandom(map), store = newStore(), saves = { last: null as Saved | null, orders: new Map<number, Seat>() };
      // Each change makes the match a new one, with the next number. These are the ones made by an order, and whose it was.
      const noted = ({ seq, news: { by } }: Saved) => { if (by) saves.orders.set(seq, by); };
      const servers = await Promise.all([1, 2].map(() => serve(shaky(store, luck, noted), { report: () => {} })));
      const wires = await Promise.all([1, 2].map(() => cable(servers.map(s => s.port), luck)));
      const { host, guest, code } = await begin(wires[0].port, wires[1].port);
      closing.pages.push(store.watch(code, ({ match }) => { saves.last = match; noted(match); }, () => {}));

      let cuts = 0;
      const storm = setInterval(() => { wires[Math.floor(luck() * 2)].cut(); cuts++; }, 60);
      const counts = await Promise.all([play(host, seededRandom(`${map} 1`), 12), play(guest, seededRandom(`${map} 2`), 12)]).finally(() => clearInterval(storm));

      await Promise.all([host, guest].map(p => p.until('calm', v => v.line === 'on' && v.match!.battle!.turn === saves.last!.battle!.turn && v.match!.battle!.winner === saves.last!.battle!.winner, 20_000)));
      await pause(20);
      assert.ok(cuts > 5, `only ${cuts} cuts`);
      assert.ok(counts[0] + counts[1] > 150, `only ${counts} orders`);
      // Each order exactly once, and the same battle everywhere.
      assert.deepEqual([1, 2].map(seat => [...saves.orders.values()].filter(by => by === seat).length), counts);
      assert.deepEqual(host.view().match!.battle, saves.last!.battle);
      assert.deepEqual(guest.view().match!.battle, saves.last!.battle);
      assert.deepEqual(host.seen.battle, guest.seen.battle);
    });
  }
});

describe('a seat', { concurrency: true }, () => {
  test('is for the first who comes with the code; the next is told that both are taken', async () => {
    const { port } = await serve(newStore()), { code } = await begin(port);
    assert.equal((await sitDown(port, { code }).until('the end', v => v.line === 'over')).why, 'full');
  });

  test('can only be taken in a battle that exists, and that was begun under these rules', async () => {
    const store = newStore(), { port } = await serve(store);
    assert.equal((await sitDown(port, { code: 'BCDFGHJK' }).until('the end', v => v.line === 'over')).why, 'missing');
    const host = sitDown(port), { match } = await host.until('a battle', v => v.match), { match: saved } = (await store.load(match!.code))!;
    await store.create({ ...saved, code: 'ZZZZ2222', rules: saved.rules - 1 });
    assert.equal((await sitDown(port, { code: 'ZZZZ2222' }).until('the end', v => v.line === 'over')).why, 'void');
  });

  test('belongs to the newest window; the old one can take it back', async () => {
    const { port } = await serve(newStore()), key = newKey(), first = sitDown(port, { key });
    const { code } = (await first.until('a battle', v => v.match)).match!;
    const second = sitDown(port, { key, code });
    assert.equal((await first.until('the end', v => v.line === 'over')).why, 'elsewhere');
    assert.equal((await second.until('the seat', v => v.match)).seat, 1);
    first.comeBack();
    await first.until('the seat again', v => v.line === 'on');
    assert.equal((await second.until('the end', v => v.line === 'over')).why, 'elsewhere');
  });

  test('is not taken from a page by a call of its own that it has given up', async () => {
    const store = newStore(), quick = await serve(store), slow = await serve({ ...store, load: async code => { await pause(80); return store.load(code); } });
    const { guest, code } = await begin(quick.port);
    guest.close();
    let way = 0;
    const wire = await cable([slow.port, quick.port], () => way), back = sitDown(wire.port, { code, key: guest.key });
    await pause(30);
    way = 0.5;
    wire.cut();
    await back.until('the seat', v => v.line === 'on');
    await pause(150);
    assert.equal(back.view().line, 'on');
  });

  test('is shown as empty when its player has gone for good, not when the line was only lost for a moment', async () => {
    const { port } = await serve(newStore(), { patience: { away: 120 } }), wire = await cable([port], () => 0), { host, guest } = await begin(port, wire.port);
    const told: boolean[] = [];
    host.watch(() => told.push(host.view().match!.sides[2]!.here));
    wire.cut();
    await guest.until('the line lost', v => v.line === 'off');
    await guest.until('the line', v => v.line === 'on');
    await pause(200);
    assert.ok(!told.includes(false), 'the opponent was told of a moment');
    guest.close();
    await host.until('the guest away', v => !v.match!.sides[2]!.here);
  });
});

describe('the lobby', { concurrency: true }, () => {
  test('shows each player what the other chooses', async () => {
    const { port } = await serve(newStore()), host = sitDown(port), { code } = (await host.until('a battle', v => v.match)).match!;
    const guest = sitDown(port, { code });
    assert.equal((await host.until('the guest', v => v.match!.sides[2])).match!.sides[2]!.army.commander, 'Moore');
    guest.setArmy({ nation: 'prussian', doctrine: 'guard', commander: 'Blücher' });
    await host.until('the Prussians', v => v.match!.sides[2]!.army.nation === 'prussian');
    guest.setArmy(FRENCH);
    guest.setTerms({ seed: 'MINE', first: 'guest', minutes: 0 });
    while (guest.seen.refusals.length < 2) await pause(5);
    assert.match(guest.seen.refusals[0], /already commands the French/);
    assert.match(guest.seen.refusals[1], /Only the player who made the battle/);
    guest.setReady(true);
    await host.until('the guest ready', v => v.match!.sides[2]!.ready);
    assert.equal(host.view().match!.battle, null);
  });
});

describe('an order', { concurrency: true }, () => {
  test('tapped twice is given once', async () => {
    const { port } = await serve(newStore()), { host } = await begin(port);
    const [one, two] = await Promise.all([host.order(hold(host)), host.order(hold(host))]);
    assert.deepEqual(one, { note: `[${mine(host)[0].id}] holds its ground this turn.` });
    assert.equal(two, null);
  });

  test('may go out before the last one is answered', async () => {
    const { host, guest } = await begin((await serve(newStore())).port), held = [0, 1, 2].map(i => hold(host, i));
    for (const answer of await Promise.all(held.map(host.order))) assert.ok(answer && 'note' in answer);
    await guest.until('all three', v => v.match!.battle!.regiments.filter(r => r.holding).length === 3);
  });

  test('is refused by the server as by the rulebook, and only to the player who gave it', async () => {
    const { port } = await serve(newStore()), { host, guest } = await begin(port);
    assert.match(error(await guest.order(hold(guest)))!, /not your turn/);
    assert.match(error(await host.order({ type: 'hold', unit: mine(guest)[0].id }))!, /belongs to P2/);
    assert.match(error(await host.order({ type: 'mv', unit: mine(host)[0].id, to: { x: 0, y: 0 } }))!, /./);
    assert.deepEqual([...host.seen.refusals, ...guest.seen.refusals], []);
    assert.deepEqual(guest.seen.battle!.battlefieldLogs, host.seen.battle!.battlefieldLogs);
  });

  test('can be typed, with others after it, which go out one by one up to the first that is refused', async () => {
    const { host, guest } = await begin((await serve(newStore())).port);
    const screen = (): GameState => ({ ...getInitialState(), ...host.view().match!.battle!, seat: 1, selectedUnitId: null, cliHistory: ['> ls'] });
    const [a, b, c] = mine(host).filter(r => r.type === 'line_infantry').map(r => r.id);

    const first = await typedOnline(host, screen(), `status\nent ${a}\nsel ${b}\nrtw ${b}\nmv ${c} 0:0\nent ${c}`);
    assert.match(first.error!, /^Insufficient MP/);
    assert.equal(first.state.selectedUnitId, b);
    assert.deepEqual(first.cli.filter(line => line.startsWith('>')), ['> status', `> ent ${a}`, `> sel ${b}`, `> rtw ${b}`, `> mv ${c} 0:0`]);
    assert.equal(first.state.cliHistory.at(-1), '> ls');
    await guest.until('what came of it', v => v.match!.battle!.regiments.find(r => r.id === b)!.facing === 'west');
    assert.deepEqual([a, c].map(id => guest.seen.battle!.regiments.find(r => r.id === id)!.isEntrenched), [true, false]);

    const second = await typedOnline(host, { ...screen(), selectedUnitId: b }, `clear\nhold ${c}\nend\nent ${b}`);
    assert.deepEqual([second.error, second.cleared, second.state.selectedUnitId, second.state.currentPlayer], [null, true, null, 2]);
    assert.ok(!second.state.cliHistory.includes('> ls'));
    assert.match((await typedOnline(host, screen(), `ent ${b}`)).error!, /^It is not your turn/);
    host.close();
    assert.match((await typedOnline(host, screen(), `ent ${b}`)).error!, /^The connection is lost/);
  });

  test('is seen and heard by both', async () => {
    const { port } = await serve(newStore()), { host, guest } = await begin(port), r = mine(host).find(u => u.type === 'light_infantry')!;
    await host.order({ type: 'mv', unit: r.id, to: { x: r.x, y: r.y - 1 } });
    await guest.until('the march', v => v.match!.battle!.regiments.some(u => u.id === r.id && u.y === r.y - 1));
    assert.deepEqual(guest.seen.events, host.seen.events);
    assert.equal(guest.seen.events[0].type, 'move');
  });

  test('given on a line that turns out to be dead goes out again on the next', async () => {
    const { port } = await serve(newStore()), wire = await cable([port], () => 0), { host, guest } = await begin(wire.port, port);
    wire.kill();
    const answer = host.order(hold(host));
    assert.equal(host.view().sending, true);
    host.wake();
    await host.until('the line lost', v => v.line === 'off');
    assert.match(error(await host.order(hold(host, 1)))!, /connection is lost/);
    wire.mend();
    assert.ok('note' in (await answer)!);
    await guest.until('the order', v => v.match!.battle!.regiments.find(r => r.id === mine(host)[0].id)!.holding);
  });

  test('counts on a server that has not heard yet what was done elsewhere, unless its own player is elsewhere by now', async () => {
    let deaf = false;
    const store = newStore(), elsewhere = await serve(store), here = await serve({ ...store, watch: (code, see, fail) => store.watch(code, kept => { if (!deaf) see(kept); }, fail) });
    const { host, guest, code } = await begin(here.port, elsewhere.port);
    deaf = true;
    const guestAgain = sitDown(elsewhere.port, { code, key: guest.key });
    await guestAgain.until('the seat', v => v.match);
    assert.ok('note' in (await host.order(hold(host)))!);

    const hostAgain = sitDown(elsewhere.port, { code, key: host.key });
    await hostAgain.until('the seat', v => v.match);
    assert.equal(await host.order(hold(host, 1)), null);
    assert.equal(host.view().why, 'elsewhere');
    assert.ok('note' in (await hostAgain.order(hold(hostAgain, 2)))!);
    assert.deepEqual([0, 1, 2].map(i => !!mine(hostAgain)[i].holding), [true, false, true]);
  });

  test('that was saved without the server hearing of it does not stand in for the next one', async () => {
    let cutOff = false;
    const store = newStore(), heard = <T>(answer: T) => { if (cutOff) throw new Error('no word from the store'); return answer; };
    const { port } = await serve({
      ...store, load: code => store.load(code).then(heard), save: (match, version) => store.save(match, version).then(heard),
      watch: (code, see, fail) => store.watch(code, kept => { if (!cutOff) see(kept); }, fail),
    }, { report: () => {} });
    const { host } = await begin(port);
    cutOff = true;
    assert.match(error(await host.order(hold(host)))!, /could not save/);
    cutOff = false;
    assert.ok('note' in (await host.order(hold(host, 1)))!);
    assert.deepEqual([0, 1, 2].map(i => !!mine(host)[i].holding), [true, true, false]);
  });

  test('that cannot be saved is refused, and the battle goes on once it can', async () => {
    let broken = false;
    const store = newStore(), { port } = await serve({ ...store, save: async (m, v) => { if (broken) throw new Error('no disk'); return store.save(m, v); } }, { report: () => {} });
    const { host } = await begin(port);
    broken = true;
    assert.match(error(await host.order(hold(host)))!, /could not save/);
    broken = false;
    assert.ok('note' in (await host.order(hold(host)))!);
  });
});

describe('the clock', { concurrency: true }, () => {
  /** Winds the clock forward to its last moments, as nobody would wait here for a whole minute. */
  const nearlyUp = async (store: Store, code: string) => {
    const { match, version } = (await store.load(code))!;
    assert.ok(await store.save({ ...match, seq: match.seq + 1, news: {}, deadline: Date.now() + 40 }, version));
  };

  test('ends the turn of a player who lets it run down, and after two such turns the opponent may claim the field', async () => {
    const store = newStore(), servers = [await serve(store), await serve(store)], { host, guest, code } = await begin(servers[0].port, servers[1].port, 3);
    const { ends } = host.view();
    assert.ok(Math.abs(ends! - Date.now() - 180_000) < 2_000, 'three minutes to go');
    await nearlyUp(store, code);
    await guest.until('my turn', v => v.match!.battle!.currentPlayer === 2);
    guest.claim();
    while (!guest.seen.refusals.length) await pause(5);
    assert.match(guest.seen.refusals[0], /missed 2 turns/);
    assert.ok('note' in (await guest.order({ type: 'end' }))!);
    await nearlyUp(store, code);
    await guest.until('two turns missed', v => v.match!.sides[1].missed === 2);
    guest.claim();
    const { battle } = (await host.until('the end', v => v.match!.battle!.winner)).match!;
    assert.deepEqual([battle!.winner, battle!.conceded, host.view().ends], [2, 'timeout', null]);
  });

  test('leaves a moment for an order that was on its way when it ran down', async () => {
    const store = newStore(), { port } = await serve(store, { patience: { grace: 400 } }), { host, guest, code } = await begin(port, port, 3);
    await nearlyUp(store, code);
    await pause(100);
    assert.ok('note' in (await host.order(hold(host)))!);
    await guest.until('my turn', v => v.match!.battle!.currentPlayer === 2);
  });

  test('that ran down while nobody was there ends one turn when somebody is', async () => {
    const store = newStore(), { port } = await serve(store), key = newKey(), host = sitDown(port, { key }), { code } = (await host.until('a battle', v => v.match)).match!;
    const guest = sitDown(port, { code });
    await host.until('the guest', v => v.match!.sides[2]);
    host.setTerms({ seed: 'PARADE', first: 'host', minutes: 1 });
    host.setReady(true);
    await guest.until('the host ready', v => v.match?.sides[1].ready);
    guest.setReady(true);
    await host.until('the battle', v => v.match!.battle);
    host.close();
    guest.close();
    await pause(80);
    await nearlyUp(store, code);
    await pause(80);
    assert.equal((await store.load(code))!.match.battle!.currentPlayer, 1, 'nobody there, so nothing happens');
    const back = sitDown(port, { code, key }), { match } = await back.until('the turn over', v => v.match?.battle!.currentPlayer === 2);
    assert.equal(match!.battle!.turn, 1);
    assert.ok(back.view().ends! - Date.now() > 50_000, 'and the next one has all its time');
  });
});

describe('a server', { concurrency: true }, () => {
  test('that stops sends its players to the next one', async () => {
    const store = newStore(), first = await serve(store), second = await serve(store);
    let way = first.port;
    const roads = net.createServer(page => { const s = net.connect(way, '127.0.0.1'); page.pipe(s).pipe(page); for (const end of [page, s]) end.on('error', () => {}).on('close', () => { page.destroy(); s.destroy(); }); });
    await new Promise<void>(done => roads.listen(0, done));
    closing.pages.push(() => roads.close());
    const { host, guest } = await begin((roads.address() as net.AddressInfo).port);
    assert.ok('note' in (await host.order(hold(host)))!);
    way = second.port;
    const began = Date.now();
    await first.stop();
    assert.ok(Date.now() - began < 1_500, 'stops in good time');
    await Promise.all([host, guest].map(p => p.until('the line', v => v.line === 'on')));
    assert.ok('note' in (await host.order({ type: 'end' }))!);
    await guest.until('my turn', v => v.match!.battle!.currentPlayer === 2);
    assert.deepEqual([host, guest].map(p => p.view().match!.sides[1].here && p.view().match!.sides[2]!.here), [true, true]);
  });

  test('whose store stops telling it of changes starts afresh', async () => {
    const store = newStore(), fails: ((e: unknown) => void)[] = [], errors: unknown[] = [];
    const first = await serve({ ...store, watch: (code, see, fail) => { fails.push(fail); return store.watch(code, see, fail); } }, { report: e => errors.push(e) }), second = await serve(store);
    const { host, guest } = await begin(first.port, second.port);
    fails.at(-1)!(new Error('the watch broke'));
    await host.until('the line lost', v => v.line === 'off');
    await host.until('the line', v => v.line === 'on');
    assert.equal(errors.length, 1);
    assert.ok('note' in (await host.order({ type: 'end' }))!);
    await guest.until('my turn', v => v.match!.battle!.currentPlayer === 2);
    assert.ok('note' in (await guest.order({ type: 'end' }))!);
    await host.until('my turn', v => v.match!.battle!.turn === 2);
  });

  test('puts a battle to rest in which nobody does anything, and wakes it again', async () => {
    const { port } = await serve(newStore(), { patience: { beat: 40, idle: 100 } }), { host } = await begin(port);
    assert.equal((await host.until('the end', v => v.line === 'over')).why, 'idle');
    host.comeBack();
    await host.until('the line', v => v.line === 'on');
    assert.ok('note' in (await host.order(hold(host)))!);
  });
});

describe('a server among strangers', { concurrency: true }, () => {
  /** A program of one's own making, with everything it is told, and the way its line ended. */
  const program = (port: number, more: ClientOptions = {}) => {
    const ws = new OtherProgram(`ws://127.0.0.1:${port}/play`, more), heard: string[] = [];
    ws.on('message', data => heard.push(data.toString()));
    const ended = new Promise<string>(done => { ws.on('error', e => done(e.message)); ws.on('close', code => done(String(code))); });
    const opened = new Promise<void>(done => ws.on('open', () => done()));
    closing.pages.push(() => ws.terminate());
    return { ws, heard, ended, opened, say: (m: unknown) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)) };
  };
  const hello = (more = {}) => ({ t: 'hello', protocol: 1, rules: 6, key: newKey(), army: FRENCH, ...more });
  const lastOf = (heard: string[]) => JSON.parse(heard.at(-1) ?? '{}');

  test('lets in pages from its own website only', async () => {
    const { port } = await serve(newStore(), { origins: ['https://regiments.example'] });
    for (const origin of ['https://regiments.example', 'http://127.0.0.1:3000']) await program(port, { origin }).opened;
    for (const origin of ['https://evil.example', 'https://regiments.example.evil.example', 'http://regiments.example', 'null']) assert.match(await program(port, { origin }).ended, /403/, origin);
  });

  test('tells a player nothing of the other\'s key', async () => {
    const store = newStore(), { port } = await serve(store), key = newKey(), host = sitDown(port, { key }), { code } = (await host.until('a battle', v => v.match)).match!;
    const other = program(port);
    await other.opened;
    other.say(hello({ code }));
    await host.until('the guest', v => v.match!.sides[2]);
    other.say({ t: 'ready', ready: true });
    host.setReady(true);
    await host.until('the battle', v => v.match!.battle);
    while (!lastOf(other.heard).match?.battle) await pause(5);
    const { match } = (await store.load(code))!, secrets = [key, ...[1, 2].flatMap(s => [match.players[s as Seat]!.key, match.players[s as Seat]!.line!])];
    for (const text of other.heard) for (const secret of secrets) assert.ok(!text.includes(secret));
  });

  test('ends the talk with a page of another version, and with one that talks nonsense', async () => {
    const { port } = await serve(newStore());
    for (const first of [hello({ protocol: 2 }), hello({ rules: 5 }), 'nonsense', { t: 'order', n: 1, turn: 1, order: { type: 'end' } }]) {
      const p = program(port);
      await p.opened;
      p.say(first);
      await p.ended;
      assert.deepEqual(lastOf(p.heard), { t: 'bye', why: 'outdated' });
    }
    const late = program(port);
    await late.opened;
    late.say(hello());
    late.say(hello());
    await late.ended;
    assert.equal(lastOf(late.heard).why, 'outdated');
  });

  test('cuts whoever sends too much, and keeps whoever sends a little too fast waiting', async () => {
    const { port } = await serve(newStore(), { patience: { burst: 5, perSecond: 100 } });
    const long = program(port);
    await long.opened;
    long.say('x'.repeat(5_000));
    assert.equal(await long.ended, '1009');
    const flood = program(port);
    await flood.opened;
    for (let i = 0; i < 50; i++) flood.say({ t: 'ping' });
    await flood.ended;
    assert.equal(lastOf(flood.heard).t, 'bye');
    const fast = program(port), began = Date.now();
    await fast.opened;
    for (let i = 0; i < 10; i++) fast.say({ t: 'ping' });
    while (fast.heard.length < 10) await pause(2);
    assert.ok(Date.now() - began >= 40, 'five at once, and a hundredth of a second for each of the others');
  });

  test('hangs up on whoever gives no sign of life, and on nobody else', async () => {
    const { port } = await serve(newStore(), { patience: { beat: 50 } }), living = program(port);
    await living.opened;
    assert.equal(await program(port, { autoPong: false }).ended, '1006');
    assert.equal(living.ws.readyState, OtherProgram.OPEN);
  });

  test('says so when it stops', async () => {
    const { port, stop } = await serve(newStore()), p = program(port);
    await p.opened;
    await stop();
    await p.ended;
    assert.deepEqual(lastOf(p.heard), { t: 'bye', why: 'restarting' });
  });

  test('hangs up on a caller who says nothing', async () => {
    const { port } = await serve(newStore(), { patience: { hello: 50 } });
    assert.equal(await program(port).ended, '1006');
  });

  test('limits what one address can do, by the address a proxy vouches for', async () => {
    const { port } = await serve(newStore(), { proxies: 1, patience: { battles: 2, wrongCodes: 2, lines: 3 } });
    const from = (address: string) => {
      const ws = new OtherProgram(`ws://127.0.0.1:${port}/play`, { headers: { 'x-forwarded-for': address } }), heard: string[] = [];
      ws.on('message', data => heard.push(data.toString()));
      closing.pages.push(() => ws.terminate());
      return {
        ws, ask: (m: unknown) => new Promise<{ t: string; why?: string }>((done, fail) => {
          ws.on('open', () => ws.send(JSON.stringify(m)));
          ws.on('message', data => done(JSON.parse(data.toString())));
          ws.on('error', fail);
        }),
      };
    };
    const ask = async (address: string, m: unknown) => { const { ws, ask } = from(address), { t, why } = await ask(m); ws.close(); await pause(10); return why ?? t; };
    assert.deepEqual([await ask('1.1.1.1', hello()), await ask('1.1.1.1', hello()), await ask('1.1.1.1', hello())], ['state', 'state', 'limit']);
    assert.equal(await ask('9.9.9.9, 1.1.1.1', hello()), 'limit', 'what a caller adds in front does not count');
    assert.equal(await ask('1.1.1.1, 2.2.2.2', hello()), 'state');
    const wrong = hello({ code: 'BCDFGHJK' });
    assert.deepEqual([await ask('3.3.3.3', wrong), await ask('3.3.3.3', wrong), await ask('3.3.3.3', wrong), await ask('4.4.4.4', wrong)], ['missing', 'missing', 'limit', 'missing']);
    const open = [1, 2, 3].map(() => from('5.5.5.5').ws);
    await Promise.all(open.map(ws => new Promise(done => ws.on('open', done))));
    await assert.rejects(from('5.5.5.5').ask(hello()), /429/);
  });

  test('says whether it is well', async () => {
    const { port } = await serve(newStore());
    assert.deepEqual(await (await fetch(`http://127.0.0.1:${port}/health`)).json(), { protocol: 1, rules: 6 });
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 404);
  });
});
