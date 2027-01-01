import { readCode } from './protocol';

/*
 * The keys to the player's seats in battles against friends. They are kept in this browser and nowhere
 * else: whoever loses one cannot return to the battle.
 */

export interface KeptSeat {
  /** The battle's code. */
  code: string;
  key: string;
  /** When the player last sat there. */
  at: number;
  /** The general on the other side, once there is one. */
  against?: string;
}

const STORE = 'regiments.seats';
/** The server lets go of a battle after a week without an order. */
const WEEK = 7 * 24 * 60 * 60 * 1000;

const valid = (s: any): s is KeptSeat =>
  !!s && typeof s.code === 'string' && readCode(s.code) === s.code && typeof s.key === 'string' && Date.now() - s.at < WEEK;

/** The battles the player can return to, the latest first. None if storage is unavailable. */
export const keptSeats = (): KeptSeat[] => {
  try {
    const list = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(list) ? list.filter(valid).sort((a, b) => b.at - a.at) : [];
  } catch {
    return [];
  }
};

const store = (list: KeptSeat[]) => {
  try {
    localStorage.setItem(STORE, JSON.stringify(list));
  } catch {
    /* storage unavailable: the seat lasts as long as the page is open */
  }
};

export const keyTo = (code: string) => keptSeats().find(s => s.code === code)?.key;
export const forgetSeat = (code: string) => store(keptSeats().filter(s => s.code !== code));
export const keepSeat = (seat: Omit<KeptSeat, 'at'>) => store([{ ...seat, at: Date.now() }, ...keptSeats().filter(s => s.code !== seat.code)]);
