import { Battle, GameEvent } from '../src/game/types';
import { DEFAULT_COMMANDERS, Dice, NATIONS, NATION_LIST, RULES_VERSION, newBattle, randomSeed } from '../src/game/engine';
import { Order, Refusal, giveOrder, withLog } from '../src/game/orders';
import { Army, CLAIM_AFTER, DEFAULT_MINUTES, Match, PROTOCOL, Seat, Side, Terms } from '../src/net/protocol';

/*
 * The rules around a battle: who sits where, who may order what, and how long a turn lasts. All of it
 * is worked out from the match as it was saved and nothing else, without the network or the clock on
 * the wall, so any copy of the server comes to the same answer.
 */

/** One side of a match, with what the other side is not told. */
export interface Player extends Omit<Side, 'here'> {
  /** A fingerprint of the secret key with which a page proves that it holds this seat. The key itself is kept nowhere but there. */
  key: string;
  /** The line their page is on, or null while they are away. */
  line: string | null;
  /** The number of the last of their orders that was carried out. */
  done: number;
}

/** A match as it is saved. */
export interface Saved {
  protocol: number;
  rules: number;
  code: string;
  /** Goes up by one with every change. */
  seq: number;
  terms: Terms;
  players: { 1: Player; 2: Player | null };
  battle: Battle | null;
  /** When the turn's time is up, in the server's time; null while no clock runs. */
  deadline: number | null;
  /** Whether an order has been given this turn. */
  acted: boolean;
  /** What the latest change was, for the pages to play. `note` is for the player who made it. */
  news: { by?: Seat; note?: string; events?: GameEvent[] };
}

/** What a change comes to: the match after it, why it may not be, or null if there is nothing to change. */
export type Decision = Saved | Refusal | null;

const SEATS: Seat[] = [1, 2];
export const other = (seat: Seat): Seat => (seat === 1 ? 2 : 1);

const changed = (m: Saved, now: Partial<Saved>): Saved => ({ ...m, news: {}, ...now, seq: m.seq + 1 });
const withPlayer = (m: Saved, seat: Seat, now: Partial<Player>): Saved['players'] => ({ ...m.players, [seat]: { ...m.players[seat]!, ...now } });

/** The seat a key opens, if any. */
export const seatOf = (m: Saved, key: string): Seat | null => SEATS.find(s => m.players[s]?.key === key) ?? null;

/** Whether the match was made by this version of the game. One from an older version cannot go on under new rules. */
export const isCurrent = (m: Saved) => m.protocol === PROTOCOL && m.rules === RULES_VERSION;

/** The match as its players may see it. */
export const shown = ({ code, terms, players, battle }: Saved): Match => {
  const side = ({ army, host, ready, line, missed }: Player): Side => ({ army, host, ready, here: !!line, missed });
  return { code, terms, battle, sides: { 1: side(players[1]), 2: players[2] && side(players[2]) } };
};

// -- Coming and going ----------------------------------------------------------------

const newPlayer = (army: Army, host: boolean, key: string, line: string): Player => ({ key, army, host, ready: false, line, done: 0, missed: 0 });

export const opened = (code: string, army: Army, key: string, line: string): Saved => ({
  protocol: PROTOCOL, rules: RULES_VERSION, code, seq: 1,
  terms: { seed: randomSeed(), first: 'random', minutes: DEFAULT_MINUTES },
  players: { 1: newPlayer(army, true, key, line), 2: null },
  battle: null, deadline: null, acted: false, news: {},
});

/**
 * Someone without a seat takes the second one, if it is free: nobody has it yet, or its player left before the battle
 * began. The host was first to choose an army, so a guest who comes with the same one gets another.
 */
export const joined = (m: Saved, army: Army, key: string, line: string): Decision => {
  if (m.battle || m.players[2]?.line) return null;
  const taken = m.players[1].army.nation, nation = NATION_LIST.find(n => n !== taken)!;
  const theirs: Army = army.nation === taken ? { nation, doctrine: 'balanced', commander: DEFAULT_COMMANDERS[nation] } : army;
  return changed(m, { players: { ...m.players, 2: newPlayer(theirs, false, key, line) } });
};

/** A player's page is on a new line, which from now on is the one that counts. */
export const entered = (m: Saved, seat: Seat, line: string): Decision => changed(m, { players: withPlayer(m, seat, { line }) });

/** A line is gone. If its player has not come back on another, they are away, and before the battle no longer ready. */
export const left = (m: Saved, line: string): Decision => {
  const seat = SEATS.find(s => m.players[s]?.line === line);
  return seat ? changed(m, { players: withPlayer(m, seat, { line: null, ready: false }) }) : null;
};

// -- Before the battle ---------------------------------------------------------------

export const choseArmy = (m: Saved, seat: Seat, army: Army): Decision => {
  if (m.battle) return { error: 'The battle has begun.' };
  if (m.players[other(seat)]?.army.nation === army.nation) return { error: `Your opponent already commands the ${NATIONS[army.nation].people}.` };
  return changed(m, { players: withPlayer(m, seat, { army, ready: false }) });
};

