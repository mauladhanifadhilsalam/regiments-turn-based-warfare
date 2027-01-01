import { ArmyDoctrine, Battle, GameEvent, Nation } from '../game/types';
import { Order } from '../game/orders';
import { Patch } from './patch';

/*
 * What a page and the match server say to each other. The server holds the battle: it asks the
 * rulebook about every order and rolls the dice. A page only asks, and shows what it is told.
 */

/** Goes up whenever pages and servers from before and after a change would misunderstand each other. */
export const PROTOCOL = 1;

/** A player: 1 in the south, who moves first, or 2 in the north. */
export type Seat = 1 | 2;

/** What each player brings to the battle, and only they may change. */
export interface Army {
  nation: Nation;
  doctrine: ArmyDoctrine;
  commander: string;
}

/** What the player who made the battle decides for both. */
export interface Terms {
  /** The map code. */
  seed: string;
  first: 'random' | 'host' | 'guest';
  /** How long a turn may take, or 0 for as long as it likes. */
  minutes: number;
}

export const FIRST: Terms['first'][] = ['random', 'host', 'guest'];
export const TURN_MINUTES = [1, 3, 5, 10, 0];
export const DEFAULT_MINUTES = 3;

/** After so many turns in a row that ran out without an order, the opponent may claim the field. */
export const CLAIM_AFTER = 2;

/** One side of a match, as both players see it. */
export interface Side {
  army: Army;
  /** Made the battle, and so sets its terms. */
  host: boolean;
  ready: boolean;
  /** Whether their page is on the line. */
  here: boolean;
  /** How many turns in a row ran out before they gave an order. */
  missed: number;
}

/** A match, as both players see it. */
export interface Match {
  code: string;
  terms: Terms;
  sides: { 1: Side; 2: Side | null };
  /** Null until both players are ready. */
  battle: Battle | null;
}

export type FromPlayer =
  /**
   * The first message. Without a code it makes a battle; with one it returns to the seat that `key` opens there, or
   * takes the free one. A new seat gets this army, and is locked with the key: a secret the page makes up for each battle.
   */
  | { t: 'hello'; protocol: number; rules: number; code?: string; key: string; army: Army }
  | { t: 'army'; army: Army }
  | { t: 'terms'; terms: Terms }
  | { t: 'ready'; ready: boolean }
  /** `n` counts a player's orders, so that one sent twice is carried out once; `turn` is the turn it is meant for, so that one delayed does not surprise them later. */
  | { t: 'order'; n: number; turn: number; order: Order }
  | { t: 'resign' }
  | { t: 'claim' }
  | { t: 'ping' };

/** Why the server ends a conversation. */
export type Goodbye =
  /** The page is from another version of the game, or what it says makes no sense here. */
  | 'outdated'
  /** The battle was begun under older rules, and cannot go on under these. */
  | 'void'
  /** There is no battle with this code. */
  | 'missing'
  /** Both seats are taken. */
  | 'full'
  /** The player has opened the battle in another window. */
  | 'elsewhere'
  /** Nobody has done anything for a long time. */
  | 'idle'
  /** Too many battles or wrong codes from one address. */
  | 'limit'
  /** These two pass: the page is to call again. */
  | 'restarting' | 'trouble';

/** What goes with everything said about a match: the number of this player's last order carried out, and how many milliseconds are left of the turn. */
interface Word { done: number; left: number | null }

export type FromServer =
  /** All there is to know, on arrival and while the battle is being arranged. */
  | ({ t: 'state'; seat: Seat; match: Match } & Word)
  /** What has just happened in the battle; `note` is the answer to an order of this player's. */
  | ({ t: 'did'; patch: Patch; events?: GameEvent[]; note?: string; sides?: Match['sides'] } & Word)
  /** Something this player asked is refused: the order with number `n`, or else a choice in the lobby. */
  | { t: 'no'; n?: number; why: string }
  | { t: 'bye'; why: Goodbye }
  | { t: 'pong' };

// -- Codes ---------------------------------------------------------------------------

/** No vowels, so that no code is a word, and nothing that can be misread. */
const CODE_LETTERS = '23456789BCDFGHJKLMNPQRSTVWXZ';
const CODE_LENGTH = 8;

/** A code for a new battle, from eight random numbers between 0 and 1. */
export const newCode = (roll: () => number) =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.floor(roll() * CODE_LETTERS.length)]).join('');

/** The code in something typed or pasted: the code itself, with or without spaces and in any case, or a link to the battle. */
export const readCode = (text: string): string | null => {
  const code = (/#battle=(\w*)/.exec(text)?.[1] ?? text).toUpperCase().replace(/[\s-]/g, '');
  return code.length === CODE_LENGTH && [...code].every(c => CODE_LETTERS.includes(c)) ? code : null;
};

/** The private link to a battle. The part after the # never leaves the browser, so no server log or link preview sees it. */
export const linkTo = (code: string, page: string) => `${page.split('#')[0]}#battle=${code}`;
