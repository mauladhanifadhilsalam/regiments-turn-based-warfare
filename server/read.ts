import { Facing } from '../src/game/types';
import { DEFAULT_COMMANDERS, doctrinesFor, isDoctrine, isNation, normalizeCommander, normalizeSeed } from '../src/game/engine';
import { Order } from '../src/game/orders';
import { UNIT_TYPES } from '../src/game/units';
import { Army, FIRST, FromPlayer, TURN_MINUTES, Terms, readCode } from '../src/net/protocol';

/*
 * What arrives from a page may be anything. Here it becomes a message with nothing in it but what a
 * message may have, each part checked, or it is not read at all.
 */

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const isWhole = (v: unknown, most = 1e9): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
const isWord = (v: unknown, most = 24): v is string => typeof v === 'string' && v.length > 0 && v.length <= most;
const oneOf = <T>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);

export const readMessage = (text: string): FromPlayer | null => {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(m)) return null;
  switch (m.t) {
    case 'hello': {
      const { protocol, rules, key } = m, army = readArmy(m.army);
      const code = m.code === undefined ? undefined : typeof m.code === 'string' ? readCode(m.code) : null;
      return army && code !== null && isWhole(protocol) && isWhole(rules) && isWord(key, 64) && key.length >= 16
        ? { t: 'hello', protocol, rules, key, army, ...(code && { code }) } : null;
    }
    case 'army': { const army = readArmy(m.army); return army && { t: 'army', army }; }
    case 'terms': { const terms = readTerms(m.terms); return terms && { t: 'terms', terms }; }
    case 'ready': return typeof m.ready === 'boolean' ? { t: 'ready', ready: m.ready } : null;
    case 'order': { const order = readOrder(m.order); return order && isWhole(m.n) && isWhole(m.turn) ? { t: 'order', n: m.n, turn: m.turn, order } : null; }
    case 'resign': case 'claim': case 'ping': return { t: m.t };
    default: return null;
  }
};

/** A general's name will be read on someone else's screen: letters, figures and what stands between them in names, nothing else. */
const cleanName = (name: string) => normalizeCommander(name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, ''));

const readArmy = (v: unknown): Army | null => {
  if (!isObject(v) || !isNation(v.nation) || !isDoctrine(v.doctrine) || !doctrinesFor(v.nation).includes(v.doctrine) || typeof v.commander !== 'string') return null;
  return { nation: v.nation, doctrine: v.doctrine, commander: cleanName(v.commander) || DEFAULT_COMMANDERS[v.nation] };
};

const readTerms = (v: unknown): Terms | null =>
  isObject(v) && typeof v.seed === 'string' && oneOf(FIRST, v.first) && oneOf(TURN_MINUTES, v.minutes)
    ? { seed: normalizeSeed(v.seed), first: v.first, minutes: v.minutes } : null;

const FACINGS: (Facing | 'left' | 'right')[] = ['north', 'east', 'south', 'west', 'left', 'right'];

const readSpot = (v: unknown) => (isObject(v) && isWhole(v.x, 99) && isWhole(v.y, 99) ? { x: v.x, y: v.y } : null);

const readOrder = (v: unknown): Order | null => {
  if (!isObject(v)) return null;
  if (v.type === 'end') return { type: 'end' };
  if (v.type === 'spawn') {
    const at = v.at === undefined ? undefined : readSpot(v.at);
    return oneOf(UNIT_TYPES, v.kind) && at !== null ? { type: 'spawn', kind: v.kind, ...(at && { at }) } : null;
  }
  if (!isWord(v.unit)) return null;
  switch (v.type) {
    case 'mv': { const to = readSpot(v.to); return to && { type: 'mv', unit: v.unit, to }; }
    case 'eg': return isWord(v.target) ? { type: 'eg', unit: v.unit, target: v.target } : null;
    case 'face': return oneOf(FACINGS, v.facing) ? { type: 'face', unit: v.unit, facing: v.facing } : null;
    case 'ent': case 'box': case 'pal': case 'hold': return { type: v.type, unit: v.unit };
    default: return null;
  }
};