/** The host sets new terms; whoever had said yes to the old ones is asked again. */
export const setTerms = (m: Saved, seat: Seat, terms: Terms): Decision => {
  if (m.battle) return { error: 'The battle has begun.' };
  if (!m.players[seat]!.host) return { error: 'Only the player who made the battle sets its terms.' };
  const guest = other(seat);
  return changed(m, { terms: { ...terms, seed: terms.seed || randomSeed() }, players: m.players[guest] ? withPlayer(m, guest, { ready: false }) : m.players });
};

/** A player is ready, or is not after all. With both ready the battle begins. */
export const madeReady = (m: Saved, seat: Seat, ready: boolean, now: number, roll: Dice): Decision => {
  if (m.battle) return null;
  const players = withPlayer(m, seat, { ready }), { 1: a, 2: b } = players;
  return b && a.ready && b.ready && a.line && b.line ? begun(m, [a, b], now, roll) : changed(m, { players });
};

/** The player who moves first takes the south, and with it the number 1. */
const begun = (m: Saved, pair: [Player, Player], now: number, roll: Dice): Saved => {
  const { seed, first } = m.terms, hostFirst = first === 'random' ? roll() < 0.5 : first === 'host';
  const south = pair.find(p => p.host === hostFirst)!, north = pair.find(p => p !== south)!;
  const each = <T>(what: (army: Army) => T) => ({ 1: what(south.army), 2: what(north.army) });
  const battle: Battle = { ...newBattle(each(a => a.nation), seed, each(a => a.doctrine)), gameMode: 'online', commanders: each(a => a.commander) };
  return changed(m, { players: { 1: south, 2: north }, battle, acted: false, deadline: timeFrom(m, now) });
};

const timeFrom = (m: Saved, now: number) => (m.terms.minutes ? now + m.terms.minutes * 60_000 : null);

// -- The battle ----------------------------------------------------------------------

/** The match after something has happened in its battle. A turn that has passed to the other player starts the clock afresh, and a victory stops it. */
const fought = (m: Saved, battle: Battle, now: number, more: Partial<Saved>): Saved => {
  const passed = battle.currentPlayer !== m.battle!.currentPlayer;
  return changed(m, { battle, deadline: battle.winner ? null : passed ? timeFrom(m, now) : m.deadline, acted: !passed, ...more });
};

/** A player gives an order. The rulebook rules on it; what only a server can know is whose seat it came from, and whether it came before. */
export const ordered = (m: Saved, seat: Seat, n: number, turn: number, order: Order, now: number, roll: Dice): Decision => {
  const me = m.players[seat]!;
  // Sent again because the answer was lost: it has been carried out.
  if (n <= me.done) return null;
  if (!m.battle) return { error: 'The battle has not begun.' };
  if (!m.battle.winner && m.battle.currentPlayer !== seat) return { error: 'It is not your turn.' };
  if (!m.battle.winner && m.battle.turn !== turn) return { error: 'That turn is over.' };
  const done = giveOrder(m.battle, order, roll);
  if ('error' in done) return done;
  return fought(m, done.state, now, { players: withPlayer(m, seat, { done: n, missed: 0 }), news: { by: seat, note: done.note, events: done.events } });
};

/** The clock has run down: the turn ends, and the orders given in it stand. */
export const timeUp = (m: Saved, now: number): Decision => {
  if (!m.battle || m.deadline === null || now < m.deadline) return null;
  const seat = m.battle.currentPlayer as Seat;
  const done = giveOrder(withLog(m.battle, [`Player ${seat}'s time is up.`]), { type: 'end' });
  if ('error' in done) return null;
  return fought(m, done.state, now, { players: withPlayer(m, seat, { missed: m.acted ? 0 : m.players[seat]!.missed + 1 }), news: { events: done.events } });
};

const conceded = (m: Saved, winner: Seat, how: Battle['conceded'], line: string): Saved =>
  changed(m, { battle: { ...withLog(m.battle!, [line]), winner, conceded: how }, deadline: null, news: {} });

const undecided = (m: Saved): Refusal | null =>
  !m.battle ? { error: 'The battle has not begun.' } : m.battle.winner ? { error: `The battle is over: Player ${m.battle.winner} has won.` } : null;

export const resigned = (m: Saved, seat: Seat): Decision =>
  undecided(m) ?? conceded(m, other(seat), 'resignation', `Player ${seat} has resigned the field.`);

/** A player whose opponent has stopped giving orders need not wait for ever. */
export const claimed = (m: Saved, seat: Seat): Decision => {
  const no = undecided(m);
  if (no) return no;
  if (m.players[other(seat)]!.missed < CLAIM_AFTER) return { error: `You may claim the field once your opponent has missed ${CLAIM_AFTER} turns in a row.` };
  return conceded(m, seat, 'timeout', `Player ${other(seat)} gives no more orders: Player ${seat} claims the field.`);
};
