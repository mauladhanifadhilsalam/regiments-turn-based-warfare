import { createHash, randomBytes, randomInt } from 'node:crypto';
import { IncomingMessage, createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { ServerOptions, WebSocket, WebSocketServer } from 'ws';
import { Dice, RULES_VERSION } from '../src/game/engine';
import { Refusal } from '../src/game/orders';
import { Patch, changes } from '../src/net/patch';
import { FromPlayer, FromServer, Goodbye, PROTOCOL, newCode } from '../src/net/protocol';
import {
  Decision, Saved, choseArmy, claimed, entered, isCurrent, joined, left, madeReady, opened, ordered, resigned, seatOf, setTerms, shown, timeUp,
} from './match';
import { readMessage } from './read';
import { Kept, Store } from './store';

/*
 * The match server. It keeps the lines to the players' pages and passes what they ask to the rules of
 * the match. Every change is saved first and told afterwards, and every copy of the server hears of
 * every save, so it makes no difference how many copies run or which of them a player is talking to.
 */

/** The address a page opens its line to. */
const PATH = '/play';

/** How patient the server is, in milliseconds unless said otherwise. */
const PATIENCE = {
  /** Messages a player may send: so many at once, and then so many a second. More have to wait. */
  burst: 20, perSecond: 10,
  /** A page that lost its line has this long to come back before its opponent is told. */
  away: 5_000,
  /** How often to ask whether a line is still there. One that has not answered by the next time is cut. */
  beat: 30_000,
  /** A match in which nobody does anything for so long is put to rest: an open line costs money. */
  idle: 30 * 60_000,
  /** An order that was on its way when the clock ran out still counts. */
  grace: 1_000,
  /** A line must say who it is within this time. */
  hello: 10_000,
  /** What one address may do in an hour, and how many lines it may hold at once. */
  battles: 30, wrongCodes: 30, lines: 60,
};

export interface Options {
  store: Store;
  /** 0 for any port that is free. */
  port?: number;
  /** Websites whose pages may open a line, such as "https://example.com". Pages from the same host as the server always may. */
  origins?: string[];
  /** How many proxies stand in front of the server and add the address of whoever called them: 1 on Cloud Run. */
  proxies?: number;
  patience?: Partial<typeof PATIENCE>;
  report?: (error: unknown) => void;
}

/** The connection to one page. */
interface Line {
  id: string;
  ws: WebSocket;
  address: string;
  /** The match it is for, once it has said so, and the fingerprint of the key to its seat there. */
  room: Room | null;
  key: string;
  /** Whether it has been told how the match stands, so that from then on the changes are enough. */
  told: boolean;
  alive: boolean;
  /** What it has said that is still to be dealt with, and the work on that while there is any. */
  inbox: string[];
  work: Promise<void> | null;
  /** How many messages it could send at once, as of `at`. */
  credit: number;
  at: number;
}

/** A match that has a player on a line to this copy of the server. */
interface Room {
  code: string;
  lines: Set<Line>;
  /** The match as last saved; null until it is loaded, and if there is none. */
  kept: Kept | null;
  ready: Promise<void>;
  /** The last change under way: the next one waits for it. */
  queue: Promise<unknown>;
  clock?: NodeJS.Timeout;
  /** When a player last did something. */
  heard: number;
  unwatch: () => void;
}

const fingerprint = (key: string) => createHash('sha256').update(key).digest('base64url');
/** Dice nobody can foretell. */
const dice: Dice = () => randomInt(2 ** 32) / 2 ** 32;
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

/** Counts what each address does in an hour. */
const hourly = (most: number) => {
  const counts = new Map<string, { n: number; until: number }>();
  const now = (who: string) => { const c = counts.get(who); return c && c.until > Date.now() ? c : { n: 0, until: Date.now() + 60 * 60_000 }; };
  return {
    isSpent: (who: string) => now(who).n >= most,
    count: (who: string) => { const c = now(who); counts.set(who, { ...c, n: c.n + 1 }); },
    tidy: () => { for (const [who, { until }] of counts) if (until <= Date.now()) counts.delete(who); },
  };
};

export const startServer = async ({ store, port = 0, origins = [], proxies = 0, patience, report = console.error }: Options) => {
  const limits = { ...PATIENCE, ...patience };
  const lines = new Set<Line>(), rooms = new Map<string, Room>(), leaving = new Set<Promise<void>>();
  const battles = hourly(limits.battles), wrongCodes = hourly(limits.wrongCodes);
  let stopping = false;

  // -- Talking to a page -------------------------------------------------------------

  const say = ({ ws }: Line, message: FromServer) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message)); };

  const part = (line: Line, why: Goodbye) => {
    say(line, { t: 'bye', why });
    line.ws.close();
  };

  /** Tells a page what it does not know yet: everything at first and while the battle is being arranged, then only what changed. */
  const tell = (line: Line, match: Saved, before: Saved | null, patch: Patch | null) => {
    const seat = seatOf(match, line.key);
    // A seat's newest line is the one that counts. An older one is closed; a new one is told nothing before it has the seat.
    if (!seat || match.players[seat]!.line !== line.id) return line.told ? part(line, 'elsewhere') : undefined;
    const word = { done: match.players[seat]!.done, left: match.deadline === null ? null : Math.max(0, match.deadline - Date.now()) };
    if (!line.told || !before || !patch) {
      line.told = true;
      return say(line, { t: 'state', ...word, seat, match: shown(match) });
    }
    const { by, note, events } = match.news, { sides } = shown(match);
    const moved = JSON.stringify(sides) !== JSON.stringify(shown(before).sides);
    say(line, { t: 'did', ...word, patch, ...(events?.length && { events }), ...(note && by === seat && { note }), ...(moved && { sides }) });
  };

  // -- Matches -----------------------------------------------------------------------

  /** Takes in a match as it has been saved, by this copy of the server or another, and passes it on. Hearing of the same save twice does no harm. */
  const learn = (room: Room, kept: Kept) => {
    const before = room.kept?.match ?? null, { match } = kept;
    if (before && match.seq <= before.seq) return;
    room.kept = kept;
    if (match.news.by) room.heard = Date.now();
    const patch = before?.battle && match.battle ? changes(before.battle, match.battle) : null;
    for (const line of room.lines) tell(line, match, before, patch);
    setClock(room);
  };

  /** Changes a match, one change after the other. What comes of a change is worked out from the match as last saved, and afresh if somebody saved in between. */
  const change = (room: Room, decide: (match: Saved) => Decision): Promise<Refusal | null> => {
    const turn = room.queue.then(async () => {
      for (let tries = 1; ; tries++) {
        const { match, version } = room.kept!, decision = decide(match);
        if (!decision) return null;
        if ('error' in decision) return decision;
        let kept: Kept | null = null;
        try {
          kept = await store.save(decision, version);
        } catch (error) {
          // It may have been saved even so, which the next look at the match will tell.
          if (tries >= 5) throw error;
        }
        if (kept) { learn(room, kept); return null; }
        // Somebody else got through, so it is worth trying on: only an opponent faster than any person could keep this up.
        if (tries === 30) throw new Error(`Match ${room.code} was changed elsewhere ${tries} times while being saved.`);
        const latest = await store.load(room.code);
        if (!latest) throw new Error(`Match ${room.code} is gone.`);
        learn(room, latest);
      }
    });
    room.queue = turn.catch(() => {});
    return turn;
  };

  /** Ends the turn when its time is up. Every copy of the server with a player in the match does so; whoever is first to save has done it. */
  const setClock = (room: Room, atLeast = 0) => {
    clearTimeout(room.clock);
    const { deadline } = room.kept!.match;
    if (deadline === null || stopping || rooms.get(room.code) !== room) return;
    room.clock = setTimeout(async () => {
      await change(room, match => timeUp(match, Date.now())).catch(report);
      if (room.kept!.match.deadline === deadline) setClock(room, 2_000);
    }, Math.max(atLeast, deadline + limits.grace - Date.now()));
  };

  const openRoom = (code: string): Room => {
    const room: Room = { code, lines: new Set(), kept: null, ready: Promise.resolve(), queue: Promise.resolve(), heard: Date.now(), unwatch: () => {} };
    rooms.set(code, room);
    room.ready = store.load(code).then(kept => {
      if (!kept) return closeRoom(room);
      learn(room, kept);
      room.unwatch = store.watch(code, now => learn(room, now), error => {
        report(error);
        // Whoever comes back opens the match anew, with a watch that works.
        closeRoom(room);
        for (const line of room.lines) part(line, 'trouble');
      });
    }).catch(error => { closeRoom(room); throw error; });
    return room;
  };

  const closeRoom = (room: Room) => {
    if (rooms.get(room.code) === room) rooms.delete(room.code);
    clearTimeout(room.clock);
    room.unwatch();
  };

  // -- What a page may ask -----------------------------------------------------------

  const greet = async (line: Line, { protocol, rules, code, key, army }: Extract<FromPlayer, { t: 'hello' }>) => {
    if (protocol !== PROTOCOL || rules !== RULES_VERSION) return part(line, 'outdated');
    line.key = fingerprint(key);
    if (code) {
      if (wrongCodes.isSpent(line.address)) return part(line, 'limit');
    } else {
      if (battles.isSpent(line.address)) return part(line, 'limit');
      battles.count(line.address);
      let made: Kept | null = null;
      while (!made) made = await store.create(opened(newCode(dice), army, line.key, line.id));
      code = made.match.code;
    }

    const room = rooms.get(code) ?? openRoom(code);
    line.room = room;
    room.lines.add(line);
    await room.ready;
    if (!room.kept) {
      wrongCodes.count(line.address);
      return part(line, 'missing');
    }
    if (!isCurrent(room.kept.match)) return part(line, 'void');
    await change(room, match => {
      // If this line is gone already, its page has called again, and may have its seat on a newer one.
      if (line.ws.readyState !== WebSocket.OPEN) return null;
      const seat = seatOf(match, line.key);
      if (seat) return match.players[seat]!.line === line.id ? null : entered(match, seat, line.id);
      return joined(match, army, line.key, line.id);
    });
    if (!line.told) part(line, 'full');
  };

  const answer = async (line: Line, text: string) => {
    const m = readMessage(text), { room } = line;
    if (m?.t === 'ping') return say(line, { t: 'pong' });
    if (!m || (m.t === 'hello') !== !room) return part(line, 'outdated');
    if (m.t === 'hello') return greet(line, m);
    room!.heard = Date.now();
    const n = m.t === 'order' ? m.n : undefined;
    try {
      const refused = await change(room!, match => {
        const seat = seatOf(match, line.key);
        // A page that has come back on a new line says there again what it said here.
        if (!seat || match.players[seat]!.line !== line.id) return null;
        switch (m.t) {
          case 'army': return choseArmy(match, seat, m.army);
          case 'terms': return setTerms(match, seat, m.terms);
          case 'ready': return madeReady(match, seat, m.ready, Date.now(), dice);
          case 'order': return ordered(match, seat, m.n, m.turn, m.order, Date.now(), dice);
          case 'resign': return resigned(match, seat);
          case 'claim': return claimed(match, seat);
        }
      });
      if (refused) say(line, { t: 'no', n, why: refused.error });
    } catch (error) {
      report(error);
      say(line, { t: 'no', n, why: 'The server could not save this. Please try again.' });
    }
  };

  /** Deals with what a page has said, one message after the other and not too many a second. */
  const attend = async (line: Line) => {
    while (line.inbox.length && line.ws.readyState === WebSocket.OPEN) {
      const now = Date.now();
      line.credit = Math.min(limits.burst, line.credit + ((now - line.at) / 1000) * limits.perSecond);
      line.at = now;
      if (line.credit < 1) { await wait(((1 - line.credit) / limits.perSecond) * 1000); continue; }
      line.credit--;
      try {
        await answer(line, line.inbox.shift()!);
      } catch (error) {
        report(error);
        part(line, 'trouble');
      }
    }
  };

  /** A line is gone. Its player has a moment to come back before the match is told, and a match nobody is left in is closed here. */
  const hangUp = async (line: Line) => {
    const { room } = line;
    if (!room) return;
    room.lines.delete(line);
    await wait(limits.away);
    try {
      if (room.kept) await change(room, match => left(match, line.id));
    } finally {
      if (!room.lines.size) closeRoom(room);
    }
  };

  // -- Lines -------------------------------------------------------------------------

  /**
   * Whether a page from this website may open a line, so that other websites cannot use their visitors to reach the
   * server. Browsers always say which one a page is from; other programs could claim any, and are not asked.
   */
  const isWelcome = ({ headers: { origin, host } }: IncomingMessage) => {
    if (!origin || origins.includes(origin)) return true;
    try {
      return new URL(origin).hostname === new URL(`http://${host}`).hostname;
    } catch {
      return false;
    }
  };

  /** Where a call comes from. Each proxy adds the address of whoever called it at the end, so only what stands there can be believed. */
  const addressOf = ({ headers, socket }: IncomingMessage) =>
    (proxies && String(headers['x-forwarded-for'] ?? '').split(',').map(a => a.trim()).at(-proxies)) || socket.remoteAddress || '';

  const http = createServer((request, response) => {
    const known = request.url === '/health';
    response.writeHead(known ? 200 : 404, { 'content-type': 'application/json' }).end(known ? JSON.stringify({ protocol: PROTOCOL, rules: RULES_VERSION }) : '{}');
  });
  // (The library's types do not know `closeTimeout` yet.)
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, closeTimeout: 1_000 } as ServerOptions);

  http.on('upgrade', (request, socket, head) => {
    const address = addressOf(request);
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.on('error', () => socket.destroy());
    if (request.url !== PATH) return refuse('404 Not Found');
    if (!isWelcome(request)) return refuse('403 Forbidden');
    if (stopping) return refuse('503 Service Unavailable');
    if ([...lines].filter(l => l.address === address).length >= limits.lines) return refuse('429 Too Many Requests');
    sockets.handleUpgrade(request, socket, head, ws => {
      const line: Line = {
        id: randomBytes(9).toString('base64url'), ws, address, room: null, key: '', told: false, alive: true, inbox: [], work: null, credit: limits.burst, at: Date.now(),
      };
      lines.add(line);
      const late = setTimeout(() => { if (!line.room) ws.terminate(); }, limits.hello);
      ws.on('pong', () => { line.alive = true; });
      ws.on('message', data => {
        line.alive = true;
        line.inbox.push(data.toString());
        // Nobody can play this fast: a page that does not wait for answers is not ours.
        if (line.inbox.length > 2 * limits.burst) return part(line, 'outdated');
        line.work ??= attend(line).finally(() => { line.work = null; });
      });
      // What goes wrong on a line, such as a message that is too long, closes it, and that is dealt with below.
      ws.on('error', () => {});
      ws.on('close', () => {
        clearTimeout(late);
        lines.delete(line);
        const gone = Promise.resolve(line.work).then(() => hangUp(line)).catch(report).finally(() => { leaving.delete(gone); });
        leaving.add(gone);
      });
    });
  });

  const beat = setInterval(() => {
    for (const line of lines) {
      if (!line.alive) { line.ws.terminate(); continue; }
      line.alive = false;
      line.ws.ping();
    }
    for (const room of rooms.values()) {
      if (Date.now() - room.heard > limits.idle) for (const line of room.lines) part(line, 'idle');
    }
    battles.tidy();
    wrongCodes.tidy();
  }, limits.beat);

  await new Promise<void>((done, fail) => http.once('error', fail).listen(port, done));

  return {
    port: (http.address() as AddressInfo).port,
    /** Sends every page to another copy of the server and stops, once it is known who went. Nothing is lost, since nothing was told that was not saved. */
    stop: async () => {
      stopping = true;
      http.close();
      clearInterval(beat);
      for (const room of rooms.values()) clearTimeout(room.clock);
      const closed = [...lines].map(({ ws }) => new Promise(done => ws.once('close', done)));
      for (const line of lines) part(line, 'restarting');
      await Promise.all(closed);
      await Promise.all(leaving);
    },
  };
};
