import { Battle, GameEvent } from '../game/types';
import { RULES_VERSION } from '../game/engine';
import { Order, Refusal } from '../game/orders';
import { applied } from './patch';
import { Army, FromPlayer, FromServer, Goodbye, Match, PROTOCOL, Seat, Terms } from './protocol';

/*
 * The page's end of a line to the match server. It keeps the line up, sends what the player asks, and
 * keeps the match as the server last told it. It knows nothing of the screen.
 */

/** A match as the page knows it. */
export interface View {
  /** 'calling' until the server first answers. Then 'on', or 'off' while the line is lost and called again. 'over' when it will not be. */
  line: 'calling' | 'on' | 'off' | 'over';
  /** How many calls in a row have come to nothing. */
  failures: number;
  /** Why it is over, if the server ended it. */
  why?: Goodbye;
  seat: Seat;
  match: Match | null;
  /** When the turn's time is up, by the clock of this device; null while no clock runs. */
  ends: number | null;
  /** Whether an order is on its way. */
  sending: boolean;
}

/** What became of an order: refused, carried out, or null if nothing did, because the last one like it was still on its way. */
export type Answer = Refusal | { note: string } | null;

interface Options {
  /** The server's address. */
  server: string;
  /** The code of the battle, or none to make a new one. */
  code?: string;
  /** What locks the player's seat (see `newKey`). */
  key: string;
  /** What the player brings, if the seat is new. */
  army: Army;
  /** The battle has changed, and this happened on the way. */
  heard: (battle: Battle, seat: Seat, events: GameEvent[]) => void;
  /** Something asked for is refused that is no order, such as a choice in the lobby. */
  refused: (why: string) => void;
  patience?: Partial<typeof PATIENCE>;
}

/** A secret for a seat. (`crypto.randomUUID` would not do: browsers keep it from pages without HTTPS, as on one's own network.) */
export const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');

/** How patient the page is, in milliseconds. */
const PATIENCE = {
  /** How often to ask for a sign of life, and how long to wait for it: as a rule, and when the player is waiting too. */
  ask: 20_000, answer: 10_000, soon: 4_000,
  /** A call that has come to nothing by then is given up. */
  call: 10_000,
  /** The pause before calling again: at first, and at most. It doubles each time, unless a line held this long. */
  pause: 500, longest: 15_000, held: 3_000,
};

/** What an order is about. Only one at a time may be on its way about the same thing, so that a double tap is not two orders. */
const subject = (o: Order) => ('unit' in o ? o.unit : o.type);

export const openMatch = ({ server, code, key, army, heard, refused, patience }: Options) => {
  const limits = { ...PATIENCE, ...patience };
  let view: View = { line: 'calling', failures: 0, seat: 1, match: null, ends: null, sending: false };
  const watchers = new Set<() => void>();
  let ws: WebSocket | null = null;
  /** When the line was last called, or came on. */
  let since = 0;
  /** Whether nothing has been heard since the last request for a sign of life. */
  let silent = false;
  let again: ReturnType<typeof setTimeout> | undefined, asking: ReturnType<typeof setInterval> | undefined;
  /**
   * The number of the last order given, and the orders on their way, oldest first. No number is used again, not even
   * that of a refused order: if the server lost touch with its store, it may have been carried out after all.
   */
  let given = 0, sent: { n: number; turn: number; order: Order; answer: (a: Answer) => void }[] = [];

  const show = (now: Partial<View>) => {
    view = { ...view, ...now, sending: sent.length > 0 };
    for (const see of [...watchers]) see();
  };
  const say = (message: FromPlayer) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message)); };

  // -- The line ----------------------------------------------------------------------

  /** Lets go of the line as it is. What it might still bring is no longer listened to. */
  const drop = () => {
    clearTimeout(again);
    const old = ws;
    ws = null;
    old?.close();
  };

  const call = () => {
    drop();
    const mine = ws = new WebSocket(server);
    since = Date.now();
    again = setTimeout(lost, limits.call);
    mine.onopen = () => say({ t: 'hello', protocol: PROTOCOL, rules: RULES_VERSION, key, army, ...(code && { code }) });
    mine.onmessage = ({ data }) => { if (ws === mine) hear(JSON.parse(data)); };
    mine.onclose = () => { if (ws === mine) lost(); };
  };

  /** The line is gone, or no good. It is called again: soon at first, then less often, and by every page at a moment of its own. */
  const lost = () => {
    drop();
    const failures = view.line === 'on' && Date.now() - since > limits.held ? 0 : view.failures + 1;
    show({ line: view.match ? 'off' : 'calling', failures });
    again = setTimeout(call, Math.min(limits.longest, limits.pause * 2 ** failures) * (0.5 + Math.random() / 2));
  };

  /** Asks for a sign of life. Browsers can take minutes to notice that a line is dead, as when a phone changes networks. */
  const ask = (within: number) => {
    if (view.line !== 'on') return;
    const mine = ws;
    silent = true;
    say({ t: 'ping' });
    setTimeout(() => { if (silent && ws === mine && view.line === 'on') lost(); }, within);
  };

  const start = () => {
    clearInterval(asking);
    asking = setInterval(() => ask(limits.answer), limits.ask);
    call();
  };

  const end = (why?: Goodbye) => {
    drop();
    clearInterval(asking);
    for (const { answer } of sent) answer(null);
    sent = [];
    show({ line: 'over', why });
  };

  // -- What the server says ----------------------------------------------------------

  const endOf = (left: number | null) => (left === null ? null : Date.now() + left);

  /** Every order up to this number has been carried out. */
  const settle = (upTo: number, note = 'Order carried out.') => {
    given = Math.max(given, upTo);
    const over = sent.filter(s => s.n <= upTo);
    if (!over.length) return;
    sent = sent.filter(s => s.n > upTo);
    show({});
    for (const { answer } of over) answer({ note });
  };

  const hear = (m: FromServer) => {
    silent = false;
    switch (m.t) {
      case 'state': {
        const { seat, match, left } = m;
        if (view.line !== 'on') { clearTimeout(again); since = Date.now(); }
        ({ code } = match);
        show({ line: 'on', seat, match, ends: endOf(left) });
        if (match.battle) heard(match.battle, seat, []);
        settle(m.done);
        // What the server had not heard before the line was lost, it hears now.
        for (const { n, turn, order } of sent) say({ t: 'order', n, turn, order });
        return;
      }
      case 'did': {
        const match = view.match!, battle = applied(match.battle!, m.patch);
        show({ match: { ...match, battle, sides: m.sides ?? match.sides }, ends: endOf(m.left) });
        heard(battle, view.seat, m.events ?? []);
        return settle(m.done, m.note);
      }
      case 'no': {
        const about = sent.find(s => s.n === m.n);
        if (!about) return refused(m.why);
        sent = sent.filter(s => s !== about);
        show({});
        return about.answer({ error: m.why });
      }
      case 'bye':
        // After these the server closes the line, and it is called again.
        return m.why === 'restarting' || m.why === 'trouble' ? undefined : end(m.why);
    }
  };

  start();

  return {
    view: () => view,
    /** Calls `see` whenever the view has changed, until the function it answers with is called. */
    watch: (see: () => void) => { watchers.add(see); return () => { watchers.delete(see); }; },

    setArmy: (army: Army) => say({ t: 'army', army }),
    setTerms: (terms: Terms) => say({ t: 'terms', terms }),
    setReady: (ready: boolean) => say({ t: 'ready', ready }),
    order: (order: Order) => new Promise<Answer>(answer => {
      const battle = view.match?.battle;
      if (view.line !== 'on' || !battle) return answer({ error: 'The connection is lost. Your orders can go out again once it is back.' });
      if (sent.some(s => subject(s.order) === subject(order))) return answer(null);
      const n = ++given, { turn } = battle;
      sent = [...sent, { n, turn, order, answer }];
      show({});
      say({ t: 'order', n, turn, order });
    }),
    resign: () => say({ t: 'resign' }),
    claim: () => say({ t: 'claim' }),

    /** The player is looking again, or the network is back: finds out at once whether the line still stands. */
    wake: () => { if (view.line === 'on') ask(limits.soon); else if (view.line !== 'over') call(); },
    /** Comes back to a match whose line the server had ended. */
    comeBack: () => { show({ line: view.match ? 'off' : 'calling', failures: 0, why: undefined }); start(); },
    close: () => end(),
  };
};

export type Online = ReturnType<typeof openMatch>;
